using Storefront.Application.Catalog;
using Storefront.Application.Exceptions;
using Storefront.Domain.Catalog;

namespace Storefront.UnitTests;

/// <summary>Changing the status of a product (task 12).</summary>
public sealed class ProductStatusTests : ProductManagementTestBase
{
    // --- Status ---

    [Fact]
    public async Task Publishing_NeedsAnActiveVariant()
    {
        var id = await CreateProductAsync();
        await _services.ProductVariants.AddVariantAsync(id, Variant("A", isActive: false), default);

        var error = await Assert.ThrowsAsync<ConflictException>(
            () => _services.Product.SetStatusAsync(id, ProductStatus.Published, Stored(id).Version, default));

        Assert.Equal("product.cannot_publish_without_active_variant", error.Code);
        Assert.Equal(ProductStatus.Draft, Stored(id).Status);
    }

    [Fact]
    public async Task Publishing_AProductWithoutVariants_IsAConflictWithTheSameCode()
    {
        var id = await CreateProductAsync();

        var error = await Assert.ThrowsAsync<ConflictException>(
            () => _services.Product.SetStatusAsync(id, ProductStatus.Published, Stored(id).Version, default));

        Assert.Equal("product.cannot_publish_without_active_variant", error.Code);
    }

    [Fact]
    public async Task Publishing_AProductWithAnActiveVariant_IsAccepted_EvenWithInactiveOnesBesideIt()
    {
        var id = await CreateProductAsync();
        await _services.ProductVariants.AddVariantAsync(id, Variant("A", isActive: false), default);
        await _services.ProductVariants.AddVariantAsync(id, Variant("B"), default);

        var published = await _services.Product.SetStatusAsync(id, ProductStatus.Published, Stored(id).Version, default);

        Assert.Equal(ProductStatus.Published, Stored(id).Status);
        Assert.Equal(ProductStatus.Published, published.Status);
        Assert.Equal(2, published.Variants.Count);
    }

    [Fact]
    public async Task APublishedProduct_CanBeArchived_AndBroughtBackToDraft()
    {
        var id = await PublishedWithVariantsAsync("A");

        await _services.Product.SetStatusAsync(id, ProductStatus.Archived, Stored(id).Version, default);
        Assert.Equal(ProductStatus.Archived, Stored(id).Status);

        await _services.Product.SetStatusAsync(id, ProductStatus.Draft, Stored(id).Version, default);
        Assert.Equal(ProductStatus.Draft, Stored(id).Status);
    }

    [Fact]
    public async Task ChangingTheStatus_WithAStaleVersion_IsAVersionConflict()
    {
        var id = await PublishedWithVariantsAsync("A");
        Stored(id).Version = 7;

        var error = await Assert.ThrowsAsync<ConflictException>(
            () => _services.Product.SetStatusAsync(id, ProductStatus.Archived, 6, default));

        Assert.Equal("product.version_conflict", error.Code);
    }

    [Fact]
    public async Task ChangingTheStatus_OfAnUnknownProduct_IsNotFound()
    {
        var error = await Assert.ThrowsAsync<NotFoundException>(
            () => _services.Product.SetStatusAsync(Guid.CreateVersion7(), ProductStatus.Archived, 0, default));

        Assert.Equal("product.not_found", error.Code);
    }
}
