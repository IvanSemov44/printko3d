using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Storefront.IntegrationTests;

public sealed class ApiFactory(string connectionString) : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("Database:ConnectionString", connectionString);

        // The sender of queued emails must not run by itself in the middle of a test: the tests call the service when they want it.
        builder.UseSetting("EmailOutbox:InitialDelaySeconds", "3600");

        // A hash with the default iteration count of Identity takes about 50 ms, and the tests hash more than 600 times.
        // They check whether a sign-in succeeds, not how strong the hash is, so one iteration is enough. Hashing still goes
        // through Identity (rule 8), and the app keeps the default (PasswordHashingTests).
        builder.ConfigureServices(services =>
            services.Configure<PasswordHasherOptions>(options => options.IterationCount = 1));
    }
}
