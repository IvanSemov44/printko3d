using Microsoft.EntityFrameworkCore;
using Npgsql;
using Storefront.Infrastructure.Persistence;
using Testcontainers.PostgreSql;

namespace Storefront.IntegrationTests.Persistence;

public sealed class PostgresFixture : IAsyncLifetime
{
    // Holds every migration. Each test that wants a migrated database gets a copy of it, which is much faster than
    // running all the migrations again.
    private const string TemplateName = "template_storefront";

    private readonly PostgreSqlContainer _postgres = new PostgreSqlBuilder("postgres:17.6-alpine").Build();

    public async Task InitializeAsync()
    {
        await _postgres.StartAsync();
        await ExecuteAsync($"CREATE DATABASE {TemplateName}");
        var template = new TestDatabase(ConnectionStringOf(TemplateName));
        await using (var context = template.CreateContext())
        {
            await context.Database.MigrateAsync();
        }

        // CREATE DATABASE ... TEMPLATE fails while anyone is connected to the template, so close the pooled
        // connections of the migration and refuse new ones.
        NpgsqlConnection.ClearAllPools();
        await ExecuteAsync($"ALTER DATABASE {TemplateName} WITH ALLOW_CONNECTIONS false");
    }

    public async Task DisposeAsync() => await _postgres.DisposeAsync();

    /// <summary>A new database for one test: a copy of the migrated template, or an empty one.</summary>
    public async Task<TestDatabase> CreateDatabaseAsync(bool migrate = true)
    {
        // Tests of one collection run one after another. Each finished test leaves idle pooled connections to its own
        // database, and the container allows only 100 connections, so release them before opening a new database.
        NpgsqlConnection.ClearAllPools();
        var name = $"test_{Guid.NewGuid():N}";
        await ExecuteAsync(migrate ? $"CREATE DATABASE {name} TEMPLATE {TemplateName}" : $"CREATE DATABASE {name}");
        return new TestDatabase(ConnectionStringOf(name));
    }

    private string ConnectionStringOf(string database) =>
        new NpgsqlConnectionStringBuilder(_postgres.GetConnectionString()) { Database = database }.ConnectionString;

    private async Task ExecuteAsync(string sql)
    {
        await using var connection = new NpgsqlConnection(_postgres.GetConnectionString());
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync();
    }
}

public sealed class TestDatabase(string connectionString)
{
    public string ConnectionString => connectionString;

    public StorefrontDbContext CreateContext(TimeProvider? timeProvider = null)
    {
        var options = new DbContextOptionsBuilder<StorefrontDbContext>()
            .UseNpgsql(connectionString)
            .Options;
        return new StorefrontDbContext(options, timeProvider ?? TimeProvider.System);
    }
}

[CollectionDefinition(Name)]
public sealed class PostgresCollection : ICollectionFixture<PostgresFixture>
{
    public const string Name = "postgres";
}
