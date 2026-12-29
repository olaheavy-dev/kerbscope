using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Npgsql;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>The one place that sets up the database context. Every store goes through it (docs/DATABASE.md).</summary>
public static class KerbscopeDb
{
    /// <summary>A pooled context for each unit of work, never shared between threads.</summary>
    public static PooledDbContextFactory<KerbscopeDbContext> Factory(string connectionString, params IInterceptor[] interceptors) =>
        new(Options(connectionString, options => options.AddInterceptors(interceptors)));

    /// <summary>Closes the connections kept open for this connection string, as a store does when it ends.</summary>
    public static void Close(string connectionString)
    {
        using var connection = new NpgsqlConnection(connectionString);
        NpgsqlConnection.ClearPool(connection);
    }

    public static DbContextOptions<KerbscopeDbContext> Options(
        string connectionString, Action<DbContextOptionsBuilder>? also = null)
    {
        var builder = new DbContextOptionsBuilder<KerbscopeDbContext>()
            // No EnableRetryOnFailure: a statement that counts money or ratings must never run twice.
            .UseNpgsql(connectionString);
        also?.Invoke(builder);
        return builder.Options;
    }
}

/// <summary>For "dotnet ef" only, which makes migrations and needs no database.</summary>
public sealed class KerbscopeDbContextForTools : IDesignTimeDbContextFactory<KerbscopeDbContext>
{
    public KerbscopeDbContext CreateDbContext(string[] args) => new(KerbscopeDb.Options("Host=localhost"));
}
