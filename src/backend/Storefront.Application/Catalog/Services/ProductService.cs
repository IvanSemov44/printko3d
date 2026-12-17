using Storefront.Application.Catalog.Queries;
using Storefront.Application.Contracts;
using Storefront.Application.Exceptions;
using Storefront.Domain.Catalog;

namespace Storefront.Application.Catalog;

// The product's own rules live here. Variants and images are separate services (IProductVariantService,
// IProductImageService), reached through IServiceManager.
internal sealed class ProductService(IRepositoryManager repositories) : IProductService
{

    public async Task<ProductAdminDto> CreateAsync(NewProduct input, CancellationToken cancellationToken)
    {
        var leadTimeDays = ProductRules.Validate(
            input.Name,
            input.Slug,
            input.ShortDescription,
            input.FulfilmentType,
            input.LeadTimeDays,
            input.SeoTitle,
            input.SeoDescription);
        await EnsureCategoryExistsAsync(input.CategoryId, cancellationToken);
        await EnsureSlugIsFreeAsync(input.Slug, exceptProductId: null, cancellationToken);

        var product = new Product
        {
            CategoryId = input.CategoryId,
            Name = input.Name.Trim(),
            Slug = input.Slug,
            ShortDescription = input.ShortDescription,
            Description = input.Description,
            FulfilmentType = input.FulfilmentType,
            LeadTimeDays = leadTimeDays,
            SeoTitle = input.SeoTitle,
            SeoDescription = input.SeoDescription,
        };
        repositories.Product.Create(product);
        await repositories.SaveAsync(cancellationToken);
        return await GetAsync(product.Id, cancellationToken);
    }

    public async Task<ProductAdminDto> UpdateAsync(
        Guid productId, UpdateProduct input, CancellationToken cancellationToken)
    {
        var leadTimeDays = ProductRules.Validate(
            input.Name,
            input.Slug,
            input.ShortDescription,
            input.FulfilmentType,
            input.LeadTimeDays,
            input.SeoTitle,
            input.SeoDescription);
        var product = await GetTrackedProductAsync(productId, cancellationToken);
        repositories.Product.ExpectVersion(product, input.Version);

        if (input.CategoryId != product.CategoryId)
        {
            await EnsureCategoryExistsAsync(input.CategoryId, cancellationToken);
        }

        if (input.Slug != product.Slug)
        {
            await EnsureSlugIsFreeAsync(input.Slug, productId, cancellationToken);
        }

        // Worked out before anything is changed, so a refused request leaves the product as it was.
        var stock = ProductRules.StockAfterTypeChange(product, input);

        product.CategoryId = input.CategoryId;
        product.Name = input.Name.Trim();
        product.Slug = input.Slug;
        product.ShortDescription = input.ShortDescription;
        product.Description = input.Description;
        product.FulfilmentType = input.FulfilmentType;
        product.LeadTimeDays = leadTimeDays;
        product.SeoTitle = input.SeoTitle;
        product.SeoDescription = input.SeoDescription;
        foreach (var variant in product.Variants)
        {
            if (stock.TryGetValue(variant.Id, out var quantity))
            {
                variant.StockQuantity = quantity;
            }
        }

        await repositories.SaveAsync(cancellationToken);
        return await GetAsync(productId, cancellationToken);
    }

    public async Task<ProductAdminDto> SetStatusAsync(
        Guid productId, ProductStatus status, uint version, CancellationToken cancellationToken)
    {
        var product = await GetTrackedProductAsync(productId, cancellationToken);
        repositories.Product.ExpectVersion(product, version);
        ApplyStatus(product, status);
        await repositories.SaveAsync(cancellationToken);
        return await GetAsync(productId, cancellationToken);
    }

    public Task PublishAsync(Guid productId, CancellationToken cancellationToken) =>
        SetStatusWithoutVersionAsync(productId, ProductStatus.Published, cancellationToken);

    public Task ArchiveAsync(Guid productId, CancellationToken cancellationToken) =>
        SetStatusWithoutVersionAsync(productId, ProductStatus.Archived, cancellationToken);

    public Task<PagedResult<ProductAdminListItemDto>> GetListAsync(
        ProductAdminListQuery query,
        CancellationToken cancellationToken) =>
        repositories.Catalog.GetAdminProductsAsync(query, cancellationToken);

    public async Task<ProductAdminDto> GetAsync(Guid productId, CancellationToken cancellationToken) =>
        await repositories.Catalog.GetAdminProductAsync(productId, cancellationToken)
            ?? throw CatalogNotFound.Product(productId);

    private Task<Product> GetTrackedProductAsync(Guid productId, CancellationToken cancellationToken) =>
        TrackedProducts.GetAsync(repositories, productId, cancellationToken);

    private async Task SetStatusWithoutVersionAsync(
        Guid productId,
        ProductStatus status,
        CancellationToken cancellationToken)
    {
        var product = await GetTrackedProductAsync(productId, cancellationToken);
        ApplyStatus(product, status);
        await repositories.SaveAsync(cancellationToken);
    }

    private static void ApplyStatus(Product product, ProductStatus status)
    {
        if (status == ProductStatus.Published && !product.Variants.Any(v => v.IsActive))
        {
            throw new ConflictException(
                "A product needs at least one active variant to be published.",
                "product.cannot_publish_without_active_variant");
        }

        product.Status = status;
    }

    private async Task EnsureCategoryExistsAsync(Guid categoryId, CancellationToken cancellationToken)
    {
        if (!await repositories.Category.ExistsAsync(categoryId, cancellationToken))
        {
            throw new NotFoundException($"Category {categoryId} was not found.", "product.category_not_found");
        }
    }

    private async Task EnsureSlugIsFreeAsync(string slug, Guid? exceptProductId, CancellationToken cancellationToken)
    {
        if (await repositories.Product.ExistsBySlugAsync(slug, exceptProductId, cancellationToken))
        {
            throw new ConflictException($"The slug '{slug}' is already used.", "product.slug_taken");
        }
    }
}
