using Storefront.Application.Catalog;
using Storefront.Application.Exceptions;
using Storefront.Domain.Catalog;

namespace Storefront.UnitTests;

/// <summary>Activating, deactivating and ordering variants (task 12).</summary>
public sealed class ProductVariantActivationTests : ProductManagementTestBase
{
    // --- Activating, deactivating and ordering variants ---

    [Fact]
    public async Task Deactivating_ANonLastVariantOfAPublishedProduct_IsAccepted()
    {
        var id = await PublishedWithVariantsAsync("A", "B");

        await _services.ProductVariants.SetVariantActiveAsync(id, VariantOf(id, "A").Id, false, default);

        Assert.False(VariantOf(id, "A").IsActive);
        Assert.True(VariantOf(id, "B").IsActive);
    }

    [Fact]
    public async Task Deactivating_TheLastActiveVariantOfAPublishedProduct_IsAConflict()
    {
        var id = await PublishedWithVariantsAsync("A", "B");
        await _services.ProductVariants.SetVariantActiveAsync(id, VariantOf(id, "A").Id, false, default);

        var error = await Assert.ThrowsAsync<ConflictException>(
            () => _services.ProductVariants.SetVariantActiveAsync(id, VariantOf(id, "B").Id, false, default));

        Assert.Equal("variant.last_active", error.Code);
        Assert.True(VariantOf(id, "B").IsActive);
    }

    [Fact]
    public async Task Deactivating_TheOnlyVariantOfADraftProduct_IsAccepted()
    {
        var id = await CreateProductAsync();
        await _services.ProductVariants.AddVariantAsync(id, Variant("A"), default);

        await _services.ProductVariants.SetVariantActiveAsync(id, VariantOf(id, "A").Id, false, default);

        Assert.False(VariantOf(id, "A").IsActive);
    }

    [Fact]
    public async Task Activating_AVariant_IsAccepted()
    {
        var id = await CreateProductAsync();
        await _services.ProductVariants.AddVariantAsync(id, Variant("A", isActive: false), default);

        var product = await _services.ProductVariants.SetVariantActiveAsync(id, VariantOf(id, "A").Id, true, default);

        Assert.True(VariantOf(id, "A").IsActive);
        Assert.True(Assert.Single(product.Variants).IsActive);
    }

    [Fact]
    public async Task Deactivating_AnAlreadyInactiveVariantOfAPublishedProduct_IsAccepted()
    {
        var id = await PublishedWithVariantsAsync("A", "B");
        await _services.ProductVariants.SetVariantActiveAsync(id, VariantOf(id, "A").Id, false, default);

        await _services.ProductVariants.SetVariantActiveAsync(id, VariantOf(id, "A").Id, false, default);

        Assert.False(VariantOf(id, "A").IsActive);
    }

    [Fact]
    public async Task MovingAVariantDown_SwapsItWithTheNext_AndNumbersTheGroupFromZero()
    {
        var id = await CreateProductAsync();
        foreach (var sku in new[] { "A", "B", "C" })
        {
            await _services.ProductVariants.AddVariantAsync(id, Variant(sku, sortOrder: 5), default);
        }

        // Equal numbers are shown in id order, so the expected order is read before the move.
        var before = Stored(id).Variants.OrderBy(v => v.SortOrder).ThenBy(v => v.Id).Select(v => v.Sku).ToArray();

        await _services.ProductVariants.MoveVariantAsync(id, VariantOf(id, before[0]).Id, MoveDirection.Down, default);

        Assert.Equal([before[1], before[0], before[2]], Stored(id).Variants.OrderBy(v => v.SortOrder).Select(v => v.Sku));
        Assert.Equal([0, 1, 2], Stored(id).Variants.Select(v => v.SortOrder).Order());
    }

    [Fact]
    public async Task MovingAVariantUp_SwapsItWithThePrevious()
    {
        var id = await CreateProductAsync();
        foreach (var (sku, index) in new[] { "A", "B", "C" }.Select((s, i) => (s, i)))
        {
            await _services.ProductVariants.AddVariantAsync(id, Variant(sku, sortOrder: index), default);
        }

        var product = await _services.ProductVariants.MoveVariantAsync(id, VariantOf(id, "C").Id, MoveDirection.Up, default);

        Assert.Equal(["A", "C", "B"], SkuOrder(Stored(id)));
        Assert.Equal(["A", "C", "B"], product.Variants.Select(v => v.Sku));
    }

    [Fact]
    public async Task MovingTheFirstVariantUp_ChangesNothing()
    {
        var id = await CreateProductAsync();
        foreach (var (sku, index) in new[] { "A", "B" }.Select((s, i) => (s, i)))
        {
            await _services.ProductVariants.AddVariantAsync(id, Variant(sku, sortOrder: index), default);
        }

        await _services.ProductVariants.MoveVariantAsync(id, VariantOf(id, "A").Id, MoveDirection.Up, default);

        Assert.Equal(["A", "B"], SkuOrder(Stored(id)));
    }

    [Fact]
    public async Task MovingTheLastVariantDown_ChangesNothing()
    {
        var id = await CreateProductAsync();
        foreach (var (sku, index) in new[] { "A", "B" }.Select((s, i) => (s, i)))
        {
            await _services.ProductVariants.AddVariantAsync(id, Variant(sku, sortOrder: index), default);
        }

        await _services.ProductVariants.MoveVariantAsync(id, VariantOf(id, "B").Id, MoveDirection.Down, default);

        Assert.Equal(["A", "B"], SkuOrder(Stored(id)));
    }

    [Fact]
    public async Task MovingAnUnknownVariant_IsNotFoundWithTheVariantCode()
    {
        var id = await CreateProductAsync();

        var error = await Assert.ThrowsAsync<NotFoundException>(
            () => _services.ProductVariants.MoveVariantAsync(id, Guid.CreateVersion7(), MoveDirection.Up, default));

        Assert.Equal("variant.not_found", error.Code);
    }
}
