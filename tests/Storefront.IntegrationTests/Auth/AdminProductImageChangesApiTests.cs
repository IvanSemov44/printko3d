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

[Collection(PostgresCollection.Name)]
public sealed class AdminProductImageChangesApiTests(PostgresFixture postgres, S3Fixture s3) : AdminProductImagesApiTestBase, IClassFixture<S3Fixture>
{
    private Task<AuthApiHost> CreateHostAsync() => CreateHostAsync(postgres, s3);

    // --- Change, order, primary, delete: and the shop sees it ---

    [Fact]
    public async Task Move_ChangesTheOrder_ForTheAdminAndForTheShop()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, slug) = await CreatePublishedProductAsync(host, cookie);
        var a = await UploadOkAsync(host, cookie, productId, "A");
        var b = await UploadOkAsync(host, cookie, productId, "B");
        var c = await UploadOkAsync(host, cookie, productId, "C");

        var response = await host.SendAsync(
            HttpMethod.Post, $"{Base}/{productId}/images/{c}/move", new { direction = "Up" }, cookie);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal([a, c, b], IdsInOrder(await JsonOf(response)));
        Assert.Equal([a, c, b], IdsInOrder(await PublicProductAsync(host, slug)));
    }

    [Fact]
    public async Task Move_OfTheFirstUp_ChangesNothing()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);
        var a = await UploadOkAsync(host, cookie, productId);
        var b = await UploadOkAsync(host, cookie, productId);

        var response = await host.SendAsync(
            HttpMethod.Post, $"{Base}/{productId}/images/{a}/move", new { direction = "Up" }, cookie);

        Assert.Equal([a, b], IdsInOrder(await JsonOf(response)));
    }

    [Fact]
    public async Task SetPrimary_MovesThePrimaryFlag_ForTheAdminAndForTheShop()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, slug) = await CreatePublishedProductAsync(host, cookie);
        await UploadOkAsync(host, cookie, productId);
        var second = await UploadOkAsync(host, cookie, productId);

        var response = await host.SendAsync(HttpMethod.Put, $"{Base}/{productId}/images/{second}/primary", cookie: cookie);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal([second], PrimaryIds(await JsonOf(response)));
        Assert.Equal([second], PrimaryIds(await PublicProductAsync(host, slug)));
    }

    [Fact]
    public async Task Update_ChangesAltTextAndVariant_ForTheAdminAndForTheShop()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, variantId, slug) = await CreatePublishedProductAsync(host, cookie);
        var imageId = await UploadOkAsync(host, cookie, productId);

        var response = await host.SendAsync(
            HttpMethod.Put, $"{Base}/{productId}/images/{imageId}", new { altText = "  Blue dragon  ", variantId }, cookie);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var shopImage = (await PublicProductAsync(host, slug)).GetProperty("images")[0];
        Assert.Equal("Blue dragon", shopImage.GetProperty("altText").GetString());
        Assert.Equal(variantId, shopImage.GetProperty("variantId").GetGuid());
    }

    [Fact]
    public async Task Update_WithATooLongAltText_Is400_AndKeepsTheImage()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);
        var imageId = await UploadOkAsync(host, cookie, productId, "Keep me");

        var response = await host.SendAsync(
            HttpMethod.Put, $"{Base}/{productId}/images/{imageId}", new { altText = new string('a', 301) }, cookie);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(
            "Keep me",
            (await AdminProductAsync(host, cookie, productId)).GetProperty("images")[0].GetProperty("altText").GetString());
    }

    [Fact]
    public async Task Delete_Is204WithNoBody_RemovesTheRowAndTheFile_AndTheNextImageBecomesPrimary_ForTheShopToo()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, slug) = await CreatePublishedProductAsync(host, cookie);
        var first = await UploadOkAsync(host, cookie, productId);
        var second = await UploadOkAsync(host, cookie, productId);
        var firstKey = (await AdminProductAsync(host, cookie, productId)).GetProperty("images")[0]
            .GetProperty("storageKey").GetString()!;

        var response = await host.SendAsync(HttpMethod.Delete, $"{Base}/{productId}/images/{first}", cookie: cookie);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Empty(await response.Content.ReadAsByteArrayAsync());
        var admin = await AdminProductAsync(host, cookie, productId);
        Assert.Equal([second], IdsInOrder(admin));
        Assert.Equal([second], PrimaryIds(admin));
        var shop = await PublicProductAsync(host, slug);
        Assert.Equal([second], IdsInOrder(shop));
        Assert.Equal([second], PrimaryIds(shop));
        Assert.Equal(0, shop.GetProperty("images")[0].GetProperty("sortOrder").GetInt32());
        Assert.DoesNotContain(firstKey, await s3.KeysAsync($"products/{productId:D}/"));
    }

    [Fact]
    public async Task Delete_OfAnUnknownImage_Is404WithACode()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);

        var response = await host.SendAsync(
            HttpMethod.Delete, $"{Base}/{productId}/images/{Guid.CreateVersion7()}", cookie: cookie);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("image.not_found", CodeOf(await JsonOf(response)));
    }

    [Fact]
    public async Task TheTwentyFirstImage_Is409WithACode_AndLeavesNoFile()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);
        for (var n = 0; n < 20; n++)
        {
            await UploadOkAsync(host, cookie, productId);
        }

        var response = await UploadAsync(host, cookie, productId, Jpeg());

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("image.limit_reached", CodeOf(await JsonOf(response)));
        Assert.Equal(20, (await s3.KeysAsync($"products/{productId:D}/")).Count);
    }

    // --- Two requests at the same moment ---

    [Fact]
    public async Task ChoosingThePrimaryImageAtTheSameMoment_NeverLeavesTwoPrimaries_AndNeverAnswers500()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);
        await UploadOkAsync(host, cookie, productId);
        var others = new[]
        {
            await UploadOkAsync(host, cookie, productId),
            await UploadOkAsync(host, cookie, productId),
            await UploadOkAsync(host, cookie, productId),
        };

        var responses = await Task.WhenAll(others.Select(id =>
            host.SendAsync(HttpMethod.Put, $"{Base}/{productId}/images/{id}/primary", cookie: cookie)));

        Assert.All(responses, r => Assert.True(
            r.StatusCode is HttpStatusCode.OK or HttpStatusCode.Conflict, $"Unexpected {(int)r.StatusCode}."));
        await using var context = host.Database.CreateContext();
        Assert.True(await context.ProductImages.CountAsync(i => i.ProductId == productId && i.IsPrimary) <= 1);
    }

    [Fact]
    public async Task UploadingTheFirstImagesAtTheSameMoment_NeverAnswers500_LeavesOnePrimary_AndNoFileWithoutARow()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);

        var responses = await Task.WhenAll(Enumerable.Range(0, 4)
            .Select(_ => UploadAsync(host, cookie, productId, Jpeg())));

        Assert.All(responses, r => Assert.True(
            r.StatusCode is HttpStatusCode.Created or HttpStatusCode.Conflict, $"Unexpected {(int)r.StatusCode}."));
        await using var context = host.Database.CreateContext();
        var rows = await context.ProductImages.Where(i => i.ProductId == productId).ToListAsync();
        Assert.Equal(1, rows.Count(i => i.IsPrimary));
        // The requests that lost the race stored a file first. Their files must be gone: one file for every row.
        Assert.Equal(rows.Select(i => i.StorageKey).Order(), await s3.KeysAsync($"products/{productId:D}/"));
    }
}
