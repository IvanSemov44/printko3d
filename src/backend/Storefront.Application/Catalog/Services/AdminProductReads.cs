using Storefront.Application.Catalog.Queries;
using Storefront.Application.Contracts;

namespace Storefront.Application.Catalog;

/// <summary>
/// The read of one product for the admin, which GET of the product and every write on the product, its variants and its
/// images return (decision 0041).
/// </summary>
internal static class AdminProductReads
{
    public static async Task<ProductAdminDto> GetAsync(
        IRepositoryManager repositories,
        Guid productId,
        CancellationToken cancellationToken) =>
        await repositories.Catalog.GetAdminProductAsync(productId, cancellationToken)
            ?? throw CatalogNotFound.Product(productId);
}
