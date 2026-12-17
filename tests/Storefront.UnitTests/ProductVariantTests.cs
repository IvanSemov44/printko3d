using Storefront.Application.Catalog;
using Storefront.Application.Exceptions;
using Storefront.Domain.Catalog;

namespace Storefront.UnitTests;

/// <summary>Adding and editing a variant in the admin panel (task 12).</summary>
public sealed class ProductVariantTests : ProductManagementTestBase
{
    // --- Adding and editing a variant ---

    [Theory]
    [InlineData("")]
    [InlineData("  ")]
    public async Task AddVariant_WithoutSku_IsRejectedOnTheSkuField(string sku)
    {
        var id = await CreateProductAsync();

        var error = await Assert.ThrowsAsync<ValidationFailedException>(
            () => _services.ProductVariants.AddVariantAsync(id, Variant(sku), default));

        Assert.Contains("sku", error.Errors.Keys);
        Assert.Empty(Stored(id).Variants);
    }

    [Fact]
    public async Task AddVariant_ReturnsTheProductWithTheNewVariant()
    {
        var id = await CreateProductAsync();

        var product = await _services.ProductVariants.AddVariantAsync(id, Variant("SKU-1"), default);

        Assert.Equal(id, product.Id);
        Assert.Equal(Stored(id).Variants.Single().Id, Assert.Single(product.Variants).Id);
    }

    [Fact]
    public async Task AddVariant_WithASkuUsedByAnotherProduct_IsAConflictWithTheVariantCode()
    {
        var first = await CreateProductAsync("dragon");
        var second = await CreateProductAsync("phoenix");
        await _services.ProductVariants.AddVariantAsync(first, Variant("SKU-1"), default);

        var error = await Assert.ThrowsAsync<ConflictException>(
            () => _services.ProductVariants.AddVariantAsync(second, Variant("SKU-1"), default));

        Assert.Equal("variant.sku_taken", error.Code);
        Assert.Empty(Stored(second).Variants);
    }

    [Fact]
    public async Task AddVariant_ToAnUnknownProduct_IsNotFoundWithTheProductCode()
    {
        var error = await Assert.ThrowsAsync<NotFoundException>(
            () => _services.ProductVariants.AddVariantAsync(Guid.CreateVersion7(), Variant(), default));

        Assert.Equal("product.not_found", error.Code);
    }

    [Fact]
    public async Task AddVariant_SkuOf100CharactersIsAccepted_And101IsRejected()
    {
        var id = await CreateProductAsync();
        await _services.ProductVariants.AddVariantAsync(id, Variant(new string('A', 100)), default);

        var error = await Assert.ThrowsAsync<ValidationFailedException>(
            () => _services.ProductVariants.AddVariantAsync(id, Variant(new string('B', 101)), default));
        Assert.Contains("sku", error.Errors.Keys);
    }

    [Theory]
    [InlineData(0, true)]
    [InlineData(1, true)]
    [InlineData(-1, false)]
    public async Task AddVariant_PriceMustNotBeNegative(long price, bool accepted)
    {
        var id = await CreateProductAsync();

        if (accepted)
        {
            await _services.ProductVariants.AddVariantAsync(id, Variant(price: price), default);
            Assert.Single(Stored(id).Variants);
        }
        else
        {
            var error = await Assert.ThrowsAsync<ValidationFailedException>(
                () => _services.ProductVariants.AddVariantAsync(id, Variant(price: price), default));
            Assert.Contains("price", error.Errors.Keys);
        }
    }

    [Fact]
    public async Task AddVariant_WeightMustNotBeNegative()
    {
        var id = await CreateProductAsync();
        await _services.ProductVariants.AddVariantAsync(id, Variant("A", weight: 0), default);

        var error = await Assert.ThrowsAsync<ValidationFailedException>(
            () => _services.ProductVariants.AddVariantAsync(id, Variant("B", weight: -1), default));

        Assert.Contains("weightGrams", error.Errors.Keys);
    }

    [Theory]
    [InlineData(100, 100, true)]
    [InlineData(100, 101, true)]
    [InlineData(100, 99, false)]
    [InlineData(0, 0, true)]
    public async Task AddVariant_CompareAtPriceMustNotBeLessThanThePrice(long price, long compareAt, bool accepted)
    {
        var id = await CreateProductAsync();

        if (accepted)
        {
            await _services.ProductVariants.AddVariantAsync(id, Variant(price: price, compareAtPrice: compareAt), default);
            Assert.Single(Stored(id).Variants);
        }
        else
        {
            var error = await Assert.ThrowsAsync<ValidationFailedException>(
                () => _services.ProductVariants.AddVariantAsync(id, Variant(price: price, compareAtPrice: compareAt), default));
            Assert.Contains("compareAtPrice", error.Errors.Keys);
        }
    }

    [Fact]
    public async Task AddVariant_NegativeCompareAtPriceIsRejected()
    {
        var id = await CreateProductAsync();

        var error = await Assert.ThrowsAsync<ValidationFailedException>(
            () => _services.ProductVariants.AddVariantAsync(id, Variant(price: 0, compareAtPrice: -1), default));

        Assert.Contains("compareAtPrice", error.Errors.Keys);
    }

    [Fact]
    public async Task AddVariant_ToAnInStockProduct_NeedsStock()
    {
        var id = await CreateProductAsync();

        var error = await Assert.ThrowsAsync<ValidationFailedException>(
            () => _services.ProductVariants.AddVariantAsync(id, Variant(stock: null), default));

        Assert.Contains("stockQuantity", error.Errors.Keys);
    }

    [Fact]
    public async Task AddVariant_ToAMadeToOrderProduct_MustHaveNoStock()
    {
        var id = await CreateProductAsync(type: FulfilmentType.MadeToOrder, leadTimeDays: 7);

        var error = await Assert.ThrowsAsync<ValidationFailedException>(
            () => _services.ProductVariants.AddVariantAsync(id, Variant(stock: 3), default));
        Assert.Contains("stockQuantity", error.Errors.Keys);

        await _services.ProductVariants.AddVariantAsync(id, Variant(stock: null), default);
        Assert.Single(Stored(id).Variants);
    }

    [Fact]
    public async Task AddVariant_AttributesAreLimitedInCountAndLength()
    {
        var id = await CreateProductAsync();
        var ten = Enumerable.Range(0, 10).ToDictionary(i => $"k{i}", _ => "v");
        await _services.ProductVariants.AddVariantAsync(id, Variant("A", attributes: ten), default);

        var eleven = Enumerable.Range(0, 11).ToDictionary(i => $"k{i}", _ => "v");
        var tooMany = await Assert.ThrowsAsync<ValidationFailedException>(
            () => _services.ProductVariants.AddVariantAsync(id, Variant("B", attributes: eleven), default));
        var longKey = await Assert.ThrowsAsync<ValidationFailedException>(() => _services.ProductVariants.AddVariantAsync(
            id, Variant("C", attributes: new Dictionary<string, string> { [new string('k', 51)] = "v" }), default));
        var longValue = await Assert.ThrowsAsync<ValidationFailedException>(() => _services.ProductVariants.AddVariantAsync(
            id, Variant("D", attributes: new Dictionary<string, string> { ["k"] = new string('v', 101) }), default));
        var blankKey = await Assert.ThrowsAsync<ValidationFailedException>(() => _services.ProductVariants.AddVariantAsync(
            id, Variant("E", attributes: new Dictionary<string, string> { [" "] = "v" }), default));

        Assert.All([tooMany, longKey, longValue, blankKey], e => Assert.Contains("attributes", e.Errors.Keys));

        await _services.ProductVariants.AddVariantAsync(id, Variant("F", attributes: new Dictionary<string, string>
        {
            [new string('k', 50)] = new string('v', 100),
        }), default);
    }

    [Fact]
    public async Task UpdateVariant_ChangesTheFields_AndKeepsItsOwnSku()
    {
        var id = await CreateProductAsync();
        await _services.ProductVariants.AddVariantAsync(id, Variant("SKU-1"), default);
        var variant = Stored(id).Variants.Single();

        var product = await _services.ProductVariants.UpdateVariantAsync(
            id, variant.Id, new UpdateVariant("SKU-1", "Red", 250, 20, 300, 9), default);

        Assert.Equal("Red", variant.Name);
        Assert.Equal("Red", Assert.Single(product.Variants).Name);
        Assert.Equal(250, variant.Price);
        Assert.Equal(300, variant.CompareAtPrice);
        Assert.Equal(9, variant.StockQuantity);
    }

    [Fact]
    public async Task UpdateVariant_ToTheSkuOfAnotherVariant_IsAConflictWithTheVariantCode()
    {
        var id = await CreateProductAsync();
        await _services.ProductVariants.AddVariantAsync(id, Variant("A"), default);
        await _services.ProductVariants.AddVariantAsync(id, Variant("B"), default);
        var second = Stored(id).Variants.Single(v => v.Sku == "B");

        var error = await Assert.ThrowsAsync<ConflictException>(() => _services.ProductVariants.UpdateVariantAsync(
            id, second.Id, new UpdateVariant("A", "Blue", 100, 10, null, 5), default));

        Assert.Equal("variant.sku_taken", error.Code);
        Assert.Equal("B", second.Sku);
    }

    [Fact]
    public async Task UpdateVariant_OfAnUnknownVariant_IsNotFoundWithTheVariantCode()
    {
        var id = await CreateProductAsync();

        var error = await Assert.ThrowsAsync<NotFoundException>(() => _services.ProductVariants.UpdateVariantAsync(
            id, Guid.CreateVersion7(), new UpdateVariant("A", "Blue", 100, 10, null, 5), default));

        Assert.Equal("variant.not_found", error.Code);
    }

    [Fact]
    public async Task UpdateVariant_OfAnotherProduct_IsNotFound()
    {
        var first = await CreateProductAsync("dragon");
        var second = await CreateProductAsync("phoenix");
        await _services.ProductVariants.AddVariantAsync(first, Variant("A"), default);
        var variant = Stored(first).Variants.Single();

        var error = await Assert.ThrowsAsync<NotFoundException>(() => _services.ProductVariants.UpdateVariantAsync(
            second, variant.Id, new UpdateVariant("A", "Blue", 100, 10, null, 5), default));

        Assert.Equal("variant.not_found", error.Code);
    }

    [Fact]
    public async Task UpdateVariant_FollowsTheSameRulesAsAdding()
    {
        var id = await CreateProductAsync();
        await _services.ProductVariants.AddVariantAsync(id, Variant("A"), default);
        var variant = Stored(id).Variants.Single();

        var error = await Assert.ThrowsAsync<ValidationFailedException>(() => _services.ProductVariants.UpdateVariantAsync(
            id, variant.Id, new UpdateVariant("A", "Blue", 100, 10, CompareAtPrice: 99, StockQuantity: null), default));

        Assert.Contains("compareAtPrice", error.Errors.Keys);
        Assert.Contains("stockQuantity", error.Errors.Keys);
    }
}
