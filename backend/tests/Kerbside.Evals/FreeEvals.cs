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
    private static readonly string[] KnownRoutingMistakes =
    [
        "history-16", "history-17", "history-18", "history-19",
        "quote-01", "quote-04", "quote-06", "quote-07", "quote-10", "quote-14",
        "rights-01", "rights-02", "rights-03", "rights-04", "rights-05", "rights-07", "rights-08", "rights-09",
        "rights-10", "rights-11", "rights-13", "rights-15",
        "letter-01", "letter-02", "letter-03", "letter-11", "letter-12", "letter-14", "letter-15",
    ];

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
        var routing = EvalSet.Load("routing.json");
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
