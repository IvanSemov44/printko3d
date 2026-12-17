using Microsoft.EntityFrameworkCore;
using Storefront.Application.Catalog.Queries;
using Storefront.Application.Contracts;
using Storefront.Domain.Catalog;
using Storefront.Infrastructure.Persistence;

namespace Storefront.Infrastructure.Repositories;

/// <summary>The admin panel's reads of products: the list and one product with its variants and images.</summary>
internal sealed class AdminProductQueries(StorefrontDbContext context)
{
    public async Task<PagedResult<ProductAdminListItemDto>> GetAdminProductsAsync(
        ProductAdminListQuery query,
        CancellationToken cancellationToken)
    {
        var products = context.Products.AsNoTracking();

        if (query.Status is { } status)
        {
            products = products.Where(p => p.Status == status);
        }

        if (query.CategoryId is { } categoryId)
        {
            products = products.Where(p => p.CategoryId == categoryId);
        }

        if (query.Search is { } search)
        {
            // % and _ typed by the admin are plain characters, not wildcards.
            var escape = ((char)92).ToString();
            var pattern = "%" + search.Replace(escape, escape + escape).Replace("%", escape + "%").Replace("_", escape + "_") + "%";
            products = products.Where(p => EF.Functions.ILike(p.Name, pattern, escape));
        }

        var totalCount = await products.CountAsync(cancellationToken);

        var items = await products
            .OrderBy(p => p.Name)
            .ThenBy(p => p.Id)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(p => new ProductAdminListItemDto(
                p.Id,
                p.Name,
                p.Slug,
                p.CategoryId,
                context.Categories.Where(c => c.Id == p.CategoryId).Select(c => c.Name).First(),
                p.Status,
                p.FulfilmentType,
                p.Variants.Count,
                p.Variants.Where(v => v.IsActive).Min(v => (long?)v.Price),
                p.FulfilmentType == FulfilmentType.InStock
                    ? p.Variants.Where(v => v.IsActive).Sum(v => v.StockQuantity)
                    : null,
                p.Version))
            .ToListAsync(cancellationToken);

        return new PagedResult<ProductAdminListItemDto>(items, query.Page, query.PageSize, totalCount);
    }

    public Task<ProductAdminDto?> GetAdminProductAsync(Guid id, CancellationToken cancellationToken) =>
        context.Products
            .AsNoTracking()
            .Where(p => p.Id == id)
            .Select(p => new ProductAdminDto(
                p.Id,
                p.CategoryId,
                p.Name,
                p.Slug,
                p.ShortDescription,
                p.Description,
                p.FulfilmentType,
                p.LeadTimeDays,
                p.Status,
                p.SeoTitle,
                p.SeoDescription,
                p.Version,
                p.Variants
                    .OrderBy(v => v.SortOrder)
                    .ThenBy(v => v.Id)
                    .Select(v => new VariantAdminDto(
                        v.Id,
                        v.Sku,
                        v.Name,
                        v.Price,
                        v.CompareAtPrice,
                        v.StockQuantity,
                        v.WeightGrams,
                        v.Attributes,
                        v.IsActive,
                        v.SortOrder))
                    .ToList(),
                p.Images
                    .OrderBy(i => i.SortOrder)
                    .ThenBy(i => i.Id)
                    .Select(i => new ProductImageDto(i.Id, i.VariantId, i.StorageKey, i.AltText, i.SortOrder, i.IsPrimary))
                    .ToList()))
            .SingleOrDefaultAsync(cancellationToken);
}
