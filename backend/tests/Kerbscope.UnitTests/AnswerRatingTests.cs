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
            // Also removes the rows of this run; all its days are far in the future.
            await using var connection = new Npgsql.NpgsqlConnection(Database!);
            await connection.OpenAsync();
            await using var command = new Npgsql.NpgsqlCommand(
                "DELETE FROM answer_ratings WHERE rated_on = @day; DELETE FROM answer_rating_days WHERE day = @day;", connection);
            command.Parameters.AddWithValue("day", day);
            await command.ExecuteNonQueryAsync();
        }
    }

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
