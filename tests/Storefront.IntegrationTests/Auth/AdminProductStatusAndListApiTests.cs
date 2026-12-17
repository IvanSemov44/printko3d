using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Storefront.Domain.Catalog;
using Storefront.IntegrationTests.Persistence;
using Storefront.IntegrationTests.ReadApi;

namespace Storefront.IntegrationTests.Auth;

[Collection(PostgresCollection.Name)]
public sealed class AdminProductStatusAndListApiTests(PostgresFixture postgres) : AdminProductsApiTestBase
{
    // --- Status ---

    [Fact]
    public async Task Publishing_WithoutAnActiveVariant_Returns409WithACode()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));

        var response = await SetStatusAsync(host, cookie, created, "Published");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("product.cannot_publish_without_active_variant", CodeOf(await JsonOf(response)));
    }

    [Fact]
    public async Task ChangingTheStatus_ToAnUnknownValue_Returns400()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));

        var response = await SetStatusAsync(host, cookie, created, "Deleted");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // --- The list ---

    [Fact]
    public async Task List_ShowsEveryStatus_WithVariantCountLowestPriceAndStockOfTheActiveVariants()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var category = ReadApiData.Category("figures");
        var draft = ReadApiData.Product(category, "draft-product", status: ProductStatus.Draft, price: 500, stock: 2);
        ReadApiData.Variant(draft, "draft-cheap-inactive", price: 100, stock: 50, isActive: false);
        ReadApiData.Variant(draft, "draft-second", price: 800, stock: 4);
        var archived = ReadApiData.Product(category, "archived-product", status: ProductStatus.Archived);
        var made = ReadApiData.Product(category, "made-product", fulfilmentType: FulfilmentType.MadeToOrder, stock: null);
        await SeedAsync(host, context => ReadApiData.AddAll(context, [category], [draft, archived, made]));

        var list = await JsonOf(await host.SendAsync(HttpMethod.Get, $"{Base}?pageSize=100", cookie: cookie));

        Assert.Equal(3, list.GetProperty("totalCount").GetInt32());
        var rows = list.GetProperty("items").EnumerateArray().ToDictionary(r => r.GetProperty("slug").GetString()!);
        Assert.Equal("Draft", rows["draft-product"].GetProperty("status").GetString());
        Assert.Equal("Archived", rows["archived-product"].GetProperty("status").GetString());
        Assert.Equal(3, rows["draft-product"].GetProperty("variantCount").GetInt32());
        Assert.Equal(500, rows["draft-product"].GetProperty("minPrice").GetInt64());
        Assert.Equal(6, rows["draft-product"].GetProperty("totalStock").GetInt32());
        Assert.Equal(JsonValueKind.Null, rows["made-product"].GetProperty("totalStock").ValueKind);
        Assert.True(rows["draft-product"].GetProperty("version").GetUInt32() > 0);
    }

    [Fact]
    public async Task List_FiltersByStatusCategoryAndName_AndPages()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var figures = ReadApiData.Category("figures");
        var toys = ReadApiData.Category("toys");
        await SeedAsync(host, context => ReadApiData.AddAll(
            context,
            [figures, toys],
            [
                ReadApiData.Product(figures, "dragon", "Dragon"),
                ReadApiData.Product(figures, "dragonfly", "Dragonfly", status: ProductStatus.Draft),
                ReadApiData.Product(toys, "robot", "Robot"),
            ]));

        async Task<string[]> Slugs(string query) =>
            (await JsonOf(await host.SendAsync(HttpMethod.Get, $"{Base}?{query}", cookie: cookie)))
            .GetProperty("items").EnumerateArray().Select(i => i.GetProperty("slug").GetString()!).Order().ToArray();

        Assert.Equal(["dragonfly"], await Slugs("status=Draft"));
        Assert.Equal(["dragon", "dragonfly"], await Slugs($"categoryId={figures.Id}"));
        Assert.Equal(["dragon", "dragonfly"], await Slugs("search=DRAGON"));
        Assert.Equal(["dragon"], await Slugs($"search=drag&status=Published&categoryId={figures.Id}"));
        var paged = await JsonOf(await host.SendAsync(HttpMethod.Get, $"{Base}?pageSize=2&page=2", cookie: cookie));
        Assert.Equal(1, paged.GetProperty("items").GetArrayLength());
        Assert.Equal(3, paged.GetProperty("totalCount").GetInt32());
        Assert.Equal(2, paged.GetProperty("totalPages").GetInt32());
    }

    [Fact]
    public async Task List_SearchTreatsPercentAndUnderscoreAsPlainCharacters()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var category = ReadApiData.Category("figures");
        await SeedAsync(host, context => ReadApiData.AddAll(
            context, [category], [ReadApiData.Product(category, "a", "Dragon"), ReadApiData.Product(category, "b", "50% off")]));

        var all = await JsonOf(await host.SendAsync(HttpMethod.Get, $"{Base}?search=%25", cookie: cookie));

        Assert.Equal("b", Assert.Single(all.GetProperty("items").EnumerateArray()).GetProperty("slug").GetString());
    }

    [Theory]
    [InlineData("pageSize=101")]
    [InlineData("pageSize=0")]
    [InlineData("page=0")]
    [InlineData("status=Deleted")]
    public async Task List_WithBadParameters_Returns400(string query)
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();

        var response = await host.SendAsync(HttpMethod.Get, $"{Base}?{query}", cookie: cookie);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(response.IsProblemJson());
    }

    [Fact]
    public async Task List_AllowsAPageOfOneHundred()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();

        var response = await host.SendAsync(HttpMethod.Get, $"{Base}?pageSize=100", cookie: cookie);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(100, (await JsonOf(response)).GetProperty("pageSize").GetInt32());
    }

    // --- The shop sees the change ---

    [Fact]
    public async Task TheShop_ReflectsPublish_PriceChange_VariantDeactivation_Archive_AndDraft()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var categoryId = await SeedCategoryAsync(host);
        var created = await CreateProductAsync(host, cookie, categoryId, "dragon");
        var id = created.GetProperty("id").GetGuid();
        var withFirst = await AddVariantAsync(host, cookie, id, "DRG-1", price: 2000);
        await AddVariantAsync(host, cookie, id, "DRG-2", price: 3000);

        // A draft is not shown.
        Assert.Empty(await PublicSlugsAsync(host));
        Assert.Equal(HttpStatusCode.NotFound, await PublicProductStatusAsync(host, "dragon"));

        // Publishing shows it, with the lowest price of the active variants.
        var current = await GetProductAsync(host, cookie, id);
        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(host, cookie, current, "Published")).StatusCode);
        Assert.Equal(["dragon"], await PublicSlugsAsync(host));
        Assert.Equal(2000, await PublicMinPriceAsync(host));

        // A price change is visible.
        var firstId = withFirst.GetProperty("variants")[0].GetProperty("id").GetGuid();
        var edit = new
        {
            sku = "DRG-1",
            name = "DRG-1",
            price = 1750L,
            weightGrams = 100,
            compareAtPrice = (long?)null,
            stockQuantity = 5,
            attributes = new Dictionary<string, string>(),
        };
        Assert.Equal(HttpStatusCode.OK, (await host.SendAsync(HttpMethod.Put, $"{Base}/{id}/variants/{firstId}", edit, cookie)).StatusCode);
        Assert.Equal(1750, await PublicMinPriceAsync(host));

        // A deactivated variant disappears from the page and from the lowest price.
        Assert.Equal(
            HttpStatusCode.OK,
            (await host.SendAsync(HttpMethod.Put, $"{Base}/{id}/variants/{firstId}/active", new { isActive = false }, cookie)).StatusCode);
        var details = await JsonOf(await host.SendAsync(HttpMethod.Get, "/api/v1/products/dragon"));
        Assert.Equal(["DRG-2"], details.GetProperty("variants").EnumerateArray().Select(v => v.GetProperty("sku").GetString()!));
        Assert.Equal(3000, await PublicMinPriceAsync(host));

        // Archiving and going back to draft hide the product.
        current = await GetProductAsync(host, cookie, id);
        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(host, cookie, current, "Archived")).StatusCode);
        Assert.Empty(await PublicSlugsAsync(host));
        Assert.Equal(HttpStatusCode.NotFound, await PublicProductStatusAsync(host, "dragon"));

        current = await GetProductAsync(host, cookie, id);
        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(host, cookie, current, "Published")).StatusCode);
        Assert.Equal(["dragon"], await PublicSlugsAsync(host));
        current = await GetProductAsync(host, cookie, id);
        Assert.Equal(HttpStatusCode.OK, (await SetStatusAsync(host, cookie, current, "Draft")).StatusCode);
        Assert.Empty(await PublicSlugsAsync(host));
    }
}
