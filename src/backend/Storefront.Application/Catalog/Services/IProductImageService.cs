using Storefront.Application.Catalog.Queries;

namespace Storefront.Application.Catalog;

/// <summary>
/// The images of a product: the files in the storage and their rows (debt D67). Upload, update, primary and move return
/// the whole product as GET of the product reads it (decision 0041).
/// </summary>
public interface IProductImageService
{
    Task<Guid> AddImageAsync(Guid productId, NewImage image, CancellationToken cancellationToken);

    /// <summary>
    /// Checks the file (type from its first bytes, size, count), stores it and adds the row. The first image of a product
    /// is its primary one.
    /// </summary>
    Task<ProductAdminDto> UploadImageAsync(Guid productId, NewImageUpload input, CancellationToken cancellationToken);

    Task<ProductAdminDto> UpdateImageAsync(Guid productId, Guid imageId, UpdateImage input, CancellationToken cancellationToken);

    /// <summary>Makes the image the primary one of its product and the old primary one an ordinary image.</summary>
    Task<ProductAdminDto> SetPrimaryImageAsync(Guid productId, Guid imageId, CancellationToken cancellationToken);

    /// <summary>Moves an image one place and renumbers the images of the product 0, 1, 2...</summary>
    Task<ProductAdminDto> MoveImageAsync(Guid productId, Guid imageId, MoveDirection direction, CancellationToken cancellationToken);

    /// <summary>Removes the row and the file. If the primary image goes, the first one in order becomes primary.</summary>
    Task DeleteImageAsync(Guid productId, Guid imageId, CancellationToken cancellationToken);
}
