using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Storefront.Domain.Catalog;
using Storefront.IntegrationTests.Persistence;
using Storefront.IntegrationTests.ReadApi;

namespace Storefront.IntegrationTests.Auth;

[Collection(PostgresCollection.Name)]
public sealed class AdminProductVariantsApiTests(PostgresFixture postgres) : AdminProductsApiTestBase
{
    // --- Variants ---

    [Fact]
    public async Task AddVariant_ReturnsTheProductWithItsVariants_AndKeepsTheProductVersion()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));

        var product = await AddVariantAsync(host, cookie, created.GetProperty("id").GetGuid(), "DRG-1", price: 1250);

        var variant = Assert.Single(product.GetProperty("variants").EnumerateArray());
        Assert.Equal("DRG-1", variant.GetProperty("sku").GetString());
        Assert.Equal(1250, variant.GetProperty("price").GetInt64());
        Assert.Equal("blue", variant.GetProperty("attributes").GetProperty("color").GetString());
        Assert.True(variant.GetProperty("isActive").GetBoolean());
        Assert.Equal(created.GetProperty("version").GetUInt32(), product.GetProperty("version").GetUInt32());
    }

    [Fact]
    public async Task AddVariant_WithATakenSku_Returns409WithACode_EvenOnAnotherProduct()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var categoryId = await SeedCategoryAsync(host);
        var first = await CreateProductAsync(host, cookie, categoryId, "dragon");
        var second = await CreateProductAsync(host, cookie, categoryId, "phoenix");
        await AddVariantAsync(host, cookie, first.GetProperty("id").GetGuid(), "SKU-1");

        var response = await host.SendAsync(
            HttpMethod.Post, $"{Base}/{second.GetProperty("id").GetGuid()}/variants", NewVariant("SKU-1"), cookie);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("variant.sku_taken", CodeOf(await JsonOf(response)));
    }

    [Fact]
    public async Task ManyVariantsWithTheSameSkuAtOnce_GiveExactlyOne_AndNeverA500()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var categoryId = await SeedCategoryAsync(host);
        var ids = new List<Guid>();
        for (var i = 0; i < 8; i++)
        {
            ids.Add((await CreateProductAsync(host, cookie, categoryId, $"dragon-{i}")).GetProperty("id").GetGuid());
        }

        var responses = await Task.WhenAll(ids.Select(id =>
            host.SendAsync(HttpMethod.Post, $"{Base}/{id}/variants", NewVariant("SKU-1"), cookie)));

        Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.Created));
        Assert.Equal(7, responses.Count(r => r.StatusCode == HttpStatusCode.Conflict));
        await using var context = host.Database.CreateContext();
        Assert.Equal(1, await context.Set<ProductVariant>().CountAsync());
    }

    [Theory]
    [InlineData(-1, 0, "price")]
    [InlineData(100, 99, "compareAtPrice")]
    public async Task AddVariant_WithInvalidPrices_Returns400WithTheField(long price, long compareAt, string field)
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));
        var body = new
        {
            sku = "A",
            name = "A",
            price,
            weightGrams = 10,
            compareAtPrice = compareAt,
            stockQuantity = 1,
            attributes = new Dictionary<string, string>(),
            isActive = true,
            sortOrder = 0,
        };

        var response = await host.SendAsync(
            HttpMethod.Post, $"{Base}/{created.GetProperty("id").GetGuid()}/variants", body, cookie);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains(
            (await JsonOf(response)).GetProperty("errors").EnumerateObject(),
            e => string.Equals(e.Name, field, StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task UpdateVariant_ChangesThePrice_AndOfAnUnknownVariantReturns404()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));
        var id = created.GetProperty("id").GetGuid();
        var product = await AddVariantAsync(host, cookie, id, "DRG-1", price: 1000);
        var variantId = product.GetProperty("variants")[0].GetProperty("id").GetGuid();
        var edit = new
        {
            sku = "DRG-1",
            name = "Red",
            price = 1500L,
            weightGrams = 100,
            compareAtPrice = 2000L,
            stockQuantity = 3,
            attributes = new Dictionary<string, string>(),
        };

        var ok = await host.SendAsync(HttpMethod.Put, $"{Base}/{id}/variants/{variantId}", edit, cookie);
        var missing = await host.SendAsync(HttpMethod.Put, $"{Base}/{id}/variants/{Id}", edit, cookie);

        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        var variant = (await JsonOf(ok)).GetProperty("variants")[0];
        Assert.Equal(1500, variant.GetProperty("price").GetInt64());
        Assert.Equal(2000, variant.GetProperty("compareAtPrice").GetInt64());
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        Assert.Equal("variant.not_found", CodeOf(await JsonOf(missing)));
    }

    [Fact]
    public async Task TheLastActiveVariantOfAPublishedProduct_CannotBeDeactivated()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));
        var id = created.GetProperty("id").GetGuid();
        var product = await AddVariantAsync(host, cookie, id, "A");
        await SetStatusAsync(host, cookie, product, "Published");
        var variantId = product.GetProperty("variants")[0].GetProperty("id").GetGuid();

        var response = await host.SendAsync(
            HttpMethod.Put, $"{Base}/{id}/variants/{variantId}/active", new { isActive = false }, cookie);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("variant.last_active", CodeOf(await JsonOf(response)));
        Assert.True((await GetProductAsync(host, cookie, id)).GetProperty("variants")[0].GetProperty("isActive").GetBoolean());
    }

    [Fact]
    public async Task Move_ChangesTheOrderOfTheVariants()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));
        var id = created.GetProperty("id").GetGuid();
        foreach (var (sku, order) in new[] { ("A", 0), ("B", 1), ("C", 2) })
        {
            var added = await host.SendAsync(HttpMethod.Post, $"{Base}/{id}/variants", NewVariant(sku, sortOrder: order), cookie);
            Assert.Equal(HttpStatusCode.Created, added.StatusCode);
        }

        var current = await GetProductAsync(host, cookie, id);
        var b = current.GetProperty("variants").EnumerateArray().Single(v => v.GetProperty("sku").GetString() == "B");

        var response = await host.SendAsync(
            HttpMethod.Post, $"{Base}/{id}/variants/{b.GetProperty("id").GetGuid()}/move", new { direction = "Up" }, cookie);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var order2 = (await JsonOf(response)).GetProperty("variants").EnumerateArray()
            .Select(v => v.GetProperty("sku").GetString()!).ToArray();
        Assert.Equal(["B", "A", "C"], order2);
    }

    [Fact]
    public async Task Move_WithAnUnknownDirection_Returns400()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));
        var id = created.GetProperty("id").GetGuid();
        var product = await AddVariantAsync(host, cookie, id, "A");

        var response = await host.SendAsync(
            HttpMethod.Post,
            $"{Base}/{id}/variants/{product.GetProperty("variants")[0].GetProperty("id").GetGuid()}/move",
            new { direction = "Sideways" },
            cookie);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task TheDetail_ContainsTheInactiveVariants_TooAndInOrder()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));
        var id = created.GetProperty("id").GetGuid();
        await host.SendAsync(HttpMethod.Post, $"{Base}/{id}/variants", NewVariant("A", sortOrder: 1), cookie);
        await host.SendAsync(HttpMethod.Post, $"{Base}/{id}/variants", NewVariant("B", sortOrder: 0, isActive: false), cookie);

        var variants = (await GetProductAsync(host, cookie, id)).GetProperty("variants").EnumerateArray().ToList();

        Assert.Equal(["B", "A"], variants.Select(v => v.GetProperty("sku").GetString()!));
        Assert.False(variants[0].GetProperty("isActive").GetBoolean());
    }
}
