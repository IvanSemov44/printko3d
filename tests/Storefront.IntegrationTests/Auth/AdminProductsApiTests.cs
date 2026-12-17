using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Storefront.Domain.Catalog;
using Storefront.IntegrationTests.Persistence;
using Storefront.IntegrationTests.ReadApi;

namespace Storefront.IntegrationTests.Auth;

[Collection(PostgresCollection.Name)]
public sealed class AdminProductsApiTests(PostgresFixture postgres) : AdminProductsApiTestBase
{
    // --- Who may call ---

    public static TheoryData<string, string> Addresses => new()
    {
        { "GET", Base },
        { "GET", $"{Base}/{Id}" },
        { "POST", Base },
        { "PUT", $"{Base}/{Id}" },
        { "PUT", $"{Base}/{Id}/status" },
        { "POST", $"{Base}/{Id}/variants" },
        { "PUT", $"{Base}/{Id}/variants/{Id}" },
        { "PUT", $"{Base}/{Id}/variants/{Id}/active" },
        { "POST", $"{Base}/{Id}/variants/{Id}/move" },
    };

    [Theory]
    [MemberData(nameof(Addresses))]
    public async Task EveryAdminAddress_Answers401WithoutASignIn_AsProblemDetails(string method, string url)
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);

        var response = await host.SendAsync(new HttpMethod(method), url, new { });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.True(response.IsProblemJson());
    }

    [Theory]
    [MemberData(nameof(Addresses))]
    public async Task EveryAdminAddress_Answers403WithoutTheAdminRole_AsProblemDetails(string method, string url)
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        await host.CreateUserWithoutRoleAsync("viewer@example.test", "another made-up password");
        var cookie = await host.LoginAsync("viewer@example.test", "another made-up password");

        var response = await host.SendAsync(new HttpMethod(method), url, new { }, cookie);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.True(response.IsProblemJson());
    }

    // --- Create, read, update ---

    [Fact]
    public async Task Create_ReturnsADraftDto_WithTheRowVersion_AndTheListShowsIt()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var categoryId = await SeedCategoryAsync(host);

        var response = await host.SendAsync(HttpMethod.Post, Base, NewProduct(categoryId), cookie);
        var created = await JsonOf(response);
        var list = await JsonOf(await host.SendAsync(HttpMethod.Get, Base, cookie: cookie));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.EndsWith($"{Base}/{created.GetProperty("id").GetGuid()}", response.Headers.Location!.AbsolutePath);
        Assert.Equal("Draft", created.GetProperty("status").GetString());
        Assert.Equal("InStock", created.GetProperty("fulfilmentType").GetString());
        Assert.Empty(created.GetProperty("variants").EnumerateArray());
        Assert.True(created.GetProperty("version").GetUInt32() > 0);
        var row = Assert.Single(list.GetProperty("items").EnumerateArray());
        Assert.Equal(created.GetProperty("id").GetGuid(), row.GetProperty("id").GetGuid());
        Assert.Equal("figures", row.GetProperty("categoryName").GetString());
    }

    [Fact]
    public async Task Get_OfAnUnknownProduct_Returns404WithACode()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();

        var response = await host.SendAsync(HttpMethod.Get, $"{Base}/{Id}", cookie: cookie);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.True(response.IsProblemJson());
        Assert.Equal("product.not_found", CodeOf(await JsonOf(response)));
    }

    [Fact]
    public async Task Update_ChangesTheProduct_AndReturnsTheNewVersion()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));

        var response = await host.SendAsync(
            HttpMethod.Put, $"{Base}/{created.GetProperty("id").GetGuid()}", Update(created, name: "Дракон"), cookie);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var updated = await JsonOf(response);
        Assert.Equal("Дракон", updated.GetProperty("name").GetString());
        Assert.NotEqual(created.GetProperty("version").GetUInt32(), updated.GetProperty("version").GetUInt32());
    }

    [Fact]
    public async Task Update_OfAnUnknownProduct_Returns404()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));

        var response = await host.SendAsync(HttpMethod.Put, $"{Base}/{Id}", Update(created), cookie);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("product.not_found", CodeOf(await JsonOf(response)));
    }

    // --- Input and rule errors ---

    [Theory]
    [InlineData("", "Dragon", "slug")]
    [InlineData("Bad Slug", "Dragon", "slug")]
    [InlineData("dragon", "", "name")]
    public async Task Create_WithInvalidInput_Returns400WithTheFieldInTheErrors(string slug, string name, string field)
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var categoryId = await SeedCategoryAsync(host);

        var response = await host.SendAsync(HttpMethod.Post, Base, NewProduct(categoryId, slug, name), cookie);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True(response.IsProblemJson());
        var body = await JsonOf(response);
        Assert.Equal("validation.failed", CodeOf(body));
        Assert.Contains(
            body.GetProperty("errors").EnumerateObject(),
            e => string.Equals(e.Name, field, StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Create_MadeToOrderWithoutALeadTime_Returns400OnTheLeadTimeField()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var categoryId = await SeedCategoryAsync(host);

        var response = await host.SendAsync(
            HttpMethod.Post, Base, NewProduct(categoryId, type: "MadeToOrder", leadTimeDays: 0), cookie);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains(
            (await JsonOf(response)).GetProperty("errors").EnumerateObject(),
            e => string.Equals(e.Name, "leadTimeDays", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Create_WithAnUnknownFulfilmentType_Returns400()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var categoryId = await SeedCategoryAsync(host);

        var response = await host.SendAsync(HttpMethod.Post, Base, NewProduct(categoryId, type: "Dropship"), cookie);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_InAnUnknownCategory_Returns404WithACode()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();

        var response = await host.SendAsync(HttpMethod.Post, Base, NewProduct(Guid.CreateVersion7()), cookie);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("product.category_not_found", CodeOf(await JsonOf(response)));
    }

    [Fact]
    public async Task Create_InAnInactiveCategory_IsAccepted()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var categoryId = await SeedCategoryAsync(host, isActive: false);

        var response = await host.SendAsync(HttpMethod.Post, Base, NewProduct(categoryId), cookie);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task Create_WithATakenSlug_Returns409WithACode()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var categoryId = await SeedCategoryAsync(host);
        await CreateProductAsync(host, cookie, categoryId, "dragon");

        var response = await host.SendAsync(HttpMethod.Post, Base, NewProduct(categoryId, "dragon", "Other"), cookie);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.True(response.IsProblemJson());
        Assert.Equal("product.slug_taken", CodeOf(await JsonOf(response)));
    }

    [Fact]
    public async Task ManyCreatesOfTheSameSlugAtOnce_GiveExactlyOneProduct_AndNeverA500()
    {
        // Two requests can both pass the "is the slug free" check; the unique index in the database must then decide.
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var categoryId = await SeedCategoryAsync(host);

        var responses = await Task.WhenAll(Enumerable.Range(0, 8).Select(i =>
            host.SendAsync(HttpMethod.Post, Base, NewProduct(categoryId, "dragon", $"Dragon {i}"), cookie)));

        Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.Created));
        Assert.Equal(7, responses.Count(r => r.StatusCode == HttpStatusCode.Conflict));
        await using var context = host.Database.CreateContext();
        Assert.Equal(1, await context.Products.CountAsync());
    }

    [Fact]
    public async Task Update_ToTheSlugOfAnotherProduct_Returns409()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var categoryId = await SeedCategoryAsync(host);
        await CreateProductAsync(host, cookie, categoryId, "dragon");
        var phoenix = await CreateProductAsync(host, cookie, categoryId, "phoenix");

        var response = await host.SendAsync(
            HttpMethod.Put, $"{Base}/{phoenix.GetProperty("id").GetGuid()}", Update(phoenix, slug: "dragon"), cookie);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("product.slug_taken", CodeOf(await JsonOf(response)));
    }

    // --- Two people editing at once ---

    [Fact]
    public async Task Update_WithAStaleVersion_Returns409WithACode_AndKeepsTheOtherEdit()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));
        var url = $"{Base}/{created.GetProperty("id").GetGuid()}";

        var first = await host.SendAsync(HttpMethod.Put, url, Update(created, name: "First"), cookie);
        var second = await host.SendAsync(HttpMethod.Put, url, Update(created, name: "Second"), cookie);

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
        Assert.Equal("product.version_conflict", CodeOf(await JsonOf(second)));
        var current = await JsonOf(await host.SendAsync(HttpMethod.Get, url, cookie: cookie));
        Assert.Equal("First", current.GetProperty("name").GetString());
    }

    [Fact]
    public async Task TwoUpdatesWithTheSameVersionAtOnce_GiveOneSuccessAndOneConflict()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));
        var url = $"{Base}/{created.GetProperty("id").GetGuid()}";

        var responses = await Task.WhenAll(
            host.SendAsync(HttpMethod.Put, url, Update(created, name: "A"), cookie),
            host.SendAsync(HttpMethod.Put, url, Update(created, name: "B"), cookie));

        Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.OK));
        Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.Conflict));
    }

    [Fact]
    public async Task ChangingTheStatus_WithAStaleVersion_Returns409_AndLeavesTheStatus()
    {
        await using var host = await AuthApiHost.CreateAsync(postgres);
        var cookie = await host.LoginAsync();
        var created = await CreateProductAsync(host, cookie, await SeedCategoryAsync(host));
        var id = created.GetProperty("id").GetGuid();
        await AddVariantAsync(host, cookie, id, "DRG-1");
        await host.SendAsync(HttpMethod.Put, $"{Base}/{id}", Update(created, name: "Changed"), cookie);

        var response = await SetStatusAsync(host, cookie, created, "Published");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("product.version_conflict", CodeOf(await JsonOf(response)));
        Assert.Equal("Draft", (await GetProductAsync(host, cookie, id)).GetProperty("status").GetString());
    }
}
