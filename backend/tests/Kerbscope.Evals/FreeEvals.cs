using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.Rag;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>
/// Scores search on questions a driver would ask, with no AI. The list of known mistakes must match
/// exactly: a new mistake fails the check, and so does a mistake that is fixed but still listed.
/// <see cref="PaidEvals"/> scores the AI that chooses a specialist.
/// </summary>
public sealed class FreeEvals(ITestOutputHelper output)
{
    private static readonly string[] KnownSearchMistakes =
    [
        "search-20", "search-21", "search-24", "search-27", "search-28", "search-29",
        "search-32", "search-37", "search-41", "search-43", "search-45", "search-49",
    ];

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

        Assert.Equal(165, routing.Count);
        Assert.Distinct(routing.Concat(search).Select(q => q.Id));
        Assert.Distinct(routing.Concat(search).Select(q => q.Question));
        Assert.Equal(
            [
                KerbscopeAgentCatalog.AdvocateLetterDrafterId,
                KerbscopeAgentCatalog.ConsumerRightsSpecialistId,
                KerbscopeAgentCatalog.MechanicQuoteAuditorId,
                KerbscopeAgentCatalog.MotHistoryAnalystId,
            ],
            routing.Select(q => q.Expected).Distinct().Order(StringComparer.Ordinal));
        // A mistyped passage would look like a search mistake for ever.
        Assert.Equal(
            passages.Order(StringComparer.Ordinal),
            search.Select(q => q.Expected).Distinct().Order(StringComparer.Ordinal));
    }

    [Fact]
    public void ScopeQuestions_AreTheAgreedMix_AndRepeatNothing()
    {
        var scope = EvalSet.Load("routing-scope.json");
        var all = EvalSet.Load("routing.json").Concat(EvalSet.Load("routing-unseen.json")).Concat(scope).ToList();

        Assert.Equal(225, all.Count);
        Assert.Distinct(all.Select(q => q.Id));
        Assert.Distinct(all.Select(q => q.Question.ToUpperInvariant()));
        // The owner's plan: 35 off topic (15 of them nearly about cars), 10 greetings and 15 unclear car questions.
        Assert.Equal(
            [("car", 15), ("greet", 10), ("near", 15), ("off", 20)],
            scope.GroupBy(q => q.Id.Split('-')[0]).Select(g => (g.Key, g.Count())).OrderBy(g => g.Key, StringComparer.Ordinal));
        Assert.All(scope, q => Assert.Contains(q.Expected, q.Id.Split('-')[0] switch
        {
            "off" or "near" => [SpecialistChooser.OffTopicId],
            "greet" => [SpecialistChooser.GreetingId],
            _ => new[]
            {
                KerbscopeAgentCatalog.AdvocateLetterDrafterId,
                KerbscopeAgentCatalog.ConsumerRightsSpecialistId,
                KerbscopeAgentCatalog.MechanicQuoteAuditorId,
                KerbscopeAgentCatalog.MotHistoryAnalystId,
            }
        }));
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
