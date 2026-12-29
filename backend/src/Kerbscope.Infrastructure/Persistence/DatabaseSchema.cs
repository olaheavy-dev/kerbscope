using Npgsql;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>
/// Every table of the PostgreSQL stores, in one place (#256). "Kerbscope.Api migrate" makes them once before a
/// release, as the database's owner, so the app's own role only needs to read and change rows (docs/DATABASE.md).
/// A change to a table goes here in a form that is safe to run again, such as ADD COLUMN IF NOT EXISTS, and
/// into <see cref="Tables"/>, which the app checks at its start.
/// </summary>
public static class DatabaseSchema
{
    // PostgreSQL can fail when two connections create the same table at once, so they take turns (256 is the issue).
    private const string Sql = """
        SELECT pg_advisory_xact_lock(256);

        CREATE TABLE IF NOT EXISTS ai_spend_days (
            day DATE PRIMARY KEY,
            spent_pounds NUMERIC(14, 8) NOT NULL,
            held_pounds NUMERIC(14, 8) NOT NULL
        );

        CREATE TABLE IF NOT EXISTS answer_ratings (
            id UUID PRIMARY KEY,
            topic TEXT NOT NULL,
            fact_ids TEXT[] NOT NULL,
            is_helpful BOOLEAN NOT NULL,
            reasons TEXT[] NOT NULL,
            rated_on DATE NOT NULL
        );
        CREATE TABLE IF NOT EXISTS answer_rating_days (
            day DATE PRIMARY KEY,
            new_ratings INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS vehicle_case_files (
            case_id UUID NOT NULL,
            owner_id TEXT NOT NULL,
            registration_number TEXT NOT NULL,
            vehicle_source TEXT NULL,
            mot_source TEXT NULL,
            latest_vehicle_json TEXT NULL,
            latest_verification_json TEXT NULL,
            created_at TIMESTAMPTZ NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL,
            PRIMARY KEY (owner_id, registration_number)
        );
        CREATE TABLE IF NOT EXISTS vehicle_case_runs (
            run_id UUID PRIMARY KEY,
            owner_id TEXT NOT NULL,
            registration_number TEXT NOT NULL,
            agent_id TEXT NOT NULL,
            agent_name TEXT NOT NULL,
            intent TEXT NOT NULL,
            reason_code TEXT NOT NULL,
            status TEXT NOT NULL,
            user_message TEXT NOT NULL,
            summary TEXT NOT NULL,
            requires_human_approval BOOLEAN NOT NULL,
            draft_letter TEXT NULL,
            created_at TIMESTAMPTZ NOT NULL,
            FOREIGN KEY (owner_id, registration_number)
                REFERENCES vehicle_case_files (owner_id, registration_number)
                ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS ix_vehicle_case_runs_owner_reg_created
            ON vehicle_case_runs (owner_id, registration_number, created_at ASC);
        """;

    // What each store reads and writes, and the rights it needs for that. docs/DATABASE.md grants the same.
    private static readonly (string Name, string[] Columns, string[] Rights)[] Tables =
    [
        ("ai_spend_days", ["day", "spent_pounds", "held_pounds"], ["SELECT", "INSERT", "UPDATE"]),
        ("answer_ratings", ["id", "topic", "fact_ids", "is_helpful", "reasons", "rated_on"], ["SELECT", "INSERT", "UPDATE", "DELETE"]),
        ("answer_rating_days", ["day", "new_ratings"], ["SELECT", "INSERT", "UPDATE", "DELETE"]),
        ("vehicle_case_files",
            ["case_id", "owner_id", "registration_number", "vehicle_source", "mot_source",
                "latest_vehicle_json", "latest_verification_json", "created_at", "updated_at"],
            ["SELECT", "INSERT", "UPDATE"]),
        ("vehicle_case_runs",
            ["run_id", "owner_id", "registration_number", "agent_id", "agent_name", "intent", "reason_code",
                "status", "user_message", "summary", "requires_human_approval", "draft_letter", "created_at"],
            ["SELECT", "INSERT"])
    ];

    // A table that is not there has no oid, so has_table_privilege gives NULL and its rights are not listed.
    private const string CheckSql = """
        SELECT to_regclass(@table) IS NULL,
            ARRAY(SELECT wanted FROM unnest(@columns) AS wanted WHERE NOT EXISTS (
                SELECT FROM pg_attribute WHERE attrelid = to_regclass(@table) AND attname = wanted AND NOT attisdropped)),
            ARRAY(SELECT wanted FROM unnest(@rights) AS wanted WHERE NOT has_table_privilege(to_regclass(@table), wanted));
        """;

    /// <summary>Makes what is missing, and keeps every row. Safe to run again, and by two at once.</summary>
    public static async Task MigrateAsync(string connectionString, CancellationToken ct = default)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync(ct);
        await using var transaction = await connection.BeginTransactionAsync(ct);
        await using var command = new NpgsqlCommand(Sql, connection, transaction);
        await command.ExecuteNonQueryAsync(ct);
        await transaction.CommitAsync(ct);
    }

    /// <summary>What stops the stores from working with this connection. Empty when they are ready.</summary>
    public static async Task<IReadOnlyList<string>> FindProblemsAsync(string connectionString, CancellationToken ct = default)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync(ct);
        var problems = new List<string>();
        foreach (var (table, columns, rights) in Tables)
        {
            await using var command = new NpgsqlCommand(CheckSql, connection);
            command.Parameters.AddWithValue("table", table);
            command.Parameters.AddWithValue("columns", columns);
            command.Parameters.AddWithValue("rights", rights);
            await using var row = await command.ExecuteReaderAsync(ct);
            await row.ReadAsync(ct);
            if (row.GetBoolean(0))
            {
                problems.Add($"the table {table} is missing");
                continue;
            }

            problems.AddRange(row.GetFieldValue<string[]>(1).Select(column => $"the column {table}.{column} is missing"));
            problems.AddRange(row.GetFieldValue<string[]>(2).Select(right => $"this database role may not {right} {table}"));
        }

        return problems;
    }
}
