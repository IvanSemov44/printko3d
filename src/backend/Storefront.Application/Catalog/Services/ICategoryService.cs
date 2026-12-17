using Storefront.Application.Catalog.Queries;

namespace Storefront.Application.Catalog;

public interface ICategoryService
{
    /// <summary>Returns the new category as GetAsync reads it. Throws ValidationFailedException, NotFoundException (unknown parent) or ConflictException (taken slug).</summary>
    Task<CategoryAdminDto> CreateAsync(NewCategory category, CancellationToken cancellationToken);

    /// <summary>Returns the category with its new version. Also throws ConflictException when <see cref="UpdateCategory.Version"/> is stale.</summary>
    Task<CategoryAdminDto> UpdateAsync(Guid id, UpdateCategory category, CancellationToken cancellationToken);

    /// <summary>Hides or shows the category in the shop and returns it with its new version. Nothing is deleted and products and subcategories stay.</summary>
    Task<CategoryAdminDto> SetActiveAsync(Guid id, bool isActive, uint version, CancellationToken cancellationToken);

    /// <summary>Swaps the category with its neighbour in the same group and returns all categories with their new versions. Does nothing at the edge of the group.</summary>
    Task<IReadOnlyList<CategoryAdminDto>> MoveAsync(Guid id, MoveDirection direction, uint version, CancellationToken cancellationToken);

    /// <summary>All categories, the inactive ones too.</summary>
    Task<IReadOnlyList<CategoryAdminDto>> GetAllAsync(CancellationToken cancellationToken);

    Task<CategoryAdminDto> GetAsync(Guid id, CancellationToken cancellationToken);
}
