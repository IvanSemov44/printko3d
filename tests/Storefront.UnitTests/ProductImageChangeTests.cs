using System.Text;
using System.Text.RegularExpressions;
using Storefront.Application.Catalog;
using Storefront.Application.Exceptions;
using Storefront.Domain.Catalog;

namespace Storefront.UnitTests;

/// <summary>Changing, ordering, choosing the primary and deleting product images.</summary>
public sealed class ProductImageChangeTests : ProductImageManagementTestBase
{
    // ----- update -----

    [Fact]
    public async Task Update_ChangesTheAltText_AndTheVariant()
    {
        var productId = await CreateProductAsync();
        var imageId = await UploadAsync(productId);
        var variantId = Product.Variants.Single().Id;

        var product = await _services.ProductImages.UpdateImageAsync(
            productId, imageId, new UpdateImage(" New alt ", variantId), default);

        var image = Product.Images.Single();
        Assert.Equal("New alt", image.AltText);
        Assert.Equal(variantId, image.VariantId);
        Assert.Equal("New alt", Assert.Single(product.Images).AltText);
    }

    [Fact]
    public async Task Update_CanTakeTheVariantAway()
    {
        var productId = await CreateProductAsync();
        var imageId = await UploadAsync(productId, variantId: Product.Variants.Single().Id);

        await _services.ProductImages.UpdateImageAsync(productId, imageId, new UpdateImage("Alt", null), default);

        Assert.Null(Product.Images.Single().VariantId);
    }

    [Fact]
    public async Task Update_RejectsABadAltText_AndAForeignVariant_AndKeepsTheImage()
    {
        var productId = await CreateProductAsync("dragon", "SKU-1");
        var otherId = await CreateProductAsync("owl", "SKU-2");
        var foreignVariant = _repositories.Products.Single(p => p.Id == otherId).Variants.Single().Id;
        var imageId = await UploadAsync(productId, alt: "Keep me");

        await Assert.ThrowsAsync<ValidationFailedException>(
            () => _services.ProductImages.UpdateImageAsync(productId, imageId, new UpdateImage(new string('a', 301)), default));
        await Assert.ThrowsAsync<ValidationFailedException>(
            () => _services.ProductImages.UpdateImageAsync(productId, imageId, new UpdateImage("Alt", foreignVariant), default));

        Assert.Equal("Keep me", _repositories.Products.Single(p => p.Id == productId).Images.Single().AltText);
    }

    [Fact]
    public async Task Update_OfAnImageOfAnotherProduct_IsNotFound()
    {
        var productId = await CreateProductAsync("dragon", "SKU-1");
        var otherId = await CreateProductAsync("owl", "SKU-2");
        var imageOfOther = await UploadAsync(otherId);

        var error = await Assert.ThrowsAsync<NotFoundException>(
            () => _services.ProductImages.UpdateImageAsync(productId, imageOfOther, new UpdateImage("Alt"), default));

        Assert.Equal("image.not_found", error.Code);
    }

    // ----- primary -----

    [Fact]
    public async Task SetPrimary_MakesTheOldPrimaryAnOrdinaryImage_InOneOperation()
    {
        var productId = await CreateProductAsync();
        var first = await UploadAsync(productId);
        var second = await UploadAsync(productId);

        var product = await _services.ProductImages.SetPrimaryImageAsync(productId, second, default);

        var primary = Assert.Single(Product.Images, i => i.IsPrimary);
        Assert.Equal(second, primary.Id);
        Assert.Equal(second, Assert.Single(product.Images, i => i.IsPrimary).Id);
        Assert.False(Product.Images.Single(i => i.Id == first).IsPrimary);
    }

    [Fact]
    public async Task SetPrimary_OnTheCurrentPrimary_ChangesNothing()
    {
        var productId = await CreateProductAsync();
        var first = await UploadAsync(productId);
        await UploadAsync(productId);
        var savesBefore = _repositories.SaveCount;

        var product = await _services.ProductImages.SetPrimaryImageAsync(productId, first, default);

        Assert.Equal(first, Assert.Single(Product.Images, i => i.IsPrimary).Id);
        Assert.Equal(savesBefore, _repositories.SaveCount);
        Assert.Equal(first, Assert.Single(product.Images, i => i.IsPrimary).Id);
    }

    [Fact]
    public async Task SetPrimary_OfAnUnknownImage_IsNotFound()
    {
        var productId = await CreateProductAsync();
        await UploadAsync(productId);

        await Assert.ThrowsAsync<NotFoundException>(
            () => _services.ProductImages.SetPrimaryImageAsync(productId, Guid.CreateVersion7(), default));
    }

    // ----- order -----

    [Fact]
    public async Task Move_SwapsNeighbours_AndNumbersTheImages0To2()
    {
        var productId = await CreateProductAsync();
        var a = await UploadAsync(productId);
        var b = await UploadAsync(productId);
        var c = await UploadAsync(productId);

        var product = await _services.ProductImages.MoveImageAsync(productId, c, MoveDirection.Up, default);

        AssertOrder(Product, a, c, b);
        Assert.Equal([a, c, b], product.Images.Select(i => i.Id));
        Assert.Equal([0, 1, 2], Product.Images.Select(i => i.SortOrder).Order());
    }

    [Fact]
    public async Task Move_TheFirstUp_ChangesNothing()
    {
        var productId = await CreateProductAsync();
        var a = await UploadAsync(productId);
        var b = await UploadAsync(productId);

        await _services.ProductImages.MoveImageAsync(productId, a, MoveDirection.Up, default);

        AssertOrder(Product, a, b);
    }

    [Fact]
    public async Task Move_TheLastDown_ChangesNothing()
    {
        var productId = await CreateProductAsync();
        var a = await UploadAsync(productId);
        var b = await UploadAsync(productId);

        await _services.ProductImages.MoveImageAsync(productId, b, MoveDirection.Down, default);

        AssertOrder(Product, a, b);
    }

    [Fact]
    public async Task Move_RenumbersGapsAndEqualNumbers()
    {
        var productId = await CreateProductAsync();
        var a = await UploadAsync(productId);
        var b = await UploadAsync(productId);
        var c = await UploadAsync(productId);
        Product.Images.Single(i => i.Id == a).SortOrder = 5;
        Product.Images.Single(i => i.Id == b).SortOrder = 5;
        Product.Images.Single(i => i.Id == c).SortOrder = 9;

        await _services.ProductImages.MoveImageAsync(productId, c, MoveDirection.Up, default);

        Assert.Equal([0, 1, 2], Product.Images.Select(i => i.SortOrder).Order());
        Assert.Equal(1, Product.Images.Single(i => i.Id == c).SortOrder);
    }

    // ----- delete -----

    [Fact]
    public async Task Delete_RemovesTheRow_AndTheFile()
    {
        var productId = await CreateProductAsync();
        var first = await UploadAsync(productId);
        var second = await UploadAsync(productId);
        var key = Product.Images.Single(i => i.Id == second).StorageKey;

        await _services.ProductImages.DeleteImageAsync(productId, second, default);

        Assert.Equal(first, Assert.Single(Product.Images).Id);
        Assert.DoesNotContain(key, _storage.Files.Keys);
    }

    [Fact]
    public async Task Delete_OfThePrimary_MakesTheFirstInOrderPrimary_AndRenumbers()
    {
        var productId = await CreateProductAsync();
        var a = await UploadAsync(productId);
        var b = await UploadAsync(productId);
        var c = await UploadAsync(productId);

        await _services.ProductImages.DeleteImageAsync(productId, a, default);

        var primary = Assert.Single(Product.Images, i => i.IsPrimary);
        Assert.Equal(b, primary.Id);
        AssertOrder(Product, b, c);
        Assert.Equal([0, 1], Product.Images.Select(i => i.SortOrder).Order());
    }

    [Fact]
    public async Task Delete_OfAnOrdinaryImage_KeepsThePrimary()
    {
        var productId = await CreateProductAsync();
        var a = await UploadAsync(productId);
        var b = await UploadAsync(productId);

        await _services.ProductImages.DeleteImageAsync(productId, b, default);

        Assert.Equal(a, Assert.Single(Product.Images, i => i.IsPrimary).Id);
    }

    [Fact]
    public async Task Delete_OfTheOnlyImage_LeavesTheProductWithoutAnImage()
    {
        var productId = await CreateProductAsync();
        var only = await UploadAsync(productId);

        await _services.ProductImages.DeleteImageAsync(productId, only, default);

        Assert.Empty(Product.Images);
        Assert.Empty(_storage.Files);
    }

    [Fact]
    public async Task Delete_WhenTheDatabaseFails_KeepsTheFile()
    {
        var productId = await CreateProductAsync();
        var imageId = await UploadAsync(productId);
        _repositories.SaveFailure = new InvalidOperationException("database is down");

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => _services.ProductImages.DeleteImageAsync(productId, imageId, default));

        // A row that points at a missing file is the one thing that must never happen.
        Assert.Single(_storage.Files);
        Assert.Empty(_storage.DeletedKeys);
    }

    [Fact]
    public async Task Delete_OfAnUnknownImage_IsNotFound()
    {
        var productId = await CreateProductAsync();

        var error = await Assert.ThrowsAsync<NotFoundException>(
            () => _services.ProductImages.DeleteImageAsync(productId, Guid.CreateVersion7(), default));

        Assert.Equal("image.not_found", error.Code);
    }
}
