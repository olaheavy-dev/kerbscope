using Kerbscope.Core.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Npgsql;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>Keeps the ratings in PostgreSQL, so several servers share the day's limit.</summary>
public sealed class PostgresAnswerRatingStore(string connectionString, params IInterceptor[] interceptors) : IAnswerRatingStore, IAsyncDisposable, IDisposable
{
    // Far above what can be kept: 2,000 new ratings a day for 90 days.
    private const int MostRead = 200_000;

    // Each save needs a connection for a moment only, and a hosted database allows few. The rest wait their turn.
    private readonly string _connectionString = new NpgsqlConnectionStringBuilder(connectionString) { MaxPoolSize = 5 }.ConnectionString;
    private PooledDbContextFactory<KerbscopeDbContext>? _factory;

    private PooledDbContextFactory<KerbscopeDbContext> Database =>
        LazyInitializer.EnsureInitialized(ref _factory, () => KerbscopeDb.Factory(_connectionString, interceptors));

    public async Task<bool> TrySaveAsync(AnswerRating rating, int mostNewInADay, CancellationToken ct = default)
    {
        await using var db = await Database.CreateDbContextAsync(ct);
        // Anything that returns before the commit is undone.
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var day = rating.RatedOn;
        var facts = rating.FactIds.ToArray();
        var reasons = rating.Reasons.Select(reason => reason.ToString()).ToArray();

        // Locks the day's row before anything looks for the id, so requests for one day take turns. Two at once
        // then cannot both be the last, and one rating never counts twice.
        // The timeout frees the row if this server disappears before it commits.
        await db.Database.ExecuteSqlAsync(
            $"""
            SET LOCAL idle_in_transaction_session_timeout = '5s';
            INSERT INTO answer_rating_days AS today (day, new_ratings) VALUES ({day}, 0)
            ON CONFLICT (day) DO UPDATE SET new_ratings = today.new_ratings;
            """,
            ct);

        var replaced = await db.AnswerRatings
            .Where(row => row.Id == rating.Id)
            .ExecuteUpdateAsync(
                set => set
                    .SetProperty(row => row.Topic, rating.Topic)
                    .SetProperty(row => row.FactIds, facts)
                    .SetProperty(row => row.IsHelpful, rating.IsHelpful)
                    .SetProperty(row => row.Reasons, reasons),
                ct);
        if (replaced == 0)
        {
            var counted = await db.AnswerRatingDays
                .Where(row => row.Day == day && row.NewRatings < mostNewInADay)
                .ExecuteUpdateAsync(set => set.SetProperty(row => row.NewRatings, row => row.NewRatings + 1), ct);
            if (counted == 0)
            {
                return false;
            }

            // The conflict is for one id sent on both sides of midnight, when the two requests lock different days.
            await db.Database.ExecuteSqlAsync(
                $"""
                INSERT INTO answer_ratings (id, topic, fact_ids, is_helpful, reasons, rated_on)
                VALUES ({rating.Id}, {rating.Topic}, {facts}, {rating.IsHelpful}, {reasons}, {day})
                ON CONFLICT (id) DO UPDATE SET topic = EXCLUDED.topic, fact_ids = EXCLUDED.fact_ids,
                    is_helpful = EXCLUDED.is_helpful, reasons = EXCLUDED.reasons;
                """,
                ct);
        }

        await transaction.CommitAsync(ct);
        return true;
    }

    public async Task<IReadOnlyList<AnswerRating>> ReadAllAsync(CancellationToken ct = default)
    {
        await using var db = await Database.CreateDbContextAsync(ct);
        return await db.AnswerRatings
            .AsNoTracking()
            .Take(MostRead)
            .Select(row => new AnswerRating(
                row.Id, row.Topic, row.FactIds, row.IsHelpful, Reasons(row.Reasons), row.RatedOn))
            .ToListAsync(ct);
    }

    private static List<RatingReason> Reasons(string[] names) => [.. names.Select(Enum.Parse<RatingReason>)];

    public async Task DeleteUpToAsync(DateOnly day, CancellationToken ct = default)
    {
        await using var db = await Database.CreateDbContextAsync(ct);
        // Together: a day's ratings and its count go at once, or not at all.
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        await db.AnswerRatings.Where(row => row.RatedOn <= day).ExecuteDeleteAsync(ct);
        await db.AnswerRatingDays.Where(row => row.Day <= day).ExecuteDeleteAsync(ct);
        await transaction.CommitAsync(ct);
    }

    public ValueTask DisposeAsync()
    {
        Dispose();
        return ValueTask.CompletedTask;
    }

    public void Dispose() => KerbscopeDb.Close(_connectionString);
}
