using Kerbscope.Core.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Npgsql;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>Keeps each day's total in PostgreSQL, so it survives a restart and several servers share it.</summary>
public sealed class PostgresAiSpendStore(string connectionString, params IInterceptor[] interceptors) : IAiSpendStore, IAsyncDisposable, IDisposable
{
    // Each question needs a connection for a moment only, and a hosted database allows few. The rest wait their turn.
    private readonly string _connectionString = new NpgsqlConnectionStringBuilder(connectionString) { MaxPoolSize = 10 }.ConnectionString;
    private PooledDbContextFactory<KerbscopeDbContext>? _factory;

    private PooledDbContextFactory<KerbscopeDbContext> Database =>
        LazyInitializer.EnsureInitialized(ref _factory, () => KerbscopeDb.Factory(_connectionString, interceptors));

    public async Task<bool> TryHoldAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default)
    {
        await using var db = await Database.CreateDbContextAsync(ct);
        // When the database freezes and we give up, it can still run what it was sent. Without our commit it is undone.
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var held = decimal.Round(pounds, 8);
        // One statement: PostgreSQL locks the day's row, and checks the limit again on its newest total.
        // The timeout frees the row if this server disappears before it commits.
        var rows = await db.Database.ExecuteSqlAsync(
            $"""
            SET LOCAL idle_in_transaction_session_timeout = '5s';
            INSERT INTO ai_spend_days AS today (day, spent_pounds, held_pounds)
            SELECT {day}, 0, {held} WHERE {held} <= {limitPounds}
            ON CONFLICT (day) DO UPDATE SET held_pounds = today.held_pounds + EXCLUDED.held_pounds
                WHERE today.spent_pounds + today.held_pounds + EXCLUDED.held_pounds <= {limitPounds};
            """,
            ct);
        // No token: a cancel then always means that nothing was set aside.
        await transaction.CommitAsync(CancellationToken.None);
        return rows == 1;
    }

    public async Task<AiSpend> SettleAsync(DateOnly day, decimal heldPounds, decimal costPounds, CancellationToken ct = default)
    {
        await using var db = await Database.CreateDbContextAsync(ct);
        var held = decimal.Round(heldPounds, 8);
        var cost = decimal.Round(costPounds, 8);
        // Not composed with LINQ, so EF sends it as it is: an INSERT cannot be a part of another query.
        var totals = await db.Database.SqlQuery<Totals>(
                $"""
                INSERT INTO ai_spend_days AS today (day, spent_pounds, held_pounds) VALUES ({day}, {cost}, -{held})
                ON CONFLICT (day) DO UPDATE SET
                    spent_pounds = today.spent_pounds + EXCLUDED.spent_pounds,
                    held_pounds = today.held_pounds + EXCLUDED.held_pounds
                RETURNING spent_pounds AS "Spent", held_pounds AS "Held"
                """)
            .ToListAsync(ct);
        return new AiSpend(totals[0].Spent, totals[0].Held);
    }

    public async Task<AiSpend> ReadAsync(DateOnly day, CancellationToken ct = default)
    {
        await using var db = await Database.CreateDbContextAsync(ct);
        return await db.AiSpendDays
            .AsNoTracking()
            .Where(row => row.Day == day)
            .Select(row => new AiSpend(row.SpentPounds, row.HeldPounds))
            .FirstOrDefaultAsync(ct) ?? new AiSpend(0m, 0m);
    }

    public ValueTask DisposeAsync()
    {
        Dispose();
        return ValueTask.CompletedTask;
    }

    public void Dispose() => KerbscopeDb.Close(_connectionString);

    private sealed record Totals(decimal Spent, decimal Held);
}
