using Kerbscope.Core.Interfaces;
using Npgsql;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>Keeps each day's total in PostgreSQL, so it survives a restart and several servers share it.</summary>
public sealed class PostgresAiSpendStore(string connectionString) : IAiSpendStore, IAsyncDisposable, IDisposable
{
    private const string SchemaSql =
        "CREATE TABLE IF NOT EXISTS ai_spend_days (day DATE PRIMARY KEY, pounds NUMERIC(14, 8) NOT NULL);";

    // One statement: PostgreSQL locks the day's row, and checks the limit again on its newest total.
    private const string TryAddSql = """
        INSERT INTO ai_spend_days (day, pounds)
        SELECT @day, @pounds WHERE @pounds <= @limit
        ON CONFLICT (day) DO UPDATE SET pounds = ai_spend_days.pounds + EXCLUDED.pounds
            WHERE ai_spend_days.pounds + EXCLUDED.pounds <= @limit
        RETURNING pounds;
        """;

    private const string CorrectSql = """
        INSERT INTO ai_spend_days (day, pounds) VALUES (@day, @pounds)
        ON CONFLICT (day) DO UPDATE SET pounds = ai_spend_days.pounds + EXCLUDED.pounds
        RETURNING pounds;
        """;

    // Each question needs a connection for a moment only, and a hosted database allows few. The rest wait their turn.
    private readonly NpgsqlDataSource _dataSource = NpgsqlDataSource.Create(
        new NpgsqlConnectionStringBuilder(connectionString) { MaxPoolSize = 10 });
    private volatile bool _schemaReady;

    public async Task<decimal?> TryAddAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default)
    {
        await using var command = await CommandAsync(TryAddSql, day, pounds, ct);
        command.Parameters.AddWithValue("limit", limitPounds);
        return await command.ExecuteScalarAsync(ct) as decimal?;
    }

    public async Task<decimal> CorrectAsync(DateOnly day, decimal pounds, CancellationToken ct = default)
    {
        await using var command = await CommandAsync(CorrectSql, day, pounds, ct);
        return (decimal)(await command.ExecuteScalarAsync(ct))!;
    }

    private async Task<NpgsqlCommand> CommandAsync(string sql, DateOnly day, decimal pounds, CancellationToken ct)
    {
        if (!_schemaReady)
        {
            await using var schema = _dataSource.CreateCommand(SchemaSql);
            await schema.ExecuteNonQueryAsync(ct);
            _schemaReady = true;
        }

        var command = _dataSource.CreateCommand(sql);
        command.Parameters.AddWithValue("day", day);
        command.Parameters.AddWithValue("pounds", pounds);
        return command;
    }

    public ValueTask DisposeAsync() => _dataSource.DisposeAsync();

    public void Dispose() => _dataSource.Dispose();
}
