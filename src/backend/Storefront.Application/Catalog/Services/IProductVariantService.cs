using Storefront.Application.Catalog.Queries;
using Storefront.Domain.Catalog;

namespace Storefront.Application.Catalog;

/// <summary>
/// The variants of a product: their own rules, apart from the product's (debt D67). Every write returns the whole product
/// as GET of the product reads it (decision 0041).
/// </summary>
public interface IProductVariantService
{
    Task<ProductAdminDto> AddVariantAsync(Guid productId, NewVariant variant, CancellationToken cancellationToken);

    Task<ProductAdminDto> UpdateVariantAsync(Guid productId, Guid variantId, UpdateVariant input, CancellationToken cancellationToken);

    /// <summary>The last active variant of a published product cannot be deactivated.</summary>
    Task<ProductAdminDto> SetVariantActiveAsync(Guid productId, Guid variantId, bool isActive, CancellationToken cancellationToken);

    Task<ProductAdminDto> MoveVariantAsync(Guid productId, Guid variantId, MoveDirection direction, CancellationToken cancellationToken);
}
