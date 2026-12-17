using Storefront.Application.Catalog;
using Storefront.Application.Exceptions;
using Storefront.Domain.Catalog;

namespace Storefront.UnitTests;

/// <summary>Creating a product in the admin panel (task 12).</summary>
public sealed class ProductCreationTests : ProductManagementTestBase
{
    // --- Creating a product ---

    [Fact]
    public async Task Create_ReturnsTheSavedProduct()
    {
        var created = await _services.Product.CreateAsync(await NewProductAsync(), default);

        var saved = Assert.Single(_repositories.Products);
        Assert.Equal(saved.Id, created.Id);
        Assert.Equal("dragon", created.Slug);
        Assert.Equal(ProductStatus.Draft, created.Status);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Create_WithoutName_IsRejectedOnTheNameField(string name)
    {
        var error = await Assert.ThrowsAsync<ValidationFailedException>(
            async () => await _services.Product.CreateAsync(await NewProductAsync(name: name), default));

        Assert.Contains("name", error.Errors.Keys);
        Assert.Empty(_repositories.Products);
    }

    [Fact]
    public async Task Create_NameOf200CharactersIsAccepted_And201IsRejected()
    {
        await _services.Product.CreateAsync(await NewProductAsync(name: new string('a', 200)), default);

        var error = await Assert.ThrowsAsync<ValidationFailedException>(async () =>
            await _services.Product.CreateAsync(await NewProductAsync(name: new string('a', 201), slug: "other"), default));
        Assert.Contains("name", error.Errors.Keys);
    }

    [Theory]
    [InlineData("")]
    [InlineData("Dragon")]
    [InlineData("two words")]
    [InlineData("-dragon")]
    [InlineData("dragon-")]
    [InlineData("dra--gon")]
    [InlineData("dragon\n")]
    public async Task Create_WithABadSlug_IsRejectedOnTheSlugField(string slug)
    {
        var error = await Assert.ThrowsAsync<ValidationFailedException>(
            async () => await _services.Product.CreateAsync(await NewProductAsync(slug: slug), default));

        Assert.Contains("slug", error.Errors.Keys);
    }

    [Fact]
    public async Task Create_SlugOf200CharactersIsAccepted_And201IsRejected()
    {
        await _services.Product.CreateAsync(await NewProductAsync(slug: new string('a', 200)), default);

        var error = await Assert.ThrowsAsync<ValidationFailedException>(async () =>
            await _services.Product.CreateAsync(await NewProductAsync(slug: new string('a', 201)), default));
        Assert.Contains("slug", error.Errors.Keys);
    }

    [Fact]
    public async Task Create_ShortDescriptionOf200CharactersIsAccepted_And201IsRejectedOnItsField()
    {
        await _services.Product.CreateAsync(await NewProductAsync(shortDescription: new string('a', 200)), default);

        var error = await Assert.ThrowsAsync<ValidationFailedException>(async () =>
            await _services.Product.CreateAsync(
                await NewProductAsync(slug: "other", shortDescription: new string('a', 201)), default));
        Assert.Contains("shortDescription", error.Errors.Keys);
    }

    [Fact]
    public async Task Create_WithATakenSlug_IsAConflictWithTheProductCode()
    {
        await CreateProductAsync("dragon");

        var error = await Assert.ThrowsAsync<ConflictException>(() => CreateProductAsync("dragon"));

        Assert.Equal("product.slug_taken", error.Code);
        Assert.Single(_repositories.Products);
    }

    [Fact]
    public async Task Create_InAnUnknownCategory_IsNotFoundWithTheProductCode()
    {
        var product = new NewProduct(Guid.CreateVersion7(), "Dragon", "dragon", "Short", "Long", FulfilmentType.InStock);

        var error = await Assert.ThrowsAsync<NotFoundException>(() => _services.Product.CreateAsync(product, default));

        Assert.Equal("product.category_not_found", error.Code);
    }

    [Fact]
    public async Task Create_InAnInactiveCategory_IsAccepted()
    {
        var categoryId = await CategoryAsync();
        _repositories.Categories.Single(c => c.Id == categoryId).IsActive = false;

        var id = await CreateProductAsync();

        Assert.Equal(categoryId, Stored(id).CategoryId);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task Create_MadeToOrderWithALeadTimeThatIsNotPositive_IsRejectedOnItsField(int leadTimeDays)
    {
        var error = await Assert.ThrowsAsync<ValidationFailedException>(
            () => CreateProductAsync(type: FulfilmentType.MadeToOrder, leadTimeDays: leadTimeDays));

        Assert.Contains("leadTimeDays", error.Errors.Keys);
    }

    [Fact]
    public async Task Create_MadeToOrderWithALeadTimeOfOneDay_IsAccepted()
    {
        var id = await CreateProductAsync(type: FulfilmentType.MadeToOrder, leadTimeDays: 1);

        Assert.Equal(1, Stored(id).LeadTimeDays);
    }

    [Fact]
    public async Task Create_InStockWithALeadTime_StoresNoLeadTime()
    {
        var id = await CreateProductAsync(type: FulfilmentType.InStock, leadTimeDays: 5);

        Assert.Null(Stored(id).LeadTimeDays);
    }

    [Fact]
    public async Task Create_StartsAsDraftWithoutVariants()
    {
        var id = await CreateProductAsync();

        Assert.Equal(ProductStatus.Draft, Stored(id).Status);
        Assert.Empty(Stored(id).Variants);
    }
}
