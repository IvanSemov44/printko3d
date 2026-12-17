using Storefront.Application.Carts.Queries;

namespace Storefront.Application.Contracts;

/// <summary>Read side of the cart: prices, names and states come from the variants at the moment of the read.</summary>
public interface ICartQueries
{
    /// <summary>The cart of the hash, at most <c>Cart.MaxItems</c> lines. An unknown hash gives an empty cart.</summary>
    Task<CartDto> GetAsync(byte[] tokenHash, CancellationToken cancellationToken);

    /// <summary>Reads what the cart needs to judge a variant (orderable, fulfilment, stock) in one query. Null when the variant does not exist.</summary>
    Task<VariantSupply?> GetSupplyAsync(Guid variantId, CancellationToken cancellationToken);
}
