using System.Text;
using System.Text.RegularExpressions;
using Storefront.Application.Catalog;
using Storefront.Application.Exceptions;
using Storefront.Domain.Catalog;

namespace Storefront.UnitTests;

/// <summary>The shared setup and helpers of the product image rules.</summary>
public abstract class ProductImageManagementTestBase
{
    private protected const int MaxBytes = 5 * 1024 * 1024;

    private protected readonly FakeRepositoryManager _repositories = new();
    private protected readonly FakeImageStorage _storage = new();
    private protected readonly ServiceManager _services;

    protected ProductImageManagementTestBase() => _services = new ServiceManager(_repositories, _storage);

    private protected Product Product => _repositories.Products[0];

    private protected static byte[] Jpeg(int length = 16) => Padded([0xFF, 0xD8, 0xFF, 0xE0], length);

    private protected static byte[] Png() => Padded([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], 16);

    private protected static byte[] Webp() => Padded("RIFF\0\0\0\0WEBP"u8.ToArray(), 16);

    private protected static byte[] Padded(byte[] start, int length)
    {
        var bytes = new byte[Math.Max(length, start.Length)];
        start.CopyTo(bytes, 0);
        return bytes;
    }

    private protected async Task<Guid> CreateProductAsync(string slug = "dragon", string sku = "SKU-1")
    {
        var categoryId = _repositories.Categories.FirstOrDefault()?.Id
            ?? (await _services.Category.CreateAsync(new NewCategory("Figures", "figures"), default)).Id;
        var productId = (await _services.Product.CreateAsync(
            new NewProduct(categoryId, "Dragon", slug, "Short", "Long", FulfilmentType.InStock),
            default)).Id;
        await _services.ProductVariants.AddVariantAsync(productId, new NewVariant(sku, "Blue", 100, 10, StockQuantity: 5), default);
        return productId;
    }

    // An upload goes last in order (the highest sortOrder plus one), so the new image is the last one of the answer.
    private protected async Task<Guid> UploadAsync(Guid productId, byte[]? content = null, string alt = "A dragon", Guid? variantId = null)
    {
        var product = await _services.ProductImages.UploadImageAsync(
            productId, new NewImageUpload(new MemoryStream(content ?? Jpeg()), alt, variantId), default);
        return product.Images[^1].Id;
    }

    private protected static void AssertOrder(Product product, params Guid[] expected) =>
        Assert.Equal(expected, product.Images.OrderBy(i => i.SortOrder).Select(i => i.Id).ToArray());
}
