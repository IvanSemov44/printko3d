using Storefront.Application.Exceptions;

namespace Storefront.Application.Catalog;

/// <summary>The not-found errors that more than one catalog service throws: each code is written once (debt D38).</summary>
internal static class CatalogNotFound
{
    private const string ProductCode = "product.not_found";

    /// <summary>A product looked up by its id, in the admin.</summary>
    public static NotFoundException Product(Guid id) => new($"Product {id} was not found.", ProductCode);

    /// <summary>A product looked up by its slug, in the shop: a draft or archived one is not found either.</summary>
    public static NotFoundException ProductBySlug() => new("The product was not found.", ProductCode);

    public static NotFoundException StoreSettings() => new("Store settings were not found.", "store_settings.not_found");
}
