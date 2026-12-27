using Kerbscope.Core.Interfaces;
using Npgsql;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>Keeps each day's total in PostgreSQL, so it survives a restart and several servers share it.</summary>
public sealed class PostgresAiSpendStore(string connectionString) : IAiSpendStore, IAsyncDisposable, IDisposable
{
    // PostgreSQL can fail when two servers create the same table at once, so they take turns (280 is the issue).
    private const string SchemaSql = """
        SELECT pg_advisory_xact_lock(280);
        CREATE TABLE IF NOT EXISTS ai_spend_days (
            day DATE PRIMARY KEY,
            spent_pounds NUMERIC(14, 8) NOT NULL,
            held_pounds NUMERIC(14, 8) NOT NULL
        );
        """;

    // One statement: PostgreSQL locks the day's row, and checks the limit again on its newest total.
    // The timeout frees the row if this server disappears before it commits.
    private const string HoldSql = """
        SET LOCAL idle_in_transaction_session_timeout = '5s';
        INSERT INTO ai_spend_days AS today (day, spent_pounds, held_pounds)
        SELECT @day, 0, @pounds WHERE @pounds <= @limit
        ON CONFLICT (day) DO UPDATE SET held_pounds = today.held_pounds + EXCLUDED.held_pounds
            WHERE today.spent_pounds + today.held_pounds + EXCLUDED.held_pounds <= @limit;
        """;

    private const string SettleSql = """
        INSERT INTO ai_spend_days AS today (day, spent_pounds, held_pounds) VALUES (@day, @cost, -@held)
        ON CONFLICT (day) DO UPDATE SET
            spent_pounds = today.spent_pounds + EXCLUDED.spent_pounds,
            held_pounds = today.held_pounds + EXCLUDED.held_pounds
        RETURNING spent_pounds, held_pounds;
        """;

    private const string ReadSql = "SELECT spent_pounds, held_pounds FROM ai_spend_days WHERE day = @day;";

    // Each question needs a connection for a moment only, and a hosted database allows few. The rest wait their turn.
    private readonly NpgsqlDataSource _dataSource = NpgsqlDataSource.Create(
        new NpgsqlConnectionStringBuilder(connectionString) { MaxPoolSize = 10 });
    private volatile bool _schemaReady;

    public async Task<bool> TryHoldAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default)
    {
        await using var connection = await OpenAsync(ct);
        // When the database freezes and we give up, it can still run what it was sent. Without our commit it is undone.
        await using var transaction = await connection.BeginTransactionAsync(ct);
        await using var command = new NpgsqlCommand(HoldSql, connection, transaction);
        command.Parameters.AddWithValue("day", day);
        command.Parameters.AddWithValue("pounds", decimal.Round(pounds, 8));
        command.Parameters.AddWithValue("limit", limitPounds);
        var isHeld = await command.ExecuteNonQueryAsync(ct) == 1;
        // No token: a cancel then always means that nothing was set aside.
        await transaction.CommitAsync(CancellationToken.None);
        return isHeld;
    }

    public async Task<AiSpend> SettleAsync(DateOnly day, decimal heldPounds, decimal costPounds, CancellationToken ct = default)
    {
        await using var connection = await OpenAsync(ct);
        await using var command = new NpgsqlCommand(SettleSql, connection);
        command.Parameters.AddWithValue("day", day);
        command.Parameters.AddWithValue("held", decimal.Round(heldPounds, 8));
        command.Parameters.AddWithValue("cost", decimal.Round(costPounds, 8));
        return await ReadRowAsync(command, ct);
    }

    public async Task<AiSpend> ReadAsync(DateOnly day, CancellationToken ct = default)
    {
        await using var connection = await OpenAsync(ct);
        await using var command = new NpgsqlCommand(ReadSql, connection);
        command.Parameters.AddWithValue("day", day);
        return await ReadRowAsync(command, ct);
    }

    private static async Task<AiSpend> ReadRowAsync(NpgsqlCommand command, CancellationToken ct)
    {
        await using var row = await command.ExecuteReaderAsync(ct);
        return await row.ReadAsync(ct) ? new AiSpend(row.GetDecimal(0), row.GetDecimal(1)) : new AiSpend(0m, 0m);
    }

    private async Task<NpgsqlConnection> OpenAsync(CancellationToken ct)
    {
        if (!_schemaReady)
        {
            await using var schema = _dataSource.CreateCommand(SchemaSql);
            await schema.ExecuteNonQueryAsync(ct);
            _schemaReady = true;
        }

        return await _dataSource.OpenConnectionAsync(ct);
    }

    public ValueTask DisposeAsync() => _dataSource.DisposeAsync();

    public void Dispose() => _dataSource.Dispose();
}
