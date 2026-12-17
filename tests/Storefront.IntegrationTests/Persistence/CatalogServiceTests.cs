using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Storefront.Application.Catalog;
using Storefront.Application.Exceptions;
using Storefront.Domain.Catalog;

namespace Storefront.IntegrationTests.Persistence;

[Collection(PostgresCollection.Name)]
public sealed class CatalogServiceTests(PostgresFixture postgres)
{
    [Fact]
    public async Task CreatedProduct_WithVariant_IsStoredAndPublished()
    {
        var database = await postgres.CreateDatabaseAsync();
        await using var factory = new ApiFactory(database.ConnectionString);
        await using var scope = factory.Services.CreateAsyncScope();
        var services = scope.ServiceProvider.GetRequiredService<IServiceManager>();

        var categoryId = (await services.Category.CreateAsync(new NewCategory("Figures", "figures"), default)).Id;
        var productId = (await services.Product.CreateAsync(
            new NewProduct(categoryId, "Dragon", "dragon", "Short", "Long", FulfilmentType.InStock),
            default)).Id;
        await services.ProductVariants.AddVariantAsync(
            productId,
            new NewVariant("DRG-001", "Blue", 1500, 100, StockQuantity: 5),
            default);
        await services.Product.PublishAsync(productId, default);

        await using var read = database.CreateContext();
        var stored = await read.Products.Include(p => p.Variants).AsNoTracking().SingleAsync();
        Assert.Equal(ProductStatus.Published, stored.Status);
        Assert.Equal("DRG-001", Assert.Single(stored.Variants).Sku);
    }

    [Fact]
    public async Task PublishingAProductWithoutVariants_IsRejected_AndNothingChanges()
    {
        var database = await postgres.CreateDatabaseAsync();
        await using var factory = new ApiFactory(database.ConnectionString);
        await using var scope = factory.Services.CreateAsyncScope();
        var services = scope.ServiceProvider.GetRequiredService<IServiceManager>();
        var categoryId = (await services.Category.CreateAsync(new NewCategory("Figures", "figures"), default)).Id;
        var productId = (await services.Product.CreateAsync(
            new NewProduct(categoryId, "Dragon", "dragon", "Short", "Long", FulfilmentType.InStock),
            default)).Id;

        var error = await Assert.ThrowsAsync<ConflictException>(() => services.Product.PublishAsync(productId, default));
        Assert.Equal("product.cannot_publish_without_active_variant", error.Code);

        await using var read = database.CreateContext();
        Assert.Equal(ProductStatus.Draft, (await read.Products.AsNoTracking().SingleAsync()).Status);
    }

    [Fact]
    public async Task ProductWithATakenSlug_IsRejected_WithTheProductCode_NotTheCategoryOne()
    {
        var database = await postgres.CreateDatabaseAsync();
        await using var factory = new ApiFactory(database.ConnectionString);
        await using var scope = factory.Services.CreateAsyncScope();
        var services = scope.ServiceProvider.GetRequiredService<IServiceManager>();
        var categoryId = (await services.Category.CreateAsync(new NewCategory("Figures", "figures"), default)).Id;
        await services.Product.CreateAsync(
            new NewProduct(categoryId, "Dragon", "dragon", "Short", "Long", FulfilmentType.InStock),
            default);

        var error = await Assert.ThrowsAsync<ConflictException>(() => services.Product.CreateAsync(
            new NewProduct(categoryId, "Other dragon", "dragon", "Short", "Long", FulfilmentType.InStock),
            default));

        Assert.Equal("product.slug_taken", error.Code);
    }

    [Fact]
    public async Task ProductInACategoryThatDoesNotExist_IsRejected_WithTheCategoryCode_AndNothingIsStored()
    {
        var database = await postgres.CreateDatabaseAsync();
        await using var factory = new ApiFactory(database.ConnectionString);
        await using var scope = factory.Services.CreateAsyncScope();
        var services = scope.ServiceProvider.GetRequiredService<IServiceManager>();
        // A category that exists, so the check has a row to tell apart from the missing one.
        await services.Category.CreateAsync(new NewCategory("Figures", "figures"), default);

        var error = await Assert.ThrowsAsync<NotFoundException>(() => services.Product.CreateAsync(
            new NewProduct(Guid.NewGuid(), "Dragon", "dragon", "Short", "Long", FulfilmentType.InStock),
            default));

        Assert.Equal("product.category_not_found", error.Code);
        await using var read = database.CreateContext();
        Assert.False(await read.Products.AnyAsync());
    }

    [Fact]
    public async Task VariantWithATakenSku_IsRejected_WithTheVariantCode_NotTheCategoryOne()
    {
        var database = await postgres.CreateDatabaseAsync();
        await using var factory = new ApiFactory(database.ConnectionString);
        await using var scope = factory.Services.CreateAsyncScope();
        var services = scope.ServiceProvider.GetRequiredService<IServiceManager>();
        var categoryId = (await services.Category.CreateAsync(new NewCategory("Figures", "figures"), default)).Id;
        var first = (await services.Product.CreateAsync(
            new NewProduct(categoryId, "Dragon", "dragon", "Short", "Long", FulfilmentType.InStock),
            default)).Id;
        var second = (await services.Product.CreateAsync(
            new NewProduct(categoryId, "Phoenix", "phoenix", "Short", "Long", FulfilmentType.InStock),
            default)).Id;
        await services.ProductVariants.AddVariantAsync(first, new NewVariant("DRG-001", "Blue", 1500, 100, StockQuantity: 5), default);

        var error = await Assert.ThrowsAsync<ConflictException>(() => services.ProductVariants.AddVariantAsync(
            second,
            new NewVariant("DRG-001", "Red", 1500, 100, StockQuantity: 5),
            default));

        Assert.Equal("variant.sku_taken", error.Code);
    }
}
