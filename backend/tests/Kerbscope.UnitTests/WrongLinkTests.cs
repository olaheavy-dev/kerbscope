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

namespace Kerbscope.UnitTests;

/// <summary>
/// The AI can link a question to the wrong earlier one. Every question in our sets is linked here to every unlike one,
/// and the whole result has to be the one with no link. It may differ only where the question alone gave nothing.
/// </summary>
public sealed class WrongLinkTests
{
    private const string History = KerbscopeAgentCatalog.MotHistoryAnalystId;

    /// <summary>Short ones, because nearly every question in the sets names its subject.</summary>
    private static readonly string[] Short =
    [
        "what is my legal right?", "what is the price of the car?", "is that bad?", "is it legal?", "is that a fail?", "why?",
        "how much is it?", "is that code serious?", "is it an easy fix?", "can I get it repaired?", "what are my options?",
        "do I have to pay for it?", "can I return it?", "is that right?", "how long do I have?", "any faults?", "is it safe to drive?"
    ];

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
        var helped = 0;

        // Two that find the same thing alone are alike, so one of them is enough.
        var unlike = new Dictionary<string, string>();
        using (var first = new Chat(guides))
        {
            foreach (var question in questions)
            {
                unlike.TryAdd((await first.AskAsync(question.Says, null, History, null, CancellationToken.None)).Whole, question.Says);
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
                    if (linked.Whole == alone.Whole)
                    {
                        continue;
                    }

                    if (alone.FoundNothing && alone.CarFacts.All(linked.CarFacts.Contains))
                    {
                        Interlocked.Increment(ref helped);
                        continue;
                    }

                    worse.Add($"{specialist}: \"{question.Says}\" after \"{earlier}\"");
                }
            }
        });

        Assert.True(worse.IsEmpty, $"{worse.Count} of {compared} worse\n{string.Join('\n', worse.Order().DistinctBy(w => w.Split("\" after")[0]).Take(40))}");
        Assert.True(helped > 0, "No link helped, so this compared nothing.");
    }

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
    /// <param name="FoundNothing">The question has no fault code, and no guide matched it, one about buyer rights included.</param>
    private sealed record Answer(string Whole, bool FoundNothing, string[] CarFacts);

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
            var search = result.ToolReceipts.SingleOrDefault(r => r.ToolName == "search_uk_knowledge");
            return new(
                JsonSerializer.Serialize(new
                {
                    result.Status,
                    result.Summary,
                    result.FactIds,
                    result.Card,
                    result.Citations,
                    Receipts = result.ToolReceipts.Select(r => new { r.ToolName, r.Succeeded, r.Summary }),
                    result.DraftLetter,
                    result.RequiresHumanApproval,
                    result.SynthesisMode,
                    result.VerificationReasonCode,
                    _ai.Picking
                }),
                search?.Summary == "No matching source found for this question."
                    && result.ToolReceipts.All(r => r.ToolName != "lookup_obd_code"),
                [.. result.FactIds.Where(id => id.StartsWith("vehicle.", StringComparison.Ordinal) || id.StartsWith("mot.", StringComparison.Ordinal))]);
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

    /// <summary>The real guides. Each search is made once, which keeps this to seconds.</summary>
    private sealed class RememberedGuides : IRagKnowledgeStore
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
}
