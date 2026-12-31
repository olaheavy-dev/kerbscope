using System.Collections.Concurrent;
using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.RegularExpressions;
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
/// and the whole result has to be the one with no link. It may differ only where the question alone gave nothing, or where
/// it points back ("is that dangerous?") and matched a guide by an everyday word. Then all that it found stays, and the
/// one thing that may be new is the fault code of the earlier question (#488).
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
    /// The only questions in our sets that may get the fault code of a linked question beside the guide that they matched
    /// (#488). A person read each one: it points back and names no subject. Written out, and not worked out with the code
    /// under test, so a question that starts to get a code fails here until somebody has read it.
    /// </summary>
    private static readonly string[] MayGetTheCode =
    [
        "and is that expensive to fix?", "can I get it repaired?", "is it dangerous?", "is it expensive?", "is that dangerous?",
        "is that likely?", "is this dangerous to drive?", "so is it dangerous?"
    ];

    /// <summary>
    /// The older exemption (#63), written out for the same reason: 18 questions of all our sets match no guide and have no
    /// code, so a link may change their whole answer but for the facts of the open car. All name no subject.
    /// </summary>
    private static readonly string[] MatchNoGuide =
    [
        "What needs fixing before it can pass?", "can I still drive with it?", "hi", "how long do I have?", "how much is it?",
        "is it an easy fix?", "is it any good?", "is it legal?", "is it safe to drive?", "is that bad?", "is that code serious?", "is that serious?", "is this any good?",
        "should i go for it??", "thanks", "what causes that?", "what do you mean by that other thing", "why?"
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
        var helped = 0;
        var foundNothing = new ConcurrentDictionary<string, bool>();
        var gotTheCode = new ConcurrentDictionary<string, bool>();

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
                    if (linked.Whole == alone.Whole)
                    {
                        continue;
                    }

                    if (alone.FoundNothing && alone.CarFacts.All(linked.CarFacts.Contains))
                    {
                        Interlocked.Increment(ref helped);
                        foundNothing[question.Says] = true;
                        continue;
                    }

                    if (IsOnlyTheCodeMore(earlier, alone, linked))
                    {
                        gotTheCode[question.Says] = true;
                        continue;
                    }

                    worse.Add($"{specialist}: \"{question.Says}\" after \"{earlier}\"");
                }
            }
        });

        Assert.True(worse.IsEmpty, $"{worse.Count} of {compared} worse\n{string.Join('\n', worse.Order().DistinctBy(w => w.Split("\" after")[0]).Take(40))}");
        Assert.True(helped > 0, "No link helped, so this compared nothing.");
        output.WriteLine($"{questions.Length} questions, {compared} links.");
        output.WriteLine($"Got the code: {string.Join(" | ", gotTheCode.Keys.Order(StringComparer.Ordinal))}");
        Assert.Equal(MayGetTheCode.Order(StringComparer.Ordinal), gotTheCode.Keys.Order(StringComparer.Ordinal));
        Assert.Equal(MatchNoGuide.Order(StringComparer.Ordinal), foundNothing.Keys.Order(StringComparer.Ordinal));
    }

    /// <summary>
    /// The one other change that a link may make, decided from the two results: the question matched guides and none about
    /// buyer rights, the earlier question has a code, and the answer shows all that it showed, plus that code. The first
    /// guide may also be new in the text: with an open car, an answer that shows every fact leaves the guides out.
    /// </summary>
    private static bool IsOnlyTheCodeMore(string earlier, Answer alone, Answer linked)
    {
        return alone.Receipts.Any(r => r.StartsWith("search_uk_knowledge True", StringComparison.Ordinal))
            && !alone.Guides.Any(g => g.StartsWith('C') || g == "PLAYBOOK-01")
            && Regex.Match(earlier, @"\b[PBCU]\d{4}\b", RegexOptions.IgnoreCase) is { Success: true } code
            && alone.CarFacts.SequenceEqual(linked.CarFacts)
            && linked.Receipts.Take(alone.Receipts.Length).SequenceEqual(alone.Receipts)
            && linked.Receipts.Skip(alone.Receipts.Length).ToArray() is [var added]
            && added.StartsWith("lookup_obd_code", StringComparison.Ordinal)
            && added.Contains(code.Value, StringComparison.OrdinalIgnoreCase)
            && alone.Guides.All(linked.Guides.Contains)
            // What the person reads: every fact and line is still there, and the new ones are the code and the first guide.
            && alone.FactIds.All(linked.FactIds.Contains)
            && linked.FactIds.Except(alone.FactIds).All(id => id is "obd.code" or "source.1")
            && linked.FactIds.Contains("source.1")
            && alone.Lines.All(linked.Lines.Contains)
            && linked.Lines.Except(alone.Lines).All(line => line.Contains(code.Value, StringComparison.OrdinalIgnoreCase)
                || line.StartsWith($"{alone.Guides[0]} (", StringComparison.Ordinal))
            // Nothing that the AI could pick from is gone. The code's line is the only new one. Alone, one guide and nothing
            // else is not offered at all, because there is nothing to choose, so here it is the guide that the answer had.
            && alone.Offered.All(linked.Offered.Contains)
            && linked.Offered.Except(alone.Offered).All(line => line.StartsWith("obd.code:", StringComparison.Ordinal)
                || (alone.Offered.Length == 0 && line.StartsWith($"source.1: {alone.Guides.Single()} [", StringComparison.Ordinal)));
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
    /// <param name="Offered">The facts that the AI could pick from, one on each line. Empty when it was not asked, because there was one or none.</param>
    private sealed record Answer(string Whole, bool FoundNothing, string[] CarFacts, string[] Receipts, string[] Guides, string[] Offered, string[] FactIds, string[] Lines);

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
            var search = result.ToolReceipts.FirstOrDefault(r => r.ToolName == "search_uk_knowledge");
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
                [.. result.FactIds.Where(id => id.StartsWith("vehicle.", StringComparison.Ordinal) || id.StartsWith("mot.", StringComparison.Ordinal))],
                [.. result.ToolReceipts.Select(r => $"{r.ToolName} {r.Succeeded}: {r.Summary}")],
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
