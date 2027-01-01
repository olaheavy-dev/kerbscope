using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.Rag;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>The scores of the trial of #668, from the saved vectors. Free, with no key and no network.</summary>
public sealed class EmbeddingScoreTests(ITestOutputHelper output)
{
    private static readonly EmbeddingTrial Trial = new(
        RagQuestions.Passages(),
        new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed")));

    /// <summary>The best variant of each model on the questions that may shape the search.</summary>
    [Theory]
    [InlineData(EmbeddingClient.Small, true, true, 0.46, 79, 90, 11)]
    [InlineData(EmbeddingClient.Large, false, false, 0.32, 87, 92, 9)]
    public async Task TheBestVariant_IsAsRecorded(
        string model, bool shortParts, bool withWords, double cutOff, int first, int firstTwo, int wrongShown)
    {
        var choice = await Trial.ChooseAsync(Load(model), EmbeddingTrialData.ToChooseWith());

        output.WriteLine($"{model}: {choice}");
        Assert.NotNull(choice);
        Assert.Equal((shortParts, withWords), (choice.Value.Variant.ShortParts, choice.Value.Variant.WithWords));
        Assert.Equal(cutOff, choice.Value.Variant.CutOff, 0.001);
        Assert.Equal(new RagScore(112, first, firstTwo, wrongShown), choice.Value.Score);
        if (model == EmbeddingClient.Large)
        {
            Assert.Equal(EmbeddingTrial.Winner, choice.Value.Variant);
        }
    }

    /// <summary>
    /// The held-back score of the winner, first measured on 1 January 2027, against the mark of #667. A change here needs a new
    /// held-back set. Totals and ids only, so that nobody tunes a search on these questions.
    /// </summary>
    [Theory]
    [InlineData("rule", 83, 93, 5)]
    [InlineData("follow", 12, 13, 1)]
    [InlineData("none", 0, 0, 13)]
    [InlineData("unclear", 0, 0, 1)]
    public async Task TheWinner_OnTheHeldBackQuestions(string kind, int first, int firstTwo, int wrongShown)
    {
        var questions = RagQuestions.Load(RagQuestions.HeldBack).Where(q => q.Kind == kind).ToList();

        var score = await RagQuestions.ScoreAsync(questions, Winner());

        output.WriteLine($"{kind}: {score}");
        Assert.Equal(new RagScore(questions.Count, first, firstTwo, wrongShown), score);
    }

    /// <summary>Of 100 held-back questions on a rule, the winner answers 27 that today's search does not, and loses none.</summary>
    [Fact]
    public async Task TheWinner_LosesNoAnswer()
    {
        var rules = RagQuestions.Load(RagQuestions.HeldBack).Where(q => q.Kind == "rule").ToList();
        var winner = Winner();

        Assert.Empty(await RagQuestions.LostAsync(rules, q => Trial.TodayAsync(q), winner));
        Assert.Equal(27, (await RagQuestions.LostAsync(rules, winner, q => Trial.TodayAsync(q))).Count);
    }

    [Fact]
    public async Task TheWinner_MeetsTheMarkOnSafetyAndOnTheOlderQuestions()
    {
        var rules = RagQuestions.Load(RagQuestions.HeldBack).Where(q => q.Kind == "rule").ToList();
        var winner = Winner();

        Assert.Equal(new RagScore(25, 23, 25, 0), await RagQuestions.ScoreAsync(On(rules, RagQuestionTests.SaysDanger), winner));
        Assert.Equal(new RagScore(35, 27, 31, 2), await RagQuestions.ScoreAsync(On(rules, RagQuestionTests.SaysTimeLimit), winner));
        var older = EmbeddingTrialData.ToChooseWith().Where(q => q.Id.StartsWith("search-", StringComparison.Ordinal));
        Assert.Equal(new RagScore(49, 45, 48, 1), await RagQuestions.ScoreAsync(older, winner));
    }

    private static Func<RagQuestion, Task<IReadOnlyList<string>>> Winner()
    {
        var vectors = Load(EmbeddingClient.Large);
        return question => Trial.SearchAsync(vectors, EmbeddingTrial.Winner, question);
    }

    private static List<RagQuestion> On(IEnumerable<RagQuestion> questions, Func<RagDocumentChunk, bool> says)
    {
        var passages = RagQuestions.Passages().Where(says).Select(p => p.SectionRef).ToHashSet(StringComparer.Ordinal);
        return [.. questions.Where(q => q.Expected.Any(passages.Contains))];
    }

    private static EmbeddingVectors Load(string model) =>
        EmbeddingVectors.Load(Path.Combine(AppContext.BaseDirectory, "Data", EmbeddingTrialData.FileOf(model)));
}
