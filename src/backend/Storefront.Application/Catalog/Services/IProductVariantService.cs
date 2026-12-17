using Storefront.Domain.Catalog;

namespace Storefront.Application.Catalog;

/// <summary>The variants of a product: their own rules, apart from the product's (debt D67).</summary>
public interface IProductVariantService
{
    Task<Guid> AddVariantAsync(Guid productId, NewVariant variant, CancellationToken cancellationToken);

    Task UpdateVariantAsync(Guid productId, Guid variantId, UpdateVariant input, CancellationToken cancellationToken);

    /// <summary>The last active variant of a published product cannot be deactivated.</summary>
    Task SetVariantActiveAsync(Guid productId, Guid variantId, bool isActive, CancellationToken cancellationToken);

    Task MoveVariantAsync(Guid productId, Guid variantId, MoveDirection direction, CancellationToken cancellationToken);
}
