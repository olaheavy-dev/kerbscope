using Kerbscope.Core.Interfaces;
using Kerbscope.Infrastructure.Persistence;

namespace Kerbscope.UnitTests;

/// <summary>"Was this helpful?" (#281): what is kept, the day's limit, and what `make ratings` prints.</summary>
public sealed class AnswerRatingTests
{
    private static readonly DateOnly Today = new(2026, 12, 28);
    private readonly InMemoryAnswerRatingStore _store = new();

    private static AnswerRating Rating(Guid? id = null, bool isHelpful = true, DateOnly? day = null, params RatingReason[] reasons) =>
        new(id ?? Guid.NewGuid(), "mot-history-analyst", ["vehicle.identity"], isHelpful, reasons, day ?? Today);

    [Fact]
    public async Task TheSameIdTwice_IsOneRow_WithTheNewestChoice_AndTheFirstDay()
    {
        var id = Guid.NewGuid();

        Assert.True(await _store.TrySaveAsync(Rating(id, day: Today), 10));
        Assert.True(await _store.TrySaveAsync(Rating(id, isHelpful: false, Today.AddDays(1), RatingReason.Missing), 10));

        var saved = Assert.Single(await _store.ReadAllAsync());
        Assert.False(saved.IsHelpful);
        Assert.Equal([RatingReason.Missing], saved.Reasons);
        Assert.Equal(Today, saved.RatedOn);
    }

    [Fact]
    public async Task AtTheLimit_ANewRatingIsRefused_AndASavedOneCanStillGetAReason()
    {
        var id = Guid.NewGuid();
        Assert.True(await _store.TrySaveAsync(Rating(id, isHelpful: false), 2));
        Assert.True(await _store.TrySaveAsync(Rating(), 2));

        Assert.False(await _store.TrySaveAsync(Rating(), 2));
        Assert.True(await _store.TrySaveAsync(Rating(id, isHelpful: false, reasons: RatingReason.LooksWrong), 2));
        Assert.True(await _store.TrySaveAsync(Rating(day: Today.AddDays(1)), 2));

        Assert.Equal(3, (await _store.ReadAllAsync()).Count);
    }

    [Fact]
    public async Task OldRowsGo_AndNewerOnesStay()
    {
        await _store.TrySaveAsync(Rating(day: Today.AddDays(-90)), 10);
        await _store.TrySaveAsync(Rating(day: Today.AddDays(-89)), 10);

        await _store.DeleteUpToAsync(Today.AddDays(-90));

        Assert.Equal(Today.AddDays(-89), Assert.Single(await _store.ReadAllAsync()).RatedOn);
    }

    [Fact]
    public void TheReport_CountsEachTopic_TheShareOfYes_AndEachReason()
    {
        var report = RatingReport.Write(
        [
            Rating(),
            Rating(),
            Rating(isHelpful: false, reasons: [RatingReason.NotAnswered, RatingReason.Missing]),
            Rating(isHelpful: false, reasons: [RatingReason.Missing]),
            Rating() with { Topic = "consumer-rights-specialist" },
        ]).ReplaceLineEndings("\n");

        Assert.Equal(
            """
            consumer-rights-specialist: 1 rating, 100% yes
              NotAnswered 0, LooksWrong 0, HardToUnderstand 0, Missing 0
            mot-history-analyst: 4 ratings, 50% yes
              NotAnswered 1, LooksWrong 0, HardToUnderstand 0, Missing 2

            """.ReplaceLineEndings("\n"),
            report);
    }

    [Fact]
    public void TheReport_SaysWhenThereIsNothing() =>
        Assert.Equal("No ratings yet.", RatingReport.Write([]).Trim());

    [DatabaseFact]
    public async Task PostgreSql_KeepsOneRowForAnId_AndHoldsTheLimitAcrossTwoServers()
    {
        // Its own day, so that runs do not share a count.
        var day = new DateOnly(2100, 1, 1).AddDays(Random.Shared.Next(100_000));
        await using var first = new PostgresAnswerRatingStore(Database!);
        await using var second = new PostgresAnswerRatingStore(Database!);
        try
        {
            var id = Guid.NewGuid();
            var both = await Task.WhenAll(
                first.TrySaveAsync(Rating(id, day: day), 2),
                second.TrySaveAsync(Rating(id, day: day), 2));
            Assert.Equal([true, true], both);

            var rush = await Task.WhenAll(Enumerable.Range(0, 20)
                .Select(n => (n % 2 == 0 ? first : second).TrySaveAsync(Rating(day: day), 2)));
            Assert.Single(rush, saved => saved);
            Assert.True(await first.TrySaveAsync(Rating(id, isHelpful: false, day, RatingReason.Missing), 2));

            var saved = (await second.ReadAllAsync()).Where(rating => rating.RatedOn == day).ToList();
            Assert.Equal(2, saved.Count);
            var changed = Assert.Single(saved, rating => rating.Id == id);
            Assert.Equal((false, "vehicle.identity"), (changed.IsHelpful, Assert.Single(changed.FactIds)));
            Assert.Equal([RatingReason.Missing], changed.Reasons);
        }
        finally
        {
            await RemoveAsync(day, day);
        }
    }

    [DatabaseFact]
    public async Task PostgreSql_DeletesOldRows_AndKeepsNewerOnes()
    {
        // Long ago, so that no other rating is as old.
        var old = new DateOnly(1900, 1, 1);
        await using var store = new PostgresAnswerRatingStore(Database!);
        var newer = Guid.NewGuid();
        try
        {
            await store.TrySaveAsync(Rating(day: old.AddDays(-1)), 10);
            await store.TrySaveAsync(Rating(day: old), 10);
            await store.TrySaveAsync(Rating(newer, day: old.AddDays(1)), 10);

            await store.DeleteUpToAsync(old);

            var left = Assert.Single(await store.ReadAllAsync(), rating => rating.RatedOn <= old.AddDays(1));
            Assert.Equal(newer, left.Id);
            // The old day's count went too, so that day can take a rating again.
            Assert.True(await store.TrySaveAsync(Rating(day: old), 1));
        }
        finally
        {
            await store.DeleteUpToAsync(old.AddDays(1));
        }
    }

    [DatabaseFact]
    public async Task PostgreSql_OneIdOnTwoDays_IsOneRow()
    {
        var day = new DateOnly(2500, 1, 1).AddDays(Random.Shared.Next(100_000));
        await using var first = new PostgresAnswerRatingStore(Database!);
        await using var second = new PostgresAnswerRatingStore(Database!);
        try
        {
            var id = Guid.NewGuid();
            Assert.True(await first.TrySaveAsync(Rating(id, day: day), 1));
            Assert.True(await second.TrySaveAsync(Rating(id, isHelpful: false, day.AddDays(1), RatingReason.Missing), 1));

            var saved = Assert.Single(await first.ReadAllAsync(), rating => rating.Id == id);
            Assert.Equal((day, false), (saved.RatedOn, saved.IsHelpful));
            // It did not count as new on the second day.
            Assert.True(await first.TrySaveAsync(Rating(day: day.AddDays(1)), 1));

            // Both sides of midnight at once, when the two saves lock different days.
            for (var tries = 0; tries < 20; tries++)
            {
                var both = Guid.NewGuid();
                await Task.WhenAll(
                    first.TrySaveAsync(Rating(both, day: day.AddDays(2)), 100),
                    second.TrySaveAsync(Rating(both, day: day.AddDays(3)), 100));
                Assert.Single(await first.ReadAllAsync(), rating => rating.Id == both);
            }
        }
        finally
        {
            await RemoveAsync(day, day.AddDays(3));
        }
    }

    [DatabaseFact]
    public async Task PostgreSql_TwoServersCanMakeTheMissingTablesAtOnce()
    {
        for (var tries = 0; tries < 5; tries++)
        {
            var schema = $"ratings_{Guid.NewGuid():N}";
            await ExecuteAsync($"CREATE SCHEMA {schema};");
            try
            {
                var inSchema = new Npgsql.NpgsqlConnectionStringBuilder(Database!) { SearchPath = schema }.ConnectionString;
                await using var first = new PostgresAnswerRatingStore(inSchema);
                await using var second = new PostgresAnswerRatingStore(inSchema);
                // A pooler that drops the search path would send the rows to the real table.
                await using (var connection = new Npgsql.NpgsqlConnection(inSchema))
                {
                    await connection.OpenAsync();
                    await using var command = new Npgsql.NpgsqlCommand("SELECT current_schema();", connection);
                    Assert.Equal(schema, await command.ExecuteScalarAsync());
                }

                var both = await Task.WhenAll(
                    first.TrySaveAsync(Rating(), 10),
                    second.TrySaveAsync(Rating(), 10));

                Assert.Equal([true, true], both);
                Assert.Equal(2, (await first.ReadAllAsync()).Count);
            }
            finally
            {
                await ExecuteAsync($"DROP SCHEMA {schema} CASCADE;");
            }
        }
    }

    private static async Task ExecuteAsync(string sql)
    {
        await using var connection = new Npgsql.NpgsqlConnection(Database!);
        await connection.OpenAsync();
        await using var command = new Npgsql.NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync();
    }

    private static Task RemoveAsync(DateOnly from, DateOnly to) => ExecuteAsync(FormattableString.Invariant(
        $"DELETE FROM answer_ratings WHERE rated_on BETWEEN '{from:yyyy-MM-dd}' AND '{to:yyyy-MM-dd}'; DELETE FROM answer_rating_days WHERE day BETWEEN '{from:yyyy-MM-dd}' AND '{to:yyyy-MM-dd}';"));

    /// <summary>Needs a real database: "Host=localhost;Port=...;Username=postgres;Password=...". CI has none.</summary>
    private sealed class DatabaseFactAttribute : FactAttribute
    {
        public DatabaseFactAttribute()
        {
            if (string.IsNullOrEmpty(Database))
            {
                Skip = "Set KERBSCOPE_TEST_DATABASE to a PostgreSQL database.";
            }
        }
    }

    private static string? Database => Environment.GetEnvironmentVariable("KERBSCOPE_TEST_DATABASE");
}
