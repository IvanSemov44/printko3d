using Storefront.Application.Catalog.Queries;
using Storefront.Domain.Catalog;

namespace Storefront.Application.Catalog;

public interface IProductService
{
    /// <summary>Returns the new product as GetAsync reads it.</summary>
    Task<ProductAdminDto> CreateAsync(NewProduct product, CancellationToken cancellationToken);

    /// <summary>Returns the product with its new version.</summary>
    Task<ProductAdminDto> UpdateAsync(Guid productId, UpdateProduct input, CancellationToken cancellationToken);

    /// <summary>
    /// Publishing needs an active variant. Archiving and going back to draft hide the product from the shop. Returns the
    /// product with its new version.
    /// </summary>
    Task<ProductAdminDto> SetStatusAsync(Guid productId, ProductStatus status, uint version, CancellationToken cancellationToken);

    Task PublishAsync(Guid productId, CancellationToken cancellationToken);

    Task ArchiveAsync(Guid productId, CancellationToken cancellationToken);

    Task<PagedResult<ProductAdminListItemDto>> GetListAsync(ProductAdminListQuery query, CancellationToken cancellationToken);

    Task<ProductAdminDto> GetAsync(Guid productId, CancellationToken cancellationToken);
}
