using System.Collections.Concurrent;
using System.Runtime.CompilerServices;
using System.Text.Json;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.Infrastructure.Rag;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;
using Xunit.Abstractions;

namespace Kerbscope.UnitTests;

/// <summary>
/// The AI can link a question to the wrong earlier one. Every question in our sets is linked here to every unlike one,
/// and the answer has to be the one with no link, with the earlier fact in a part of its own (#590). It may differ only
/// where the question alone gave nothing, or matched a guide by an everyday word, as "is that dangerous?" does.
/// </summary>
public sealed class WrongLinkTests(ITestOutputHelper output)
{
    private const string History = KerbscopeAgentCatalog.MotHistoryAnalystId;

    /// <summary>Short ones, because nearly every question in the sets names its subject.</summary>
    private static readonly string[] Short =
    [
        "what is my legal right?", "what is the price of the car?", "is that bad?", "is it legal?", "is that a fail?", "why?",
        "how much is it?", "is that code serious?", "is it an easy fix?", "can I get it repaired?", "what are my options?",
        "do I have to pay for it?", "can I return it?", "is that right?", "how long do I have?", "any faults?", "is it safe to drive?",
        "is that dangerous?", "is it dangerous?", "is this dangerous to drive?", "will that fail?", "is it expensive?", "is that likely?",
        "can I replace it?", "dangerous?", "is it any good?"
    ];

    /// <summary>
    /// The only questions in our sets that may lose a guide to a link. A person read each one: it has only everyday words, so
    /// the guide says nothing about what "it" is. Written out, and not worked out with the code under test, so a question that
    /// starts to lose one fails here until somebody has read it.
    /// </summary>
    private static readonly string[] MayLoseItsGuide =
    [
        "What did it fail on?", "and is that expensive to fix?", "can I get it repaired?", "dangerous?", "is it dangerous?", "is it expensive?",
        "is that a fail?", "is that dangerous?", "is that likely?", "is this any good?", "is this dangerous to drive?", "so is it dangerous?",
        "will that fail?"
    ];

    private static readonly string[] Codes = ["P0420", "P0171", "P2002"];

    public static TheoryData<string?> Cars() => [null, "YP17 KRI"];

    [Theory]
    [MemberData(nameof(Cars))]
    public async Task ALinkChangesNothingThatAQuestionFindsAlone(string? car)
    {
        var questions = Questions();
        Assert.True(questions.Length > 350, $"{questions.Length} questions");
        var guides = new RememberedGuides();
        var worse = new ConcurrentBag<string>();
        var compared = 0;
        var beside = 0;
        var hadNothing = 0;
        var lostAGuide = new ConcurrentDictionary<string, bool>();

        // Two that find the same thing alone are alike, so one of them is enough.
        var unlike = new Dictionary<string, string>();
        using (var first = new Chat(guides))
        {
            foreach (var question in questions)
            {
                unlike.TryAdd((await first.AskAsync(question.Says, null, History, null, CancellationToken.None)).Whole, question.Says);
            }

            foreach (var code in Codes)
            {
                unlike.TryAdd(code, $"What does {code} mean?");
            }
        }

        Assert.True(unlike.Count > 20, $"{unlike.Count} unlike questions");
        await Parallel.ForEachAsync(questions, async (question, ct) =>
        {
            foreach (var specialist in new[] { History, question.Specialist }.Distinct())
            {
                using var chat = new Chat(guides);
                var alone = await chat.AskAsync(question.Says, car, specialist, null, ct);
                foreach (var earlier in unlike.Values)
                {
                    if (earlier == question.Says)
                    {
                        continue;
                    }

                    var linked = await chat.AskAsync(question.Says, car, specialist, earlier, ct);
                    Interlocked.Increment(ref compared);
                    // Looking for the earlier fact can find none, and that is one more step.
                    if (linked.Whole == alone.Whole || (linked.Earlier is null && linked.Own == alone.Own))
                    {
                        continue;
                    }

                    if (linked.Earlier is { ComesFirst: true })
                    {
                        // Nothing about a car was there to lose.
                        if (alone.Guides.Length == 0 && alone.FactIds.Length == 0)
                        {
                            Interlocked.Increment(ref hadNothing);
                            continue;
                        }

                        if (alone.FactIds.All(id => id.StartsWith("source.", StringComparison.Ordinal)))
                        {
                            lostAGuide[question.Says] = true;
                            continue;
                        }
                    }
                    else if (linked.Earlier is not null)
                    {
                        Interlocked.Increment(ref beside);
                        if (linked.Own == alone.Own)
                        {
                            continue;
                        }

                        if (HasOnlyLostGuides(alone, linked))
                        {
                            lostAGuide[question.Says] = true;
                            continue;
                        }
                    }

                    worse.Add($"{specialist}: \"{question.Says}\" after \"{earlier}\"");
                }
            }
        });

        Assert.True(worse.IsEmpty, $"{worse.Count} of {compared} worse\n{string.Join('\n', worse.Order().DistinctBy(w => w.Split("\" after")[0]).Take(40))}");
        Assert.True(beside > 0, "No earlier fact stood beside an answer, so this compared nothing.");
        output.WriteLine($"{questions.Length} questions, {compared} links, {beside} with the earlier fact beside the answer, {hadNothing} with it where there was no answer.");
        output.WriteLine($"Lost a guide: {string.Join(" | ", lostAGuide.Keys.Order(StringComparer.Ordinal))}");
        Assert.Equal(car is null, hadNothing > 0);
        Assert.Equal(MayLoseItsGuide.Order(StringComparer.Ordinal), lostAGuide.Keys.Order(StringComparer.Ordinal));
    }

    /// <summary>Every fact and every line about the car is still there. All that is gone is a guide.</summary>
    private static bool HasOnlyLostGuides(Answer alone, Answer linked) =>
        alone.CarFacts.Length > 0
        && alone.CarFacts.SequenceEqual(linked.CarFacts)
        && linked.Guides.All(alone.Guides.Contains)
        && linked.FactIds.All(alone.FactIds.Contains)
        && alone.FactIds.Except(linked.FactIds).All(id => id.StartsWith("source.", StringComparison.Ordinal))
        && alone.Offered.Except(linked.Offered).All(line => line.StartsWith("source.", StringComparison.Ordinal))
        && linked.Lines.All(alone.Lines.Contains);

    private static Question[] Questions()
    {
        var data = Path.Combine(AppContext.BaseDirectory, "Data");
        var read = new List<Question>(Short.Select(says => new Question(says, KerbscopeAgentCatalog.ConsumerRightsSpecialistId)));
        foreach (var file in Directory.GetFiles(Path.Combine(data, "evals"), "*.json"))
        {
            using var json = JsonDocument.Parse(File.ReadAllText(file));
            foreach (var item in json.RootElement.EnumerateArray())
            {
                read.Add(new(item.GetProperty("question").GetString()!, SpecialistFor(Text(item, "expected") ?? Text(item, "topic"))));
            }
        }

        using var chats = JsonDocument.Parse(File.ReadAllText(Path.Combine(data, "conversations.json")));
        foreach (var message in chats.RootElement.EnumerateArray().SelectMany(chat => chat.GetProperty("messages").EnumerateArray()))
        {
            read.Add(new(message.GetProperty("says").GetString()!, SpecialistFor(Text(message, "specialist"))));
        }

        return [.. read.DistinctBy(q => q.Says)];

        static string? Text(JsonElement item, string name) => item.TryGetProperty(name, out var value) ? value.GetString() : null;
    }

    private static string SpecialistFor(string? answer) => answer switch
    {
        KerbscopeAgentCatalog.MechanicQuoteAuditorId or "quote" => KerbscopeAgentCatalog.MechanicQuoteAuditorId,
        KerbscopeAgentCatalog.ConsumerRightsSpecialistId or "rights" => KerbscopeAgentCatalog.ConsumerRightsSpecialistId,
        KerbscopeAgentCatalog.AdvocateLetterDrafterId or "letter" => KerbscopeAgentCatalog.AdvocateLetterDrafterId,
        _ => History
    };

    private sealed record Question(string Says, string Specialist);

    /// <param name="Whole">All that the page gets but the run id and the times, and the facts that the AI can pick from.</param>
    /// <param name="Own">The same without the earlier fact and the steps, which name one more lookup.</param>
    /// <param name="Offered">The facts that the AI could pick from, one on each line. Empty when it was not asked, because there was one or none.</param>
    private sealed record Answer(string Whole, string Own, EarlierFact? Earlier, string[] CarFacts, string[] Guides, string[] Offered, string[] FactIds, string[] Lines);

    private sealed class Chat : IDisposable
    {
        private readonly KerbscopeMultiAgentOrchestrator _orchestrator;
        private readonly LinkingAi _ai = new();

        public Chat(IRagKnowledgeStore guides)
        {
            var cars = new MockVehicleDataProvider();
            var (multi, limits, dvla, dvsa) = (new MultiAgentOptions(), new AgentHarnessOptions(), new DvlaVesOptions(), new DvsaMotOptions());
            var harness = new KerbscopeAgentHarness(
                limits, new McpOptions(), new UkVehicleDataMcpTools(cars, cars, dvla, dvsa, guides),
                new CarVerifierMcpTools(cars, cars, dvla, dvsa), [], _ai);
            _orchestrator = new KerbscopeMultiAgentOrchestrator(multi, new SpecialistChooser(multi, limits, _ai), harness);
        }

        public void Dispose() => _ai.Dispose();

        public async Task<Answer> AskAsync(string says, string? car, string specialist, string? earlier, CancellationToken ct)
        {
            _ai.Start(specialist);
            // Unlinked, the earlier question is not sent at all.
            var result = await _orchestrator.RunAsync(
                new AgentRunRequest(says, car, History: earlier is null ? null : [new(earlier)]), cancellationToken: ct);
            var own = JsonSerializer.Serialize(new
            {
                result.Status,
                result.Summary,
                result.FactIds,
                result.Card,
                result.Citations,
                result.DraftLetter,
                result.RequiresHumanApproval,
                result.SynthesisMode,
                result.VerificationReasonCode,
                _ai.Picking
            });
            return new(
                own + JsonSerializer.Serialize(new { result.Earlier, Receipts = result.ToolReceipts.Select(r => new { r.ToolName, r.Succeeded, r.Summary }) }),
                own,
                result.Earlier,
                [.. result.FactIds.Where(id => id.StartsWith("vehicle.", StringComparison.Ordinal) || id.StartsWith("mot.", StringComparison.Ordinal))],
                [.. result.Citations.Select(c => c.SectionRef)],
                _ai.Picking.Split('\n', StringSplitOptions.RemoveEmptyEntries)[Math.Min(1, _ai.Picking.Length)..],
                [.. result.FactIds],
                result.Summary.Split('\n'));
        }
    }

    /// <summary>Always links to the only earlier question. It picks no usable fact, so the answer shows all of them.</summary>
    private sealed class LinkingAi : IChatClient
    {
        private string _specialist = History;

        public string Picking { get; private set; } = string.Empty;

        public void Start(string specialist) => (_specialist, Picking) = (specialist, string.Empty);

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await Task.CompletedTask;
            var read = messages.Last().Text;
            if (read.Contains("<question>", StringComparison.Ordinal))
            {
                yield return new(ChatRole.Assistant, JsonSerializer.Serialize(new { specialist = _specialist, follows = "1" }));
                yield break;
            }

            Picking = read[read.IndexOf("Facts:", StringComparison.Ordinal)..];
            yield return new(ChatRole.Assistant, """{"facts":["none"]}""");
        }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}

/// <summary>The real guides. Each search is made once, which keeps this to seconds.</summary>
internal sealed class RememberedGuides : IRagKnowledgeStore
{
    private readonly SeedCorpusKnowledgeStore _guides = new(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));
    private readonly ConcurrentDictionary<RagSearchRequest, IReadOnlyList<RagSearchHit>> _found = new();

    public int ChunkCount => _guides.ChunkCount;

    public async Task<IReadOnlyList<RagSearchHit>> SearchAsync(RagSearchRequest request, CancellationToken ct = default)
    {
        if (!_found.TryGetValue(request, out var hits))
        {
            _found[request] = hits = await _guides.SearchAsync(request, ct);
        }

        return hits;
    }
}
