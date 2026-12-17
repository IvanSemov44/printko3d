using Storefront.Application.Catalog.Queries;
using Storefront.Application.Contracts;
using Storefront.Domain.Catalog;

namespace Storefront.UnitTests;

/// <summary>
/// The read side for the unit tests of the services, which return a DTO after a write (decision 0041). It builds the
/// DTO from the fake repositories; the real projection, counts included, is covered by the integration tests.
/// </summary>
internal sealed class FakeCatalogQueries(IReadOnlyList<Category> categories) : ICatalogQueries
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
        throw NotHere();

    public Task<StoreSettingsDto?> GetStoreSettingsAsync(CancellationToken cancellationToken) => throw NotHere();

    public Task<IReadOnlyList<SitemapEntryDto>> GetSitemapEntriesAsync(int limit, CancellationToken cancellationToken) =>
        throw NotHere();

    // The product count needs the products table; the unit tests do not check it.
    private static CategoryAdminDto ToAdminDto(Category c) =>
        new(c.Id, c.ParentId, c.Name, c.Slug, c.Description, c.SortOrder, c.IsActive, ProductCount: 0, c.Version);

    private static NotSupportedException NotHere() =>
        new("This read is covered by the integration tests.");
}
