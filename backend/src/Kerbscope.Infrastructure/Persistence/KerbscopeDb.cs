using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;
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
            .UseNpgsql(connectionString, npgsql => npgsql.ExecutionStrategy(dependencies => new OneTry(dependencies)));
        also?.Invoke(builder);
        return builder.Options;
    }

    /// <summary>
    /// One try, and the database's own error. A statement that counts money or ratings must never run twice, and
    /// EF's own strategy would put a passing error inside an InvalidOperationException.
    /// </summary>
    private sealed class OneTry(ExecutionStrategyDependencies dependencies) : IExecutionStrategy
    {
        public bool RetriesOnFailure => false;

        public TResult Execute<TState, TResult>(
            TState state,
            Func<DbContext, TState, TResult> operation,
            Func<DbContext, TState, ExecutionResult<TResult>>? verifySucceeded) =>
            operation(dependencies.CurrentContext.Context, state);

        public Task<TResult> ExecuteAsync<TState, TResult>(
            TState state,
            Func<DbContext, TState, CancellationToken, Task<TResult>> operation,
            Func<DbContext, TState, CancellationToken, Task<ExecutionResult<TResult>>>? verifySucceeded,
            CancellationToken cancellationToken = default) =>
            operation(dependencies.CurrentContext.Context, state, cancellationToken);
    }
}

/// <summary>For "dotnet ef" only, which makes migrations and needs no database.</summary>
public sealed class KerbscopeDbContextForTools : IDesignTimeDbContextFactory<KerbscopeDbContext>
{
    public KerbscopeDbContext CreateDbContext(string[] args) => new(KerbscopeDb.Options("Host=localhost"));
}
