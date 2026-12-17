using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Storefront.IntegrationTests.Persistence;
using Storefront.IntegrationTests.ReadApi;
using Storefront.IntegrationTests.Storage;

namespace Storefront.IntegrationTests.Auth;

/// <summary>The shared helpers of the admin product image API tests.</summary>
public abstract class AdminProductImagesApiTestBase
{
    private protected const string Base = "/api/v1/admin/products";
    private protected const int MaxBytes = 5 * 1024 * 1024;
    private protected static readonly string Id = "00000000-0000-0000-0000-000000000001";

    private protected static byte[] Jpeg(int length = 64) => Padded([0xFF, 0xD8, 0xFF, 0xE0], length);

    private protected static byte[] Png() => Padded([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], 64);

    private protected static byte[] Padded(byte[] start, int length)
    {
        var bytes = new byte[Math.Max(length, start.Length)];
        start.CopyTo(bytes, 0);
        return bytes;
    }

    private protected static async Task<JsonElement> JsonOf(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<JsonElement>();

    private protected static string CodeOf(JsonElement problem) => problem.GetProperty("code").GetString()!;

    private protected static Task<AuthApiHost> CreateHostAsync(PostgresFixture postgres, S3Fixture s3) =>
        AuthApiHost.CreateAsync(postgres, extraSettings: s3.Settings());

    /// <summary>A product with one active variant, published, so the shop shows it. Returns its id and the id of the variant.</summary>
    private protected static async Task<(Guid ProductId, Guid VariantId, string Slug)> CreatePublishedProductAsync(
        AuthApiHost host, string cookie)
    {
        await using var context = host.Database.CreateContext();
        var category = ReadApiData.Category("figures");
        context.Categories.Add(category);
        await context.SaveChangesAsync();

        var slug = $"dragon-{Guid.NewGuid():N}"[..14];
        var created = await JsonOf(await host.SendAsync(HttpMethod.Post, Base, new
        {
            categoryId = category.Id,
            name = slug,
            slug,
            shortDescription = "Short",
            description = "Long",
            fulfilmentType = "InStock",
            leadTimeDays = (int?)null,
            seoTitle = (string?)null,
            seoDescription = (string?)null,
        }, cookie));
        var productId = created.GetProperty("id").GetGuid();
        var withVariant = await JsonOf(await host.SendAsync(HttpMethod.Post, $"{Base}/{productId}/variants", new
        {
            sku = $"SKU-{Guid.NewGuid():N}"[..12],
            name = "Blue",
            price = 1000L,
            weightGrams = 100,
            compareAtPrice = (long?)null,
            stockQuantity = 5,
            attributes = new Dictionary<string, string>(),
            isActive = true,
            sortOrder = 0,
        }, cookie));
        var status = await host.SendAsync(
            HttpMethod.Put,
            $"{Base}/{productId}/status",
            new { status = "Published", version = withVariant.GetProperty("version").GetUInt32() },
            cookie);
        Assert.Equal(HttpStatusCode.OK, status.StatusCode);
        return (productId, withVariant.GetProperty("variants")[0].GetProperty("id").GetGuid(), slug);
    }

    private protected static Task<HttpResponseMessage> UploadAsync(
        AuthApiHost host,
        string cookie,
        Guid productId,
        byte[] content,
        string fileName = "photo.jpg",
        string contentType = "image/jpeg",
        string? altText = "A dragon",
        Guid? variantId = null)
    {
        var form = new MultipartFormDataContent();
        var file = new ByteArrayContent(content);
        file.Headers.ContentType = MediaTypeHeaderValue.Parse(contentType);
        // filename* (RFC 5987) carries any character, even quotes and emoji, that a plain filename cannot.
        file.Headers.ContentDisposition = new ContentDispositionHeaderValue("form-data")
        {
            Name = "\"file\"",
            FileNameStar = fileName,
        };
        form.Add(file);
        if (altText is not null)
        {
            form.Add(new StringContent(altText, Encoding.UTF8), "altText");
        }

        if (variantId is { } variant)
        {
            form.Add(new StringContent(variant.ToString()), "variantId");
        }

        var request = new HttpRequestMessage(HttpMethod.Post, $"{Base}/{productId}/images") { Content = form };
        request.Headers.Add("Cookie", cookie);
        request.Headers.Add("X-Requested-With", "XMLHttpRequest");
        return host.Client.SendAsync(request);
    }

    private protected static async Task<Guid> UploadOkAsync(AuthApiHost host, string cookie, Guid productId, string alt = "A dragon")
    {
        var response = await UploadAsync(host, cookie, productId, Jpeg(), altText: alt);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var images = (await JsonOf(response)).GetProperty("images").EnumerateArray().ToList();
        return images.Last().GetProperty("id").GetGuid();
    }

    private protected static async Task<JsonElement> AdminProductAsync(AuthApiHost host, string cookie, Guid productId) =>
        await JsonOf(await host.SendAsync(HttpMethod.Get, $"{Base}/{productId}", cookie: cookie));

    private protected static async Task<JsonElement> PublicProductAsync(AuthApiHost host, string slug) =>
        await JsonOf(await host.SendAsync(HttpMethod.Get, $"/api/v1/products/{slug}"));

    private protected static Guid[] IdsInOrder(JsonElement product) =>
        product.GetProperty("images").EnumerateArray().Select(i => i.GetProperty("id").GetGuid()).ToArray();

    private protected static Guid[] PrimaryIds(JsonElement product) =>
        product.GetProperty("images").EnumerateArray()
            .Where(i => i.GetProperty("isPrimary").GetBoolean())
            .Select(i => i.GetProperty("id").GetGuid())
            .ToArray();
}
