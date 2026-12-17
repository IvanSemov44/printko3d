using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Storefront.Application.Assistant;
using Storefront.Application.Contracts;
using Storefront.Application.Health;
using Storefront.Application.Migrations;
using Storefront.Application.Payments;
using Storefront.Application.Seeding;
using Storefront.Application.Shipping;
using Storefront.Infrastructure.Assistant;
using Storefront.Infrastructure.Email;
using Storefront.Infrastructure.Health;
using Storefront.Infrastructure.Payments;
using Storefront.Infrastructure.Persistence;
using Storefront.Infrastructure.Repositories;
using Storefront.Infrastructure.Shipping;
using Storefront.Infrastructure.Storage;

namespace Storefront.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<DatabaseOptions>()
            .Bind(configuration.GetSection(DatabaseOptions.SectionName))
            .PostConfigure(options =>
            {
                if (string.IsNullOrWhiteSpace(options.ConnectionString) && !string.IsNullOrWhiteSpace(options.Url))
                {
                    options.ConnectionString = PostgresConnectionString.FromUrl(options.Url);
                }
            })
            .ValidateDataAnnotations()
            .ValidateOnStart();
        // Not validated at startup: the API runs without image storage, and only the image calls fail until it is set.
        services.AddOptions<ImageStorageOptions>().Bind(configuration.GetSection(ImageStorageOptions.SectionName));
        services.AddSingleton<IImageStorage, S3ImageStorage>();
        // Not validated at startup either: without a host the messages are skipped (decision 0031).
        services.AddOptions<EmailOptions>().Bind(configuration.GetSection(EmailOptions.SectionName));
        services.AddSingleton<IEmailSender, SmtpEmailSender>();
        services.AddSingleton(TimeProvider.System);
        services.AddDbContext<StorefrontDbContext>((serviceProvider, options) => options.UseNpgsql(
            serviceProvider.GetRequiredService<IOptions<DatabaseOptions>>().Value.ConnectionString));
        services.AddScoped<IRepositoryManager, RepositoryManager>();
        services.AddScoped<IShippingProvider, TestShippingProvider>();
        // Not validated at startup: the secret is optional (a random key is made when it is empty).
        services.AddOptions<TestPaymentOptions>().Bind(configuration.GetSection(TestPaymentOptions.SectionName));
        services.AddSingleton<TestPaymentProvider>();
        services.AddSingleton<IPaymentProvider>(sp => sp.GetRequiredService<TestPaymentProvider>());
        services.AddSingleton<IPaymentSimulator>(sp => sp.GetRequiredService<TestPaymentProvider>());
        // The only model until a provider with a key comes (decision 0042); it needs no network.
        services.AddSingleton<IChatModel, TestChatModel>();
        services.AddScoped<IDatabaseProbe, NpgsqlDatabaseProbe>();
        services.AddScoped<ISchemaProbe, MigrationSchemaProbe>();
        services.AddScoped<IDatabaseMigrator, EfDatabaseMigrator>();
        return services;
    }
}
