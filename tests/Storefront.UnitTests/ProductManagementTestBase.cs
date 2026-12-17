using Storefront.Application.Catalog;
using Storefront.Application.Exceptions;
using Storefront.Domain.Catalog;

namespace Storefront.UnitTests;

/// <summary>The shared setup and helpers of the product and variant rules (task 12).</summary>
public abstract class ProductManagementTestBase
{
    private protected readonly FakeRepositoryManager _repositories = new();
    private protected readonly ServiceManager _services;
    private protected Guid _categoryId;

    protected ProductManagementTestBase() => _services = new ServiceManager(_repositories, new FakeImageStorage());

    private protected async Task<Guid> CategoryAsync()
    {
        if (_categoryId == Guid.Empty)
        {
            _categoryId = (await _services.Category.CreateAsync(new NewCategory("Figures", "figures"), default)).Id;
        }

        return _categoryId;
    }

    private protected async Task<NewProduct> NewProductAsync(
        string name = "Dragon",
        string slug = "dragon",
        string shortDescription = "Short",
        FulfilmentType type = FulfilmentType.InStock,
        int? leadTimeDays = null) =>
        new(await CategoryAsync(), name, slug, shortDescription, "Long", type, leadTimeDays);

    private protected async Task<Guid> CreateProductAsync(
        string slug = "dragon",
        FulfilmentType type = FulfilmentType.InStock,
        int? leadTimeDays = null) =>
        (await _services.Product.CreateAsync(await NewProductAsync(slug: slug, type: type, leadTimeDays: leadTimeDays), default)).Id;

    private protected static NewVariant Variant(
        string sku = "SKU-1",
        long price = 100,
        long? compareAtPrice = null,
        int? stock = 5,
        int weight = 10,
        IReadOnlyDictionary<string, string>? attributes = null,
        bool isActive = true,
        int sortOrder = 0) =>
        new(sku, "Blue", price, weight, compareAtPrice, stock, attributes, isActive, sortOrder);

    private protected Product Stored(Guid id) => _repositories.Products.Single(p => p.Id == id);

    private protected static UpdateProduct Edit(
        Product product,
        string? name = null,
        string? slug = null,
        Guid? categoryId = null,
        FulfilmentType? type = null,
        int? leadTimeDays = null,
        uint? version = null,
        IReadOnlyDictionary<Guid, int>? variantStock = null) =>
        new(
            categoryId ?? product.CategoryId,
            name ?? product.Name,
            slug ?? product.Slug,
            product.ShortDescription,
            product.Description,
            type ?? product.FulfilmentType,
            leadTimeDays ?? product.LeadTimeDays,
            product.SeoTitle,
            product.SeoDescription,
            version ?? product.Version,
            variantStock);

    private protected async Task<Guid> PublishedWithVariantsAsync(params string[] skus)
    {
        var id = await CreateProductAsync();
        foreach (var (sku, index) in skus.Select((sku, index) => (sku, index)))
        {
            await _services.ProductVariants.AddVariantAsync(id, Variant(sku, sortOrder: index), default);
        }

        await _services.Product.SetStatusAsync(id, ProductStatus.Published, Stored(id).Version, default);
        return id;
    }

    private protected ProductVariant VariantOf(Guid productId, string sku) => Stored(productId).Variants.Single(v => v.Sku == sku);

    private protected static string[] SkuOrder(Product product) =>
        product.Variants.OrderBy(v => v.SortOrder).ThenBy(v => v.Sku).Select(v => v.Sku).ToArray();
}
