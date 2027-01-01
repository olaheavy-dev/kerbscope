using System.Collections.Concurrent;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Npgsql;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>The one place that sets up the database context. Every store goes through it (docs/DATABASE.md).</summary>
public static class KerbscopeDb
{
    // One pool for each connection string. EF Core would otherwise make a pool of its own for the vector types, and Close
    // could not reach it.
    private static readonly ConcurrentDictionary<string, Lazy<NpgsqlDataSource>> Sources = new(StringComparer.Ordinal);

    /// <summary>A pooled context for each unit of work, never shared between threads.</summary>
    public static PooledDbContextFactory<KerbscopeDbContext> Factory(string connectionString, params IInterceptor[] interceptors) =>
        new(Options(connectionString, options => options.AddInterceptors(interceptors)));

    /// <summary>Closes the connections kept open for this connection string, as a store does when it ends.</summary>
    public static void Close(string connectionString)
    {
        if (Sources.TryGetValue(connectionString, out var source))
        {
            source.Value.Clear();
        }
    }

    public static DbContextOptions<KerbscopeDbContext> Options(
        string connectionString, Action<DbContextOptionsBuilder>? also = null)
    {
        var builder = new DbContextOptionsBuilder<KerbscopeDbContext>()
            // No EnableRetryOnFailure: a statement that counts money or ratings must never run twice.
            .UseNpgsql(Source(connectionString), options => options.UseVector());
        also?.Invoke(builder);
        return builder.Options;
    }

    private static NpgsqlDataSource Source(string connectionString) =>
        Sources.GetOrAdd(connectionString, text => new(() =>
        {
            var builder = new NpgsqlDataSourceBuilder(text);
            builder.UseVector();
            return builder.Build();
        })).Value;
}

/// <summary>For "dotnet ef" only, which makes migrations and needs no database.</summary>
public sealed class KerbscopeDbContextForTools : IDesignTimeDbContextFactory<KerbscopeDbContext>
{
    public KerbscopeDbContext CreateDbContext(string[] args) => new(KerbscopeDb.Options("Host=localhost"));
}
