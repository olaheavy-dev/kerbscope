using Kerbscope.Core.Interfaces;
using Npgsql;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>Keeps the ratings in PostgreSQL, so several servers share the day's limit.</summary>
public sealed class PostgresAnswerRatingStore(string connectionString) : IAnswerRatingStore, IAsyncDisposable, IDisposable
{
    // PostgreSQL can fail when two servers create the same table at once, so they take turns (281 is the issue).
    private const string SchemaSql = """
        SELECT pg_advisory_xact_lock(281);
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
        """;

    // Locks the day's row before anything looks for the id, so requests for one day take turns. Two at once
    // then cannot both be the last, and one rating never counts twice.
    // The timeout frees the row if this server disappears before it commits.
    private const string LockDaySql = """
        SET LOCAL idle_in_transaction_session_timeout = '5s';
        INSERT INTO answer_rating_days AS today (day, new_ratings) VALUES (@day, 0)
        ON CONFLICT (day) DO UPDATE SET new_ratings = today.new_ratings;
        """;

    private const string ReplaceSql = """
        UPDATE answer_ratings SET topic = @topic, fact_ids = @facts, is_helpful = @helpful, reasons = @reasons
        WHERE id = @id;
        """;

    private const string CountSql = """
        UPDATE answer_rating_days SET new_ratings = new_ratings + 1 WHERE day = @day AND new_ratings < @most;
        """;

    // The conflict is for one id sent on both sides of midnight, when the two requests lock different days.
    private const string InsertSql = """
        INSERT INTO answer_ratings (id, topic, fact_ids, is_helpful, reasons, rated_on)
        VALUES (@id, @topic, @facts, @helpful, @reasons, @day)
        ON CONFLICT (id) DO UPDATE SET topic = EXCLUDED.topic, fact_ids = EXCLUDED.fact_ids,
            is_helpful = EXCLUDED.is_helpful, reasons = EXCLUDED.reasons;
        """;

    private const string ReadSql = "SELECT id, topic, fact_ids, is_helpful, reasons, rated_on FROM answer_ratings;";

    private const string DeleteSql = """
        DELETE FROM answer_ratings WHERE rated_on <= @day;
        DELETE FROM answer_rating_days WHERE day <= @day;
        """;

    // Each save needs a connection for a moment only, and a hosted database allows few. The rest wait their turn.
    private readonly NpgsqlDataSource _dataSource = NpgsqlDataSource.Create(
        new NpgsqlConnectionStringBuilder(connectionString) { MaxPoolSize = 5 });
    private volatile bool _schemaReady;

    public async Task<bool> TrySaveAsync(AnswerRating rating, int mostNewInADay, CancellationToken ct = default)
    {
        await using var connection = await OpenAsync(ct);
        // Anything that returns before the commit is undone.
        await using var transaction = await connection.BeginTransactionAsync(ct);

        async Task<int> RunAsync(string sql, NpgsqlTransaction open)
        {
            await using var command = new NpgsqlCommand(sql, open.Connection, open);
            command.Parameters.AddWithValue("day", rating.RatedOn);
            command.Parameters.AddWithValue("most", mostNewInADay);
            command.Parameters.AddWithValue("id", rating.Id);
            command.Parameters.AddWithValue("topic", rating.Topic);
            command.Parameters.AddWithValue("facts", rating.FactIds.ToArray());
            command.Parameters.AddWithValue("helpful", rating.IsHelpful);
            command.Parameters.AddWithValue("reasons", rating.Reasons.Select(reason => reason.ToString()).ToArray());
            return await command.ExecuteNonQueryAsync(ct);
        }

        await RunAsync(LockDaySql, transaction);
        if (await RunAsync(ReplaceSql, transaction) == 0)
        {
            if (await RunAsync(CountSql, transaction) == 0)
            {
                return false;
            }

            await RunAsync(InsertSql, transaction);
        }

        await transaction.CommitAsync(ct);
        return true;
    }

    public async Task<IReadOnlyList<AnswerRating>> ReadAllAsync(CancellationToken ct = default)
    {
        await using var connection = await OpenAsync(ct);
        await using var command = new NpgsqlCommand(ReadSql, connection);
        await using var row = await command.ExecuteReaderAsync(ct);
        var ratings = new List<AnswerRating>();
        while (await row.ReadAsync(ct))
        {
            ratings.Add(new AnswerRating(
                row.GetGuid(0),
                row.GetString(1),
                row.GetFieldValue<string[]>(2),
                row.GetBoolean(3),
                [.. row.GetFieldValue<string[]>(4).Select(Enum.Parse<RatingReason>)],
                row.GetFieldValue<DateOnly>(5)));
        }

        return ratings;
    }

    public async Task DeleteUpToAsync(DateOnly day, CancellationToken ct = default)
    {
        await using var connection = await OpenAsync(ct);
        await using var command = new NpgsqlCommand(DeleteSql, connection);
        command.Parameters.AddWithValue("day", day);
        await command.ExecuteNonQueryAsync(ct);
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
