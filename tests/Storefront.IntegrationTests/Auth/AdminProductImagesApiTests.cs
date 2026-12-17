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

/// <summary>
/// The admin image API. One partial class in two files (access and upload here, changes beside it), so that the
/// tests share one S3 container.
/// </summary>
[Collection(PostgresCollection.Name)]
public sealed partial class AdminProductImagesApiTests(PostgresFixture postgres, S3Fixture s3) : AdminProductImagesApiTestBase, IClassFixture<S3Fixture>
{
    private Task<AuthApiHost> CreateHostAsync() => CreateHostAsync(postgres, s3);

    // --- Who may call ---

    public static TheoryData<string, string> Addresses => new()
    {
        { "POST", $"{Base}/{Id}/images" },
        { "PUT", $"{Base}/{Id}/images/{Id}" },
        { "PUT", $"{Base}/{Id}/images/{Id}/primary" },
        { "POST", $"{Base}/{Id}/images/{Id}/move" },
        { "DELETE", $"{Base}/{Id}/images/{Id}" },
    };

    [Theory]
    [MemberData(nameof(Addresses))]
    public async Task EveryImageAddress_Answers401WithoutASignIn_AsProblemDetails(string method, string url)
    {
        await using var host = await CreateHostAsync();

        var response = await host.SendAsync(new HttpMethod(method), url, new { });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.True(response.IsProblemJson());
    }

    [Theory]
    [MemberData(nameof(Addresses))]
    public async Task EveryImageAddress_Answers403WithoutTheAdminRole_AsProblemDetails(string method, string url)
    {
        await using var host = await CreateHostAsync();
        await host.CreateUserWithoutRoleAsync("viewer@example.test", "another made-up password");
        var cookie = await host.LoginAsync("viewer@example.test", "another made-up password");

        var response = await host.SendAsync(new HttpMethod(method), url, new { }, cookie);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.True(response.IsProblemJson());
    }

    // --- Upload ---

    [Fact]
    public async Task Upload_AddsThePrimaryImage_ReturnsTheProduct_AndStoresTheFileInTheBucket()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);

        var response = await UploadAsync(host, cookie, productId, Jpeg());

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.EndsWith($"{Base}/{productId}", response.Headers.Location!.AbsolutePath);
        var image = Assert.Single((await JsonOf(response)).GetProperty("images").EnumerateArray());
        Assert.True(image.GetProperty("isPrimary").GetBoolean());
        Assert.Equal(0, image.GetProperty("sortOrder").GetInt32());
        Assert.Equal("A dragon", image.GetProperty("altText").GetString());
        var key = image.GetProperty("storageKey").GetString()!;
        Assert.Matches($"^products/{productId:D}/[0-9a-f]{{32}}\\.jpg$", key);
        Assert.Contains(key, await s3.KeysAsync($"products/{productId:D}/"));
    }

    [Fact]
    public async Task Upload_OfAFileNamedJpgWithOtherContent_Is400_AndLeavesNothingInTheBucket()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);

        var response = await UploadAsync(
            host, cookie, productId, Encoding.UTF8.GetBytes("<svg xmlns=\"http://www.w3.org/2000/svg\"/>"), "photo.jpg");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(response.IsProblemJson());
        Assert.Equal("image.type_not_allowed", CodeOf(await JsonOf(response)));
        Assert.Empty(await s3.KeysAsync($"products/{productId:D}/"));
        Assert.Empty((await AdminProductAsync(host, cookie, productId)).GetProperty("images").EnumerateArray());
    }

    [Fact]
    public async Task Upload_WithAForgedContentTypeHeader_IsJudgedByTheBytes()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);

        var response = await UploadAsync(
            host, cookie, productId, Encoding.UTF8.GetBytes("not a picture at all"), "photo.png", "image/png");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("image.type_not_allowed", CodeOf(await JsonOf(response)));
    }

    [Fact]
    public async Task Upload_OfARealPng_WithAWrongNameAndHeader_IsAccepted_AsPng()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);

        var response = await UploadAsync(host, cookie, productId, Png(), "shell.php", "text/plain");

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var key = (await JsonOf(response)).GetProperty("images")[0].GetProperty("storageKey").GetString()!;
        Assert.EndsWith(".png", key, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("../../etc/passwd.jpg")]
    [InlineData("..\\..\\windows\\system32\\x.jpg")]
    [InlineData("фото 🐉 \"quoted\" %2e%2e%2f.jpg")]
    public async Task Upload_NeverPutsTheClientFileNameIntoTheKey(string fileName)
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);

        var response = await UploadAsync(host, cookie, productId, Jpeg(), fileName);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var key = (await JsonOf(response)).GetProperty("images")[0].GetProperty("storageKey").GetString()!;
        Assert.Matches($"^products/{productId:D}/[0-9a-f]{{32}}\\.jpg$", key);
        Assert.Equal([key], await s3.KeysAsync($"products/{productId:D}/"));
    }

    [Fact]
    public async Task Upload_OfExactlyTheMaximumSize_Is201_AndOneByteMoreIs413WithACode()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);

        var atLimit = await UploadAsync(host, cookie, productId, Jpeg(MaxBytes));
        var overLimit = await UploadAsync(host, cookie, productId, Jpeg(MaxBytes + 1));

        Assert.Equal(HttpStatusCode.Created, atLimit.StatusCode);
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, overLimit.StatusCode);
        Assert.True(overLimit.IsProblemJson());
        Assert.Equal("image.too_large", CodeOf(await JsonOf(overLimit)));
        Assert.Single(await s3.KeysAsync($"products/{productId:D}/"));
    }

    [Fact]
    public async Task Upload_OfAnEmptyFile_Is400WithACode()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);

        var response = await UploadAsync(host, cookie, productId, []);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("image.empty", CodeOf(await JsonOf(response)));
    }

    [Fact]
    public async Task Upload_WithoutAltText_Is400_NamingTheField()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);

        var response = await UploadAsync(host, cookie, productId, Jpeg(), altText: null);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(response.IsProblemJson());
        Assert.Equal("validation.failed", CodeOf(await JsonOf(response)));
        Assert.Empty(await s3.KeysAsync($"products/{productId:D}/"));
    }

    [Fact]
    public async Task Upload_WithAVariantOfAnotherProduct_Is400_NamingTheField()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();
        var (productId, _, _) = await CreatePublishedProductAsync(host, cookie);

        var response = await UploadAsync(host, cookie, productId, Jpeg(), variantId: Guid.CreateVersion7());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await JsonOf(response)).GetProperty("errors").TryGetProperty("variantId", out _));
        Assert.Empty(await s3.KeysAsync($"products/{productId:D}/"));
    }

    [Fact]
    public async Task Upload_ToAnUnknownProduct_Is404()
    {
        await using var host = await CreateHostAsync();
        var cookie = await host.LoginAsync();

        var response = await UploadAsync(host, cookie, Guid.CreateVersion7(), Jpeg());

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("product.not_found", CodeOf(await JsonOf(response)));
    }
}
