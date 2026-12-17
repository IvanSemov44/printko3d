using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Storefront.Domain.Catalog;
using Storefront.IntegrationTests.Persistence;
using Storefront.IntegrationTests.ReadApi;

namespace Storefront.IntegrationTests.Auth;

/// <summary>The shared helpers of the admin product API tests.</summary>
public abstract class AdminProductsApiTestBase
{
    private protected const string Base = "/api/v1/admin/products";
    private protected static readonly string Id = "00000000-0000-0000-0000-000000000001";

    private protected static async Task<JsonElement> JsonOf(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>();

    private protected static string CodeOf(JsonElement problem) => problem.GetProperty("code").GetString()!;

    private protected static async Task SeedAsync(AuthApiHost host, Action<Storefront.Infrastructure.Persistence.StorefrontDbContext> add)
    {
        await using var context = host.Database.CreateContext();
        add(context);
        await context.SaveChangesAsync();
    }

    private protected static async Task<Guid> SeedCategoryAsync(AuthApiHost host, string slug = "figures", bool isActive = true)
    {
        await using var context = host.Database.CreateContext();
        var category = ReadApiData.Category(slug, isActive: isActive);
        context.Categories.Add(category);
        await context.SaveChangesAsync();
        return category.Id;
    }

    private protected static object NewProduct(
        Guid categoryId,
        string slug = "dragon",
        string? name = null,
        string type = "InStock",
        int? leadTimeDays = null) =>
        new
        {
            categoryId,
            name = name ?? slug,
            slug,
            shortDescription = "Short",
            description = "Long",
            fulfilmentType = type,
            leadTimeDays,
            seoTitle = (string?)null,
            seoDescription = (string?)null,
        };

    private protected static async Task<JsonElement> CreateProductAsync(
        AuthApiHost host, string cookie, Guid categoryId, string slug = "dragon", string type = "InStock", int? leadTimeDays = null)
    {
        var response = await host.SendAsync(HttpMethod.Post, Base, NewProduct(categoryId, slug, null, type, leadTimeDays), cookie);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await JsonOf(response);
    }

    private protected static object NewVariant(string sku, long price = 1000, int? stock = 5, bool isActive = true, int sortOrder = 0) =>
        new
        {
            sku,
            name = sku,
            price,
            weightGrams = 100,
            compareAtPrice = (long?)null,
            stockQuantity = stock,
            attributes = new Dictionary<string, string> { ["color"] = "blue" },
            isActive,
            sortOrder,
        };

    private protected static async Task<JsonElement> AddVariantAsync(
        AuthApiHost host, string cookie, Guid productId, string sku, long price = 1000, int? stock = 5, bool isActive = true)
    {
        var response = await host.SendAsync(
            HttpMethod.Post, $"{Base}/{productId}/variants", NewVariant(sku, price, stock, isActive), cookie);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await JsonOf(response);
    }

    private protected static Task<HttpResponseMessage> SetStatusAsync(
        AuthApiHost host, string cookie, JsonElement product, string status) =>
        host.SendAsync(
            HttpMethod.Put,
            $"{Base}/{product.GetProperty("id").GetGuid()}/status",
            new { status, version = product.GetProperty("version").GetUInt32() },
            cookie);

    private protected static object Update(JsonElement product, string? name = null, string? slug = null) =>
        new
        {
            categoryId = product.GetProperty("categoryId").GetGuid(),
            name = name ?? product.GetProperty("name").GetString(),
            slug = slug ?? product.GetProperty("slug").GetString(),
            shortDescription = product.GetProperty("shortDescription").GetString(),
            description = product.GetProperty("description").GetString(),
            fulfilmentType = product.GetProperty("fulfilmentType").GetString(),
            leadTimeDays = product.GetProperty("leadTimeDays").ValueKind == JsonValueKind.Null
                ? (int?)null
                : product.GetProperty("leadTimeDays").GetInt32(),
            seoTitle = (string?)null,
            seoDescription = (string?)null,
            version = product.GetProperty("version").GetUInt32(),
        };

    private protected static async Task<JsonElement> GetProductAsync(AuthApiHost host, string cookie, Guid id) =>
        await JsonOf(await host.SendAsync(HttpMethod.Get, $"{Base}/{id}", cookie: cookie));

    private protected static async Task<string[]> PublicSlugsAsync(AuthApiHost host)
    {
        var body = await JsonOf(await host.SendAsync(HttpMethod.Get, "/api/v1/products?pageSize=48"));
        return body.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("slug").GetString()!).Order().ToArray();
    }

    private protected static async Task<HttpStatusCode> PublicProductStatusAsync(AuthApiHost host, string slug) =>
        (await host.SendAsync(HttpMethod.Get, $"/api/v1/products/{slug}")).StatusCode;

    private protected static async Task<long> PublicMinPriceAsync(AuthApiHost host)
    {
        var body = await JsonOf(await host.SendAsync(HttpMethod.Get, "/api/v1/products?pageSize=48"));
        return body.GetProperty("items")[0].GetProperty("minPrice").GetInt64();
    }
}
