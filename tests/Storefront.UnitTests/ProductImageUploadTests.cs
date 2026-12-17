using System.Text;
using System.Text.RegularExpressions;
using Storefront.Application.Catalog;
using Storefront.Application.Exceptions;
using Storefront.Domain.Catalog;

namespace Storefront.UnitTests;

/// <summary>Uploading a product image: the file, the key, the alt text and failures.</summary>
public sealed class ProductImageUploadTests : ProductImageManagementTestBase
{
    // ----- the file: type, size, count -----

    [Fact]
    public async Task Upload_StoresTheFile_AndTheRowPointsAtIt()
    {
        var productId = await CreateProductAsync();

        var imageId = await UploadAsync(productId);

        var image = Assert.Single(Product.Images);
        Assert.Equal(imageId, image.Id);
        Assert.Equal("image/jpeg", _storage.Files[image.StorageKey].ContentType);
        Assert.Equal(Jpeg(), _storage.Files[image.StorageKey].Content);
    }

    [Fact]
    public async Task Upload_ReturnsTheProduct_WithTheNewImageLast()
    {
        var productId = await CreateProductAsync();
        var first = await UploadAsync(productId);

        var product = await _services.ProductImages.UploadImageAsync(
            productId, new NewImageUpload(new MemoryStream(Jpeg()), "Second", null), default);

        Assert.Equal(productId, product.Id);
        Assert.Equal(first, product.Images[0].Id);
        Assert.Equal("Second", product.Images[^1].AltText);
        Assert.Equal(2, product.Images.Count);
    }

    [Theory]
    [InlineData("jpeg", "jpg", "image/jpeg")]
    [InlineData("png", "png", "image/png")]
    [InlineData("webp", "webp", "image/webp")]
    public async Task Upload_AcceptsJpegPngAndWebp_AndNamesTheKeyByTheDetectedType(string kind, string extension, string contentType)
    {
        var productId = await CreateProductAsync();
        var bytes = kind switch { "jpeg" => Jpeg(), "png" => Png(), _ => Webp() };

        await UploadAsync(productId, bytes);

        var image = Assert.Single(Product.Images);
        Assert.EndsWith("." + extension, image.StorageKey, StringComparison.Ordinal);
        Assert.Equal(contentType, _storage.Files[image.StorageKey].ContentType);
    }

    [Theory]
    [InlineData("svg")]
    [InlineData("gif")]
    [InlineData("text")]
    [InlineData("exe")]
    [InlineData("riff-but-not-webp")]
    [InlineData("truncated-jpeg")]
    public async Task Upload_RejectsAnyOtherContent_WhateverTheFileIsCalled(string kind)
    {
        var productId = await CreateProductAsync();
        // The service never sees the name or the Content-Type of the upload, so a renamed ".jpg" is judged by its bytes.
        var bytes = kind switch
        {
            "svg" => Encoding.UTF8.GetBytes("<svg xmlns=\"http://www.w3.org/2000/svg\"/>"),
            "gif" => Encoding.ASCII.GetBytes("GIF89a......"),
            "text" => Encoding.UTF8.GetBytes("just text pretending to be a picture"),
            "exe" => [0x4D, 0x5A, 0x90, 0x00, 0x03],
            "riff-but-not-webp" => "RIFF\0\0\0\0WAVEfmt "u8.ToArray(),
            _ => [0xFF, 0xD8],
        };

        var error = await Assert.ThrowsAsync<FileRejectedException>(() => UploadAsync(productId, bytes));

        Assert.Equal("image.type_not_allowed", error.Code);
        Assert.False(error.TooLarge);
        Assert.Empty(Product.Images);
        Assert.Empty(_storage.Files);
    }

    [Fact]
    public async Task Upload_RejectsAnEmptyFile()
    {
        var productId = await CreateProductAsync();

        var error = await Assert.ThrowsAsync<FileRejectedException>(() => UploadAsync(productId, []));

        Assert.Equal("image.empty", error.Code);
        Assert.Empty(_storage.Files);
    }

    [Fact]
    public async Task Upload_AcceptsAFileOfExactlyTheMaximumSize()
    {
        var productId = await CreateProductAsync();

        await UploadAsync(productId, Jpeg(MaxBytes));

        Assert.Single(Product.Images);
    }

    [Fact]
    public async Task Upload_RejectsAFileOneByteOverTheMaximum_AndStoresNothing()
    {
        var productId = await CreateProductAsync();

        var error = await Assert.ThrowsAsync<FileRejectedException>(() => UploadAsync(productId, Jpeg(MaxBytes + 1)));

        Assert.Equal("image.too_large", error.Code);
        Assert.True(error.TooLarge);
        Assert.Empty(Product.Images);
        Assert.Empty(_storage.Files);
    }

    [Fact]
    public async Task Upload_AcceptsTheTwentiethImage_AndRejectsTheTwentyFirst()
    {
        var productId = await CreateProductAsync();
        for (var n = 0; n < 20; n++)
        {
            await UploadAsync(productId);
        }

        var error = await Assert.ThrowsAsync<ConflictException>(() => UploadAsync(productId));

        Assert.Equal("image.limit_reached", error.Code);
        Assert.Equal(20, Product.Images.Count);
        Assert.Equal(20, _storage.Files.Count);
    }

    // ----- the key -----

    [Fact]
    public async Task Upload_MakesTheKeyOnTheServer_FromTheProductIdAndAGuidOnly()
    {
        var productId = await CreateProductAsync();

        await UploadAsync(productId);

        var key = Product.Images.Single().StorageKey;
        Assert.Matches(new Regex($"^products/{productId:D}/[0-9a-f]{{32}}\\.jpg$"), key);
    }

    [Fact]
    public async Task Upload_GivesEveryImageItsOwnKey()
    {
        var productId = await CreateProductAsync();

        await UploadAsync(productId);
        await UploadAsync(productId);

        Assert.Equal(2, Product.Images.Select(i => i.StorageKey).Distinct().Count());
    }

    // ----- alt text and variant -----

    [Fact]
    public async Task Upload_TrimsTheAltText_AndAcceptsExactly300Characters()
    {
        var productId = await CreateProductAsync();

        await UploadAsync(productId, alt: "  " + new string('a', 300) + "  ");

        Assert.Equal(new string('a', 300), Product.Images.Single().AltText);
    }

    [Theory]
    [InlineData(301)]
    [InlineData(0)]
    public async Task Upload_RejectsAnAltTextThatIsTooLongOrEmpty_AndStoresNothing(int length)
    {
        var productId = await CreateProductAsync();

        var error = await Assert.ThrowsAsync<ValidationFailedException>(
            () => UploadAsync(productId, alt: new string('a', length)));

        Assert.Contains("altText", error.Errors.Keys);
        Assert.Empty(_storage.Files);
    }

    [Fact]
    public async Task Upload_RejectsAnAltTextOfOnlySpaces()
    {
        var productId = await CreateProductAsync();

        await Assert.ThrowsAsync<ValidationFailedException>(() => UploadAsync(productId, alt: "   "));
    }

    [Fact]
    public async Task Upload_RejectsAVariantOfAnotherProduct()
    {
        var productId = await CreateProductAsync("dragon", "SKU-1");
        var otherId = await CreateProductAsync("owl", "SKU-2");
        var foreignVariant = _repositories.Products.Single(p => p.Id == otherId).Variants.Single().Id;

        var error = await Assert.ThrowsAsync<ValidationFailedException>(
            () => UploadAsync(productId, variantId: foreignVariant));

        Assert.Contains("variantId", error.Errors.Keys);
        Assert.Empty(_storage.Files);
    }

    [Fact]
    public async Task Upload_AcceptsAVariantOfTheSameProduct()
    {
        var productId = await CreateProductAsync();
        var variantId = Product.Variants.Single().Id;

        await UploadAsync(productId, variantId: variantId);

        Assert.Equal(variantId, Product.Images.Single().VariantId);
    }

    [Fact]
    public async Task Upload_ToAnUnknownProduct_IsNotFound()
    {
        await Assert.ThrowsAsync<NotFoundException>(() => UploadAsync(Guid.CreateVersion7()));
        Assert.Empty(_storage.Files);
    }

    // ----- primary and order on upload -----

    [Fact]
    public async Task FirstUpload_IsPrimary_AndLaterOnesAreNot()
    {
        var productId = await CreateProductAsync();

        var first = await UploadAsync(productId);
        var second = await UploadAsync(productId);

        Assert.True(Product.Images.Single(i => i.Id == first).IsPrimary);
        Assert.False(Product.Images.Single(i => i.Id == second).IsPrimary);
        AssertOrder(Product, first, second);
        Assert.Equal([0, 1], Product.Images.OrderBy(i => i.SortOrder).Select(i => i.SortOrder));
    }

    // ----- failures leave no file behind -----

    [Fact]
    public async Task Upload_WhenTheDatabaseFailsAfterTheFileIsStored_RemovesTheFile()
    {
        var productId = await CreateProductAsync();
        _repositories.SaveFailure = new InvalidOperationException("database is down");

        await Assert.ThrowsAsync<InvalidOperationException>(() => UploadAsync(productId));

        Assert.Empty(_storage.Files);
        Assert.Single(_storage.DeletedKeys);
    }

    [Fact]
    public async Task Upload_WhenTheStorageFails_AddsNoRow()
    {
        var productId = await CreateProductAsync();
        var savesBefore = _repositories.SaveCount;
        _storage.SaveFailure = new IOException("storage is down");

        await Assert.ThrowsAsync<IOException>(() => UploadAsync(productId));

        Assert.Empty(Product.Images);
        Assert.Equal(savesBefore, _repositories.SaveCount);
    }
}
