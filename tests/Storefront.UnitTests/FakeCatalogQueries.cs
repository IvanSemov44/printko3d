using Storefront.Application.Catalog.Queries;
using Storefront.Application.Contracts;
using Storefront.Domain.Catalog;

namespace Storefront.UnitTests;

/// <summary>
/// The read side for the unit tests of the services, which return a DTO after a write (decision 0041). It builds the
/// DTO from the fake repositories; the real projection, counts included, is covered by the integration tests.
/// </summary>
internal sealed class FakeCatalogQueries(
    IReadOnlyList<Category> categories,
    IReadOnlyList<Product> products,
    IReadOnlyList<StoreSettings> settings) : ICatalogQueries
{
    public Task<IReadOnlyList<CategoryAdminDto>> GetAdminCategoriesAsync(CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<CategoryAdminDto>>(categories
            .OrderBy(c => c.SortOrder).ThenBy(c => c.Name).ThenBy(c => c.Id)
            .Select(ToAdminDto)
            .ToList());

    public Task<CategoryAdminDto?> GetAdminCategoryAsync(Guid id, CancellationToken cancellationToken) =>
        Task.FromResult(categories.Where(c => c.Id == id).Select(ToAdminDto).SingleOrDefault());

    public Task<IReadOnlyList<CategoryDto>> GetCategoriesAsync(CancellationToken cancellationToken) =>
        throw NotHere();

    public Task<PagedResult<ProductListItemDto>> GetProductsAsync(
        ProductListQuery query, CancellationToken cancellationToken) => throw NotHere();

    public Task<ProductDetailsDto?> GetProductBySlugAsync(string slug, CancellationToken cancellationToken) =>
        throw NotHere();

    public Task<PagedResult<ProductAdminListItemDto>> GetAdminProductsAsync(
        ProductAdminListQuery query, CancellationToken cancellationToken) => throw NotHere();

    public Task<ProductAdminDto?> GetAdminProductAsync(Guid id, CancellationToken cancellationToken) =>
        Task.FromResult(products.Where(p => p.Id == id).Select(ToAdminDto).SingleOrDefault());

    public Task<StoreSettingsDto?> GetStoreSettingsAsync(CancellationToken cancellationToken) => throw NotHere();

    public Task<StoreSettingsAdminDto?> GetAdminStoreSettingsAsync(CancellationToken cancellationToken) =>
        Task.FromResult(settings.Select(s => new StoreSettingsAdminDto(
            s.StoreName,
            s.DefaultCurrency,
            s.DefaultLocale,
            s.ContactEmail,
            s.ContactPhone,
            s.LogoKey,
            s.PrimaryColor,
            s.IsDemo,
            s.Version)).SingleOrDefault());

    public Task<IReadOnlyList<SitemapEntryDto>> GetSitemapEntriesAsync(int limit, CancellationToken cancellationToken) =>
        throw NotHere();

    // The product count needs the products table; the unit tests do not check it.
    private static CategoryAdminDto ToAdminDto(Category c) =>
        new(c.Id, c.ParentId, c.Name, c.Slug, c.Description, c.SortOrder, c.IsActive, ProductCount: 0, c.Version);

    private static ProductAdminDto ToAdminDto(Product p) =>
        new(
            p.Id,
            p.CategoryId,
            p.Name,
            p.Slug,
            p.ShortDescription,
            p.Description,
            p.FulfilmentType,
            p.LeadTimeDays,
            p.Status,
            p.SeoTitle,
            p.SeoDescription,
            p.Version,
            p.Variants
                .OrderBy(v => v.SortOrder).ThenBy(v => v.Id)
                .Select(v => new VariantAdminDto(
                    v.Id, v.Sku, v.Name, v.Price, v.CompareAtPrice, v.StockQuantity, v.WeightGrams, v.Attributes,
                    v.IsActive, v.SortOrder))
                .ToList(),
            p.Images
                .OrderBy(i => i.SortOrder).ThenBy(i => i.Id)
                .Select(i => new ProductImageDto(i.Id, i.VariantId, i.StorageKey, i.AltText, i.SortOrder, i.IsPrimary))
                .ToList());

    private static NotSupportedException NotHere() =>
        new("This read is covered by the integration tests.");
}
