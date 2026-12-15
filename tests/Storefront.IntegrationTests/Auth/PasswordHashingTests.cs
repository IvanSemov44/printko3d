using System.Buffers.Binary;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Storefront.Infrastructure.Identity;

namespace Storefront.IntegrationTests.Auth;

/// <summary>The tests hash with fewer iterations to be fast; the app must keep the default of Identity.</summary>
public sealed class PasswordHashingTests
{
    // The hosts start without a database: hashing needs none.
    private const string NoDatabase = "Host=127.0.0.1;Port=1;Username=x;Password=x;Database=x;Timeout=1";

    // A made-up password for tests only.
    private const string Password = "correct horse battery staple";

    [Fact]
    public async Task App_HashesWithTheDefaultIterationCountOfIdentity()
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.UseSetting("Database:ConnectionString", NoDatabase).UseSetting("EmailOutbox:InitialDelaySeconds", "3600"));

        var expected = new PasswordHasherOptions().IterationCount;
        Assert.Equal(expected, IterationsOfHash<AdminUser>(factory.Services));
        Assert.Equal(expected, IterationsOfHash<CustomerUser>(factory.Services));
    }

    [Fact]
    public async Task TestHost_HashesWithOneIteration()
    {
        await using var factory = new ApiFactory(NoDatabase);

        Assert.Equal(1, IterationsOfHash<AdminUser>(factory.Services));
        Assert.Equal(1, IterationsOfHash<CustomerUser>(factory.Services));
    }

    /// <summary>Hashes with the hasher of the host and reads the iteration count that Identity writes into the hash.</summary>
    private static int IterationsOfHash<TUser>(IServiceProvider services)
        where TUser : class, new()
    {
        using var scope = services.CreateScope();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<TUser>>();
        var hash = Convert.FromBase64String(hasher.HashPassword(new TUser(), Password));

        // Identity v3 format: 1 byte format marker, 4 bytes PRF, 4 bytes iteration count (big-endian), then salt and subkey.
        Assert.Equal(0x01, hash[0]);
        return (int)BinaryPrimitives.ReadUInt32BigEndian(hash.AsSpan(5, 4));
    }
}
