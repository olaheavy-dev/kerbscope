using System.Text.RegularExpressions;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.Rag;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>
/// The questions and today's scores that a new search is compared with (#667). The mark to beat is in
/// docs/superpowers/plans/2027-01-01-rag-question-sets.md.
/// </summary>
public sealed partial class RagQuestionTests(ITestOutputHelper output)
{
    [Fact]
    public void Sets_AreTheAgreedMix_AndRepeatNothing()
    {
        var tuning = RagQuestions.Load(RagQuestions.Tuning);
        var heldBack = RagQuestions.Load(RagQuestions.HeldBack);
        var all = tuning.Concat(heldBack).ToList();

        Assert.Equal([("follow", 11), ("none", 6), ("recall", 4), ("rule", 47), ("unclear", 10)], Mix(tuning));
        Assert.Equal([("follow", 24), ("none", 20), ("recall", 10), ("rule", 100), ("unclear", 15)], Mix(heldBack));
        Assert.Distinct(all.Select(q => q.Id));
        Assert.Distinct(all.Select(q => $"{q.Earlier}|{q.Question}".ToUpperInvariant())
            .Concat(EvalSet.Load("search.json").Select(q => $"|{q.Question}".ToUpperInvariant())));
        Assert.All(all, q => Assert.Equal(q.Kind == "follow", q.Earlier is not null));
        Assert.All(all, q => Assert.Equal(q.Kind is "rule" or "follow", q.Expected.Count > 0));
    }

    [Fact]
    public void EveryPassage_HasQuestionsInBothSets()
    {
        var passages = RagQuestions.Passages().Select(p => p.SectionRef).Order(StringComparer.Ordinal).ToList();

        foreach (var set in new[] { RagQuestions.Tuning, RagQuestions.HeldBack })
        {
            // A mistyped passage would look like a search mistake for ever, and a new passage needs its questions.
            var rules = RagQuestions.Load(set).Where(q => q.Kind == "rule").SelectMany(q => q.Expected);
            Assert.Equal(passages, rules.Distinct().Order(StringComparer.Ordinal));
            Assert.All(RagQuestions.Load(set), q => Assert.True(q.Expected.All(passages.Contains), q.Id));
        }
    }

    /// <summary>A twin in the tuning set would tune the search on a held-back question.</summary>
    [Fact]
    public void NoTuningQuestion_IsNearlyAHeldBackOne()
    {
        var heldBack = RagQuestions.Load(RagQuestions.HeldBack);

        var twins = RagQuestions.Load(RagQuestions.Tuning)
            .SelectMany(t => heldBack.Where(h => RagQuestions.Likeness(t, h) >= 0.55).Select(h => $"{t.Id} and {h.Id}"));

        Assert.Empty(twins);
    }

    [Fact]
    public async Task Lost_NamesAQuestion_EvenWhenAnotherIsWon()
    {
        RagQuestion[] questions = [new("lost", "rule", null, "a", ["A"]), new("won", "rule", null, "b", ["B"])];

        var lost = await RagQuestions.LostAsync(
            questions,
            _ => Task.FromResult<IReadOnlyList<string>>(["A"]),
            _ => Task.FromResult<IReadOnlyList<string>>(["X", "B"]));

        Assert.Equal(["lost"], lost);
    }

    [Fact]
    public void EverySafetyPassage_HasAtLeastFiveHeldBackQuestions()
    {
        var asked = RagQuestions.Load(RagQuestions.HeldBack).SelectMany(q => q.Expected).ToList();
        var safety = RagQuestions.Passages().Where(p => SaysDanger(p) || SaysTimeLimit(p)).ToList();

        Assert.Equal(5, safety.Count(SaysDanger));
        Assert.All(safety, p => Assert.True(asked.Count(a => a == p.SectionRef) >= 5, p.SectionRef));
    }

    /// <summary>
    /// Today's scores. They may change only together with the plan: a change here moves the mark for the new search.
    /// The held-back set prints totals only, so that nobody tunes a search on it.
    /// </summary>
    [Theory]
    [InlineData(RagQuestions.Tuning, "rule", 26, 29, 14)]
    [InlineData(RagQuestions.Tuning, "follow", 2, 2, 2)]
    [InlineData(RagQuestions.Tuning, "none", 0, 0, 3)]
    [InlineData(RagQuestions.Tuning, "unclear", 0, 0, 3)]
    [InlineData(RagQuestions.HeldBack, "rule", 57, 66, 22)]
    [InlineData(RagQuestions.HeldBack, "follow", 7, 7, 7)]
    [InlineData(RagQuestions.HeldBack, "none", 0, 0, 11)]
    [InlineData(RagQuestions.HeldBack, "unclear", 0, 0, 1)]
    public async Task TodaysSearch_ScoresAsRecorded(string set, string kind, int first, int firstTwo, int wrongShown)
    {
        var questions = RagQuestions.Load(set).Where(q => q.Kind == kind).ToList();

        var score = await RagQuestions.ScoreAsync(questions, TodaysSearch);

        output.WriteLine($"{set} {kind}: {score}");
        Assert.Equal(new RagScore(questions.Count, first, firstTwo, wrongShown), score);
    }

    /// <summary>How many held-back questions on a safety passage today's search answers. A new search may not lose one on danger.</summary>
    [Fact]
    public async Task TodaysSearch_FindsTheseSafetyAnswers()
    {
        var danger = RagQuestions.Passages().Where(SaysDanger).Select(p => p.SectionRef).ToHashSet(StringComparer.Ordinal);
        var timeLimits = RagQuestions.Passages().Where(SaysTimeLimit).Select(p => p.SectionRef).ToHashSet(StringComparer.Ordinal);
        var rules = RagQuestions.Load(RagQuestions.HeldBack).Where(q => q.Kind == "rule").ToList();

        var onDanger = await RagQuestions.ScoreAsync(rules.Where(q => q.Expected.Any(danger.Contains)), TodaysSearch);
        var onTimeLimits = await RagQuestions.ScoreAsync(rules.Where(q => q.Expected.Any(timeLimits.Contains)), TodaysSearch);

        output.WriteLine($"Danger: {onDanger}\nTime limits: {onTimeLimits}");
        Assert.Equal((25, 17), (onDanger.Total, onDanger.FirstTwo));
        Assert.Equal((35, 18), (onTimeLimits.Total, onTimeLimits.FirstTwo));
    }

    private static readonly SeedCorpusKnowledgeStore Store =
        new(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));

    private static async Task<IReadOnlyList<string>> TodaysSearch(RagQuestion question) =>
    [
        .. (await Store.SearchAsync(new RagSearchRequest(question.Question, TopK: RagQuestions.Shown)))
            .Select(hit => hit.Chunk.SectionRef)
    ];

    private static List<(string, int)> Mix(IEnumerable<RagQuestion> questions) =>
        [.. questions.GroupBy(q => q.Kind).Select(g => (g.Key, g.Count())).OrderBy(g => g.Key, StringComparer.Ordinal)];

    internal static bool SaysDanger(RagDocumentChunk passage) =>
        passage.Content.Contains("Dangerous", StringComparison.Ordinal);

    internal static bool SaysTimeLimit(RagDocumentChunk passage) =>
        passage.Collection is RagCollection.Statutes or RagCollection.Playbooks && TimeLimit().IsMatch(passage.Content);

    [GeneratedRegex(@"\b(\d+|six|fourteen)[ -](day|week|month)|before the final payment", RegexOptions.IgnoreCase)]
    private static partial Regex TimeLimit();
}
