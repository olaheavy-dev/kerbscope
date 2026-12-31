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
/// The AI can link a question to the wrong earlier one. Every question in our sets, and one made for each subject that we can
/// think of, is linked here to every unlike one. The answer has to be the one with no link (#590). Only a question that names
/// nothing at all, as "is that dangerous?" does, gets the earlier fact first.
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
    /// The only questions in our sets that a link may answer. A person read each one: it names nothing. Written out, and not
    /// worked out with the code under test, so a new one fails here until somebody has read it.
    /// </summary>
    private static readonly string[] MayGetTheEarlierFactFirst =
    [
        "and is that expensive to fix?", "can I still drive with it?", "dangerous?", "is it dangerous?", "is it expensive?", "is it safe to drive?",
        "is that bad?", "is that code serious?", "is that dangerous?", "is that serious?", "is this dangerous to drive?", "so is it dangerous?"
    ];

    /// <summary>What a question can be about: parts, the MOT, records, money, rights, and the car as a whole.</summary>
    private static readonly string[] OwnSubjects =
    [
        "tyre", "bald tyre", "brake", "brake disc", "pedal", "airbag light", "seat belt", "headlight", "windscreen", "wiper", "horn", "mirror",
        "exhaust", "DPF", "turbo", "clutch", "gearbox", "steering", "suspension", "spring", "battery", "cambelt", "oil leak", "coolant", "rust",
        "sill", "door", "wheel", "engine", "smoke", "noise", "warning light", "P0171", "MOT", "failed MOT", "advisory", "dangerous fault", "major fault",
        "mileage", "recall", "logbook", "V5C", "number plate", "write off", "Cat S", "stolen car", "owner", "insurance", "road tax", "ULEZ",
        "finance", "PCP", "deposit", "refund", "money", "price", "quote", "warranty", "dealer", "private seller", "garage", "contract", "letter",
        "car", "van", "charger", "towbar", "pizza"
    ];

    private static readonly string[] AskedWith =
    [
        "is the {0} dangerous?", "is that {0} safe to drive?", "is this a {0} and is it serious?", "can I still drive it with the {0}?",
        "what does that mean for the {0}?", "it has a {0}, can I drive it?", "is it bad for the {0}?", "how much would that cost for the {0}?"
    ];

    /// <summary>From the reviews of #590. Each one lost its answer, or got a fact that it did not ask for.</summary>
    private static readonly string[] FromReviews =
    [
        "it failed the MOT as dangerous, can I drive it?", "if it has a dangerous fault can I still drive it?", "can I drive it if it failed its MOT?",
        "my pedal goes to the floor, is that dangerous?", "that bald tyre, is it a fail?", "is it stolen?", "how many owners has it had?",
        "what engine is it?", "is this insured?", "can I get my money back for it?", "how old is it?", "is it taxed?", "when is its MOT due?",
        "is that legal?", "is it any good?", "is that a lot of miles?", "is it cheap to run?", "how long will it last?",
        "what does dangerous mean?", "how do I drive safely?", "what are the costs?", "can I keep it?", "is driving safe?"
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
        var rows = 0;
        var gotItFirst = new ConcurrentDictionary<string, bool>();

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
                    if (linked.Earlier is { ComesFirst: true })
                    {
                        gotItFirst[question.Says] = true;
                        // A warning about the car is never lost.
                        if (!alone.CarFacts.Contains("mot.defects") || linked.FactIds.Contains("mot.defects"))
                        {
                            continue;
                        }
                    }
                    else if (linked.Own == alone.Own)
                    {
                        // Looking for the earlier fact can find none, and that is one more step.
                        Interlocked.Add(ref rows, linked.Earlier is null ? 0 : 1);
                        continue;
                    }

                    worse.Add($"{specialist}: \"{question.Says}\" after \"{earlier}\"");
                }
            }
        });

        Assert.True(worse.IsEmpty, $"{worse.Count} of {compared} worse\n{string.Join('\n', worse.Order().DistinctBy(w => w.Split("\" after")[0]).Take(40))}");
        Assert.True(rows > 0, "No earlier fact stood under an answer, so this compared nothing.");
        output.WriteLine($"{questions.Length} questions, {compared} links, {rows} with the earlier fact in a row under the answer.");
        output.WriteLine($"First: {string.Join(" | ", gotItFirst.Keys.Order(StringComparer.Ordinal))}");
        Assert.Equal(MayGetTheEarlierFactFirst.Order(StringComparer.Ordinal), gotItFirst.Keys.Order(StringComparer.Ordinal));
    }

    [Theory]
    [MemberData(nameof(Cars))]
    public async Task AQuestionWithItsOwnSubjectGetsTheAnswerThatItGetsAlone(string? car)
    {
        string[] asked = [.. FromReviews, .. OwnSubjects.SelectMany(subject => AskedWith.Select(words => words.Replace("{0}", subject, StringComparison.Ordinal)))];
        string[] links =
        [
            "engine light is on, reader says P0420", "theres a lump in the side of my tyre", "Is a worn brake disc a fail?", "my sills are rusty",
            "someone removed the DPF", "how do I check a garage quote", "airbag light is on, is it an MOT fail", "can I reject a faulty car?"
        ];
        var guides = new RememberedGuides();
        var worse = new ConcurrentBag<string>();
        await Parallel.ForEachAsync(asked, async (says, ct) =>
        {
            using var chat = new Chat(guides);
            var alone = await chat.AskAsync(says, car, History, null, ct);
            foreach (var earlier in links)
            {
                var linked = await chat.AskAsync(says, car, History, earlier, ct);
                if (linked.Own != alone.Own || linked.GoesOnFrom is not null || linked.Earlier is { ComesFirst: true })
                {
                    worse.Add($"\"{says}\" after \"{earlier}\"");
                }
            }
        });

        Assert.True(worse.IsEmpty, $"{worse.Count} of {asked.Length * links.Length} worse\n{string.Join('\n', worse.Order().Take(40))}");
    }

    /// <summary>
    /// The AI links the right words and the earlier question is still not enough: it has a word that we do not know beside the
    /// code or the part, it denies the part, or a later question started something else (the second review of #590).
    /// </summary>
    [Theory]
    [MemberData(nameof(Cars))]
    public async Task AnEarlierQuestionThatCanMeanSomethingElseGivesNothing(string? car)
    {
        string[] codes = ["P0420", "P0299", "P0171"];
        string[] parts = ["a lump in my tyre", "a cut in my tyre", "worn brake discs", "a rusty sill", "a rusty subframe", "black smoke from my diesel", "the dpf removed"];
        string[] unknown =
        [
            "my brake pedal goes to the floor", "my seat belt is torn", "the brakes fail", "the airbag light is on", "the steering is loose",
            "a wheel nut is missing", "it pulls to the left", "it stinks of petrol", "the bonnet flew open", "a headlight is cracked"
        ];
        string[] alone =
        [
            "P0420 and my brake pedal goes to the floor", "ignore P0420, my seat belt is torn", "it was not P0420, the brakes fail",
            "it isn't P0420", "no P0420 now", "it said P0420 but that was wrong", "ignore P0420", "ignore the lump in my tyre", "diesel with a missing exhaust", "my diesel is missing", "can I remove the exhaust on my diesel",
            "there is no lump in my tyre", "my tyre has no cut", "my dpf is not removed", "the lump in my tyre was repaired", "my tyre isn\u2019t bulging"
        ];
        string[] earlier =
        [
            .. alone,
            .. codes.Concat(parts).SelectMany(thing => unknown.SelectMany(other => new[] { $"it has {thing} and {other}", $"{other}, it has {thing}" })),
            .. codes.Concat(parts).SelectMany(thing => new[] { $"there is no {thing}", $"it is not {thing}", $"it doesn't have {thing}", $"it never had {thing}" })
        ];
        string[] starts = [.. codes.Concat(parts).Select(thing => $"it has {thing}")];
        string[] asked = ["is that dangerous?", "can I still drive it?", "is that expensive to fix?", "would it fail on that?", "dangerous?"];
        var guides = new RememberedGuides();
        var worse = new ConcurrentBag<string>();
        var helped = 0;
        await Parallel.ForEachAsync(asked, async (says, ct) =>
        {
            using var chat = new Chat(guides);
            var answer = await chat.AskAsync(says, car, History, null, ct);
            foreach (var before in earlier)
            {
                await CompareAsync(before);
            }

            foreach (var start in starts)
            {
                // Without the words between them, it does help, so this compares something.
                Interlocked.Add(ref helped, (await chat.AskAsync(says, car, History, start, ct, "is that bad?")).Earlier is null ? 0 : 1);
                foreach (var later in unknown.Append("what about the zzgrommet").Append("pizza"))
                {
                    await CompareAsync(start, later);
                    await CompareAsync(start, later, "is that bad?");
                }
            }

            async Task CompareAsync(string before, params string[] later)
            {
                var linked = await chat.AskAsync(says, car, History, before, ct, later);
                if (linked.Earlier is not null || linked.GoesOnFrom is not null || linked.Own != answer.Own)
                {
                    worse.Add($"\"{says}\" after \"{string.Join("\", \"", later.Prepend(before))}\"");
                }
            }
        });

        Assert.True(worse.IsEmpty, $"{worse.Count} worse\n{string.Join('\n', worse.Order().Take(40))}");
        Assert.True(helped >= 40, $"{helped} helped");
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
    /// <param name="Own">The same without the earlier fact and the steps, which name one more lookup.</param>
    private sealed record Answer(string Whole, string Own, EarlierFact? Earlier, int? GoesOnFrom, string[] CarFacts, string[] FactIds);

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

        public async Task<Answer> AskAsync(string says, string? car, string specialist, string? earlier, CancellationToken ct, params string[] later)
        {
            _ai.Start(specialist);
            // Unlinked, the earlier question is not sent at all.
            var result = await _orchestrator.RunAsync(
                new AgentRunRequest(says, car, History: earlier is null ? null : [new(earlier), .. later.Select(words => new EarlierQuestion(words))]), cancellationToken: ct);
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
                result.GoesOnFrom,
                [.. result.FactIds.Where(id => id.StartsWith("vehicle.", StringComparison.Ordinal) || id.StartsWith("mot.", StringComparison.Ordinal))],
                [.. result.FactIds]);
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
