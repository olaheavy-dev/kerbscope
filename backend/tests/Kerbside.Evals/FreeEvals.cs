using Kerbside.Agents.Harness;
using Kerbside.Agents.Orchestrators;
using Kerbside.Agents.SpecialistAgents;
using Kerbside.Core.Rag;
using Kerbside.Infrastructure.Rag;
using Xunit.Abstractions;

namespace Kerbside.Evals;

/// <summary>
/// Scores routing and search on questions a driver would ask. Neither calls an AI. Each list of
/// known mistakes must match exactly: a new mistake fails the check, and so does a mistake that is
/// fixed but still listed.
/// </summary>
public sealed class FreeEvals(ITestOutputHelper output)
{
    private static readonly string[] KnownRoutingMistakes = ["letter-02", "letter-15"];

    private static readonly string[] KnownSearchMistakes =
    [
        "search-20", "search-21", "search-24", "search-25", "search-27", "search-28", "search-29",
        "search-31", "search-32", "search-37", "search-41",
    ];

    [Fact]
    public async Task Routing_SendsEachQuestionToTheRightSpecialist()
    {
        var router = new KerbsideAgentRouter(new MultiAgentOptions());

        var score = await EvalSet.RunAsync(
            "Routing",
            EvalSet.Load("routing.json"),
            question => Task.FromResult(router.Route(new AgentRunRequest(question)).SelectedAgent.Id));

        Check("Routing", score, KnownRoutingMistakes);
    }

    // Written and labelled without sight of the word lists. Do not tune the lists to these questions.
    private static readonly string[] KnownUnseenMistakes =
    [
        "unseen-004", "unseen-005", "unseen-008", "unseen-009", "unseen-011", "unseen-013", "unseen-015",
        "unseen-018", "unseen-019", "unseen-021", "unseen-024", "unseen-026", "unseen-030", "unseen-031",
        "unseen-033", "unseen-036", "unseen-037", "unseen-038", "unseen-041", "unseen-044", "unseen-047",
        "unseen-049", "unseen-050", "unseen-051", "unseen-052", "unseen-053", "unseen-054", "unseen-055",
        "unseen-057", "unseen-058", "unseen-059", "unseen-064", "unseen-067", "unseen-072", "unseen-074",
        "unseen-075", "unseen-078", "unseen-080", "unseen-081", "unseen-082", "unseen-089", "unseen-091",
        "unseen-092", "unseen-094", "unseen-097",
    ];

    [Fact]
    public async Task Routing_SendsUnseenQuestionsToTheRightSpecialist()
    {
        var router = new KerbsideAgentRouter(new MultiAgentOptions());

        var score = await EvalSet.RunAsync(
            "Unseen",
            EvalSet.Load("routing-unseen.json"),
            question => Task.FromResult(router.Route(new AgentRunRequest(question)).SelectedAgent.Id));

        Check("Unseen", score, KnownUnseenMistakes);
    }

    [Fact]
    public async Task Search_FindsTheRightPassageInTheTopTwo()
    {
        var store = new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));

        var score = await EvalSet.RunAsync("Search", EvalSet.Load("search.json"), async question =>
        {
            var hits = await store.SearchAsync(new RagSearchRequest(question, TopK: 2));
            return hits.Count == 0 ? "nothing" : string.Join('\n', hits.Select(hit => hit.Chunk.SectionRef));
        });

        Check("Search", score, KnownSearchMistakes);
    }

    [Fact]
    public void Questions_HaveTheirOwnIdsAndRealAnswers()
    {
        var routing = EvalSet.Load("routing.json").Concat(EvalSet.Load("routing-unseen.json")).ToList();
        var search = EvalSet.Load("search.json");
        var passages = Directory
            .GetFiles(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"), "*.md", SearchOption.AllDirectories)
            .SelectMany(file => MarkdownRagChunker.ParseDocument(File.ReadAllText(file)))
            .Select(passage => passage.SectionRef);

        Assert.True(routing.Count >= 60, $"Only {routing.Count} routing questions.");
        Assert.Distinct(routing.Concat(search).Select(q => q.Id));
        Assert.Distinct(routing.Concat(search).Select(q => q.Question));
        Assert.Equal(
            [
                KerbsideAgentCatalog.AdvocateLetterDrafterId,
                KerbsideAgentCatalog.ConsumerRightsSpecialistId,
                KerbsideAgentCatalog.MechanicQuoteAuditorId,
                KerbsideAgentCatalog.MotHistoryAnalystId,
            ],
            routing.Select(q => q.Expected).Distinct().Order(StringComparer.Ordinal));
        // A mistyped passage would look like a search mistake for ever.
        Assert.Equal(
            passages.Order(StringComparer.Ordinal),
            search.Select(q => q.Expected).Distinct().Order(StringComparer.Ordinal));
    }

    private void Check(string name, EvalScore score, string[] known)
    {
        output.WriteLine($"{name}: {score.Right} of {score.Total} right.");
        output.WriteLine(score.Details);

        var added = score.WrongIds.Except(known).ToList();
        var stale = known.Except(score.WrongIds).ToList();
        Assert.True(added.Count == 0, $"{name} got worse. New mistakes: {string.Join(", ", added)}\n{score.Details}");
        Assert.True(stale.Count == 0, $"{name} got better. Take these off the known list: {string.Join(", ", stale)}");
    }
}
