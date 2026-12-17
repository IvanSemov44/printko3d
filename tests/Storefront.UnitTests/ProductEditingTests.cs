using Storefront.Application.Catalog;
using Storefront.Application.Exceptions;
using Storefront.Domain.Catalog;

namespace Storefront.UnitTests;

/// <summary>Editing a product in the admin panel (task 12).</summary>
public sealed class ProductEditingTests : ProductManagementTestBase
{
    // --- Editing a product ---

    [Fact]
    public async Task Update_ChangesTheFields()
    {
        var id = await CreateProductAsync();
        var product = Stored(id);

        var updated = await _services.Product.UpdateAsync(
            id, Edit(product, name: "Big dragon", slug: "big-dragon"), default);

        Assert.Equal("Big dragon", product.Name);
        Assert.Equal("big-dragon", product.Slug);
        Assert.Equal("Big dragon", updated.Name);
        Assert.Equal("big-dragon", updated.Slug);
    }

    [Fact]
    public async Task Update_OfAnUnknownProduct_IsNotFoundWithTheProductCode()
    {
        var id = await CreateProductAsync();
        var edit = Edit(Stored(id));

        var error = await Assert.ThrowsAsync<NotFoundException>(
            () => _services.Product.UpdateAsync(Guid.CreateVersion7(), edit, default));

        Assert.Equal("product.not_found", error.Code);
    }

    [Fact]
    public async Task Update_WithAStaleVersion_IsAVersionConflict_AndChangesNothing()
    {
        var id = await CreateProductAsync();
        var product = Stored(id);
        product.Version = 5;

        var error = await Assert.ThrowsAsync<ConflictException>(
            async () => await _services.Product.UpdateAsync(id, Edit(product, name: "Other", version: 4), default));

        Assert.Equal("product.version_conflict", error.Code);
    }

    [Fact]
    public async Task Update_KeepingItsOwnSlug_IsAccepted()
    {
        var id = await CreateProductAsync();

        await _services.Product.UpdateAsync(id, Edit(Stored(id), name: "Renamed"), default);

        Assert.Equal("Renamed", Stored(id).Name);
    }

    [Fact]
    public async Task Update_ToTheSlugOfAnotherProduct_IsAConflictWithTheProductCode()
    {
        await CreateProductAsync("dragon");
        var id = await CreateProductAsync("phoenix");

        var error = await Assert.ThrowsAsync<ConflictException>(
            async () => await _services.Product.UpdateAsync(id, Edit(Stored(id), slug: "dragon"), default));

        Assert.Equal("product.slug_taken", error.Code);
        Assert.Equal("phoenix", Stored(id).Slug);
    }

    [Fact]
    public async Task Update_ToAnUnknownCategory_IsNotFoundWithTheProductCode()
    {
        var id = await CreateProductAsync();

        var error = await Assert.ThrowsAsync<NotFoundException>(async () =>
            await _services.Product.UpdateAsync(id, Edit(Stored(id), categoryId: Guid.CreateVersion7()), default));

        Assert.Equal("product.category_not_found", error.Code);
    }

    [Fact]
    public async Task Update_InStockToMadeToOrder_NeedsALeadTime()
    {
        var id = await CreateProductAsync();

        var error = await Assert.ThrowsAsync<ValidationFailedException>(async () =>
            await _services.Product.UpdateAsync(
                id, Edit(Stored(id), type: FulfilmentType.MadeToOrder), default));

        Assert.Contains("leadTimeDays", error.Errors.Keys);
        Assert.Equal(FulfilmentType.InStock, Stored(id).FulfilmentType);
    }

    [Fact]
    public async Task Update_InStockToMadeToOrder_ClearsTheStockOfEveryVariant()
    {
        var id = await CreateProductAsync();
        await _services.ProductVariants.AddVariantAsync(id, Variant("A", stock: 3), default);
        await _services.ProductVariants.AddVariantAsync(id, Variant("B", stock: 0), default);

        await _services.Product.UpdateAsync(
            id, Edit(Stored(id), type: FulfilmentType.MadeToOrder, leadTimeDays: 7), default);

        Assert.Equal(7, Stored(id).LeadTimeDays);
        Assert.All(Stored(id).Variants, v => Assert.Null(v.StockQuantity));
    }

    [Fact]
    public async Task Update_MadeToOrderToInStock_NeedsTheStockOfEveryVariant()
    {
        var id = await CreateProductAsync(type: FulfilmentType.MadeToOrder, leadTimeDays: 7);
        await _services.ProductVariants.AddVariantAsync(id, Variant("A", stock: null), default);
        await _services.ProductVariants.AddVariantAsync(id, Variant("B", stock: null), default);
        var first = Stored(id).Variants.First();

        var error = await Assert.ThrowsAsync<ValidationFailedException>(async () =>
            await _services.Product.UpdateAsync(
                id,
                Edit(
                    Stored(id),
                    type: FulfilmentType.InStock,
                    variantStock: new Dictionary<Guid, int> { [first.Id] = 2 }),
                default));

        Assert.Contains("variantStock", error.Errors.Keys);
        Assert.Equal(FulfilmentType.MadeToOrder, Stored(id).FulfilmentType);
    }

    [Fact]
    public async Task Update_MadeToOrderToInStock_RejectsNegativeStock()
    {
        var id = await CreateProductAsync(type: FulfilmentType.MadeToOrder, leadTimeDays: 7);
        await _services.ProductVariants.AddVariantAsync(id, Variant("A", stock: null), default);
        var variant = Stored(id).Variants.Single();

        var error = await Assert.ThrowsAsync<ValidationFailedException>(async () =>
            await _services.Product.UpdateAsync(
                id,
                Edit(
                    Stored(id),
                    type: FulfilmentType.InStock,
                    variantStock: new Dictionary<Guid, int> { [variant.Id] = -1 }),
                default));

        Assert.Contains("variantStock", error.Errors.Keys);
    }

    [Fact]
    public async Task Update_MadeToOrderToInStock_SetsTheStockAndClearsTheLeadTime()
    {
        var id = await CreateProductAsync(type: FulfilmentType.MadeToOrder, leadTimeDays: 7);
        await _services.ProductVariants.AddVariantAsync(id, Variant("A", stock: null), default);
        var variant = Stored(id).Variants.Single();

        await _services.Product.UpdateAsync(
            id,
            Edit(
                Stored(id),
                type: FulfilmentType.InStock,
                variantStock: new Dictionary<Guid, int> { [variant.Id] = 0 }),
            default);

        Assert.Null(Stored(id).LeadTimeDays);
        Assert.Equal(0, variant.StockQuantity);
    }
}
