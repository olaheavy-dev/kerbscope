using System.Text.Json;
using System.Runtime.CompilerServices;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Models;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;
using Xunit.Abstractions;

namespace Kerbscope.UnitTests;

/// <summary>
/// "Is that dangerous?" after a question about P0420 (#590). The earlier fact comes first when nothing answers the new
/// question, and stands closed under the answer when something does.
/// </summary>
public sealed class EarlierFactTests(ITestOutputHelper output)
{
    private const string History = KerbscopeAgentCatalog.MotHistoryAnalystId;
    private const string Rights = KerbscopeAgentCatalog.ConsumerRightsSpecialistId;
    private const string Fiesta = "YP17 KRI";
    private const string Corsa = "MK15 CLI";
    private const string Code = "engine light is on, reader says P0420. what is it";
    private const string Tyre = "theres a lump in the side of my tyre";

    /// <summary>The 11 messages of our 59 whose answer needs the link: Kerbscope.Evals/Data/conversations/whole.json.</summary>
    [Theory]
    [InlineData("is that dangerous", null, Code, "P0420", true)]
    [InlineData("could I drive it home 60 miles like that", null, Code, "P0420", true)]
    [InlineData("is that dangerous", null, Tyre, "MOT 5.2.3", true)]
    [InlineData("would it fail on that", null, Tyre, "MOT 5.2.3", true)]
    [InlineData("mine have a lip on the edge, is that the same thing", null, "how worn can brake discs get before they fail", "MOT 1.1.14", true)]
    [InlineData("is that the turbo", Corsa, "sorry I read it wrong, its P0299", "P0299", false)]
    [InlineData("will it wreck the engine if I leave it", Corsa, "sorry I read it wrong, its P0299", "P0299", false)]
    [InlineData("haha ok. so would I pay anything to drive it there", Fiesta, "is it ok for the clean air zone in Birmingham", "UK-CAZ-EURO", false)]
    [InlineData("is it safe", null, "advert says cat s, what is that", "UK-WRITEOFF-CAT", true)]
    [InlineData("would you buy one", null, "advert says cat s, what is that", "UK-WRITEOFF-CAT", true)]
    [InlineData("would that get an MOT", null, "and the dpf has been taken off", "MOT 8.2.2", true)]
    public async Task EachMessageThatNeedsTheLinkGetsTheEarlierFact(string says, string? car, string earlier, string fact, bool comesFirst)
    {
        var result = await AskAsync(says, car, earlier);

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        var block = result.Earlier!;
        Assert.Equal((1, comesFirst), (block.Number, block.ComesFirst));
        Assert.Equal(fact, block.Citation?.SectionRef ?? block.Title.Replace("Fault code ", "", StringComparison.Ordinal));
        Assert.Equal(block.FactId, block.Citation is null ? "obd.code" : "source.1");
        // No guide that only matched "dangerous" or "MOT" is left, in the sources or in the steps.
        Assert.Empty(result.Citations);
        Assert.Equal(comesFirst, result.Card is null);
        Assert.Equal(1, result.GoesOnFrom);
        if (comesFirst)
        {
            Assert.Equal([block.FactId], result.FactIds);
            Assert.Equal(block.Words, result.Summary);
            Assert.DoesNotContain(result.ToolReceipts, r => r.Summary.Contains("MOT 1.1.14", StringComparison.Ordinal) && fact != "MOT 1.1.14");
        }
        else
        {
            Assert.Equal((await AskAsync(says, car, null)).Card!.Lines.Count, result.Card!.Lines.Count);
            Assert.DoesNotContain(EarlierFact.Label, result.Summary, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task TheWordsAreTheApprovedOnes_AndOnlyAFaultCodeSaysThatThereIsNoAnswer()
    {
        var code = await AskAsync("is that dangerous?", null, Code);
        var guide = await AskAsync("is that dangerous?", null, Tyre);

        Assert.Equal(
            "About your earlier question\nOBD P0420 (SAE J2012 / ISO 15031-6 generic OBD-II DTC): Catalyst System Efficiency Below Threshold (Bank 1).\nKerbscope could not find a checked answer to this question.",
            code.Summary);
        Assert.StartsWith("About your earlier question\nMOT 5.2.3 [OGL-3.0] (", guide.Summary, StringComparison.Ordinal);
        Assert.DoesNotContain("could not find", guide.Summary, StringComparison.Ordinal);
        // The person's words stay on the page: nothing sends them back, so nothing can save them.
        Assert.All([code, guide], result => Assert.DoesNotContain("reader says", JsonSerializer.Serialize(result), StringComparison.Ordinal));
        Assert.All([code, guide], result => Assert.DoesNotContain("lump in the side of my", JsonSerializer.Serialize(result), StringComparison.Ordinal));
    }

    /// <summary>A question with an answer of its own keeps it word for word, and the earlier fact stands under it.</summary>
    [Fact]
    public async Task AGoodAnswerStaysFirst()
    {
        var alone = await AskAsync("is this brake disc worn too much?", null, null);
        var linked = await AskAsync("is this brake disc worn too much?", null, Code);

        Assert.Contains("MOT 1.1.14 [", alone.Summary, StringComparison.Ordinal);
        Assert.Equal((alone.Summary, alone.Citations), (linked.Summary, linked.Citations), Same);
        Assert.Equal(alone.FactIds, linked.FactIds);
        Assert.False(linked.Earlier!.ComesFirst);
        Assert.Null(linked.GoesOnFrom);

        static bool Same((string, IReadOnlyList<RagCitation>) a, (string, IReadOnlyList<RagCitation>) b) =>
            a.Item1 == b.Item1 && a.Item2.SequenceEqual(b.Item2);
    }

    public static TheoryData<string, string?, string, string> NoBlock() => new()
    {
        // The new question names its subject and points at nothing.
        { "what about tyre tread?", null, Code, History },
        // It already shows this fact.
        { "is this brake disc worn too much?", null, "Is a worn brake disc a fail?", History },
        { "is that P0420 bad?", null, Code, History },
        // The page asks for a car, because only its records say.
        { "is it taxed?", null, Code, History },
        { "when is its MOT due?", null, Code, History },
        { "how old is it?", null, Code, History },
        // The earlier question names nothing, has no fact, or has an unknown code.
        { "is that dangerous?", null, "is that bad?", History },
        { "is that dangerous?", null, "best pizza in Leeds", History },
        { "is that dangerous?", null, "What does P9999 mean?", History },
        // The earlier fact is buyer rights law, and nobody said who the seller is.
        { "is that right?", null, "can I reject a faulty car within 30 days of buying it from a dealer?", History },
        { "is that dangerous?", Fiesta, "can I reject a faulty car within 30 days of buying it from a dealer?", History },
        // A form, or the note about private sales, takes the answer's place.
        { "how long do I have?", null, Code, Rights },
        { "is that so for a private seller?", null, Code, Rights },
        { "is that expensive?", null, Code, KerbscopeAgentCatalog.MechanicQuoteAuditorId },
        { "can you do that for me?", null, Code, KerbscopeAgentCatalog.AdvocateLetterDrafterId }
    };

    [Theory]
    [MemberData(nameof(NoBlock))]
    public async Task NothingAboutTheEarlierQuestionShows(string says, string? car, string earlier, string specialist)
    {
        var alone = await AskAsync(says, car, null, specialist);
        var linked = await AskAsync(says, car, earlier, specialist);

        Assert.Null(linked.Earlier);
        Assert.Equal(alone.Status, linked.Status);
        Assert.Equal(alone.Summary, linked.Summary);
        Assert.Equal(alone.Citations, linked.Citations);
    }

    /// <summary>A private sale that the person chose, and a dealer. In neither is there law about the other question.</summary>
    [Theory]
    [InlineData(SellerType.Private)]
    [InlineData(SellerType.Dealer)]
    public async Task NoLawAboutBuyerRightsIsEverInTheBlock(SellerType seller)
    {
        var purchase = new CraCheckInput(new DateOnly(2026, 11, 1), new DateOnly(2026, 11, 10), seller, PaymentMethod.Cash);
        foreach (var earlier in new[] { "can I reject a faulty car within 30 days of buying it from a dealer?", "what does CRA 2015 s.9 say?", "what is section 75?" })
        {
            foreach (var says in new[] { "is that right?", "how long do I have?", "is it safe?" })
            {
                Assert.Null((await AskAsync(says, null, earlier, Rights, request => request with { CraInput = purchase })).Earlier);
            }
        }
    }

    [Fact]
    public async Task AnotherCarAndTheRecallCardGetNoBlock()
    {
        var other = await AskAsync("is that dangerous?", Fiesta, Code, History, request => request with
        {
            History = [new(Code, HelpTopic.History, null, Corsa)]
        });
        var recalls = await AskAsync("is it serious?", Fiesta, Code, History, request => request with { RecallQuestion = true });

        Assert.Null(other.Earlier);
        Assert.Null(recalls.Earlier);
        Assert.True(recalls.ShowsRecallCard);
    }

    /// <summary>The limit on tools is for the new question first.</summary>
    [Fact]
    public async Task WithNoRoomForAnotherLookupTheAnswerStaysAsItIs()
    {
        var full = await AskAsync("is that dangerous?", Fiesta, Code, limits: new AgentHarnessOptions { MaximumToolIterations = 4 });
        var alone = await AskAsync("is that dangerous?", Fiesta, null, limits: new AgentHarnessOptions { MaximumToolIterations = 4 });

        Assert.Null(full.Earlier);
        Assert.Equal(alone.Summary, full.Summary);
        Assert.Equal(alone.Citations, full.Citations);
    }

    /// <summary>
    /// Each question of our sets with a label that names the guides it needs, linked to every one of a few unlike questions. A
    /// guide that is left out was never one that the label needs.
    /// </summary>
    [Fact]
    public async Task NoQuestionLosesAGuideThatItsLabelNeeds()
    {
        var labelled = LabelledQuestions();
        Assert.True(labelled.Count > 50, $"{labelled.Count} labelled questions");
        var lost = new List<string>();
        var kept = 0;
        foreach (var (says, needs) in labelled)
        {
            var alone = (await AskAsync(says, null, null)).Citations.Select(c => c.SectionRef).Intersect(needs).ToArray();
            foreach (var earlier in new[] { Code, Tyre, "Do I have to pay ULEZ?", "advert says cat s, what is that" })
            {
                var linked = await AskAsync(says, null, earlier);
                string[] shown = [.. linked.Citations.Append(linked.Earlier?.Citation).OfType<RagCitation>().Select(c => c.SectionRef)];
                kept += alone.Length;
                lost.AddRange(alone.Except(shown).Select(guide => $"\"{says}\" after \"{earlier}\": {guide}"));
            }
        }

        output.WriteLine($"{labelled.Count} questions, {kept} needed guides, {lost.Count} lost.");
        Assert.True(kept >= 100, $"{kept} needed guides");
        Assert.True(lost.Count == 0, $"{lost.Count} lost\n{string.Join('\n', lost)}");
    }

    private static List<(string Says, string[] Needs)> LabelledQuestions()
    {
        var read = new List<(string, string[])>();
        foreach (var file in Directory.GetFiles(Path.Combine(AppContext.BaseDirectory, "Data"), "*.json", SearchOption.AllDirectories))
        {
            using var json = JsonDocument.Parse(File.ReadAllText(file));
            var items = json.RootElement;
            foreach (var item in items.ValueKind == JsonValueKind.Array ? items.EnumerateArray().ToArray() : [])
            {
                if (item.TryGetProperty("messages", out var messages))
                {
                    read.AddRange(messages.EnumerateArray().Select(m => (m.GetProperty("says").GetString()!, Guides(m))));
                }
                else if (item.TryGetProperty("question", out _))
                {
                    read.Add((item.GetProperty("question").GetString()!, Guides(item)));
                }
            }
        }

        return [.. read.Where(q => q.Item2.Length > 0).DistinctBy(q => q.Item1)];

        // Every text in the label that names a section of our guides, whatever the field is called.
        static string[] Guides(JsonElement label) =>
            [.. label.EnumerateObject().Where(p => p.Name is not ("question" or "says")).SelectMany(p => Texts(p.Value)).Where(Sections.Contains)];

        static IEnumerable<string> Texts(JsonElement value) => value.ValueKind switch
        {
            JsonValueKind.String => [value.GetString()!],
            JsonValueKind.Array => value.EnumerateArray().SelectMany(Texts),
            JsonValueKind.Object => value.EnumerateObject().SelectMany(p => Texts(p.Value)),
            _ => []
        };
    }

    private static readonly HashSet<string> Sections =
    [
        .. Directory.GetFiles(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"), "*.md", SearchOption.AllDirectories)
            .SelectMany(file => MarkdownRagChunker.ParseDocument(File.ReadAllText(file))).Select(guide => guide.SectionRef)
    ];

    private static readonly IRagKnowledgeStore Found = new RememberedGuides();

    private static async Task<AgentRunResult> AskAsync(
        string says, string? car, string? earlier, string specialist = History,
        Func<AgentRunRequest, AgentRunRequest>? with = null, AgentHarnessOptions? limits = null)
    {
        using var ai = new LinkingAi(specialist);
        var cars = new MockVehicleDataProvider();
        var (multi, dvla, dvsa) = (new MultiAgentOptions(), new DvlaVesOptions(), new DvsaMotOptions());
        limits ??= new AgentHarnessOptions();
        var harness = new KerbscopeAgentHarness(
            limits, new McpOptions(), new UkVehicleDataMcpTools(cars, cars, dvla, dvsa, Found),
            new CarVerifierMcpTools(cars, cars, dvla, dvsa), [], ai);
        var request = new AgentRunRequest(says, car, History: earlier is null ? null : [new(earlier, HelpTopic.History, null, car)]);
        return await new KerbscopeMultiAgentOrchestrator(multi, new SpecialistChooser(multi, limits, ai), harness)
            .RunAsync(with?.Invoke(request) ?? request);
    }

    /// <summary>Links the only earlier question each time, and picks no usable fact.</summary>
    private sealed class LinkingAi(string specialist) : IChatClient
    {
        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await Task.CompletedTask;
            yield return new(ChatRole.Assistant, messages.Last().Text.Contains("<question>", StringComparison.Ordinal)
                ? JsonSerializer.Serialize(new { specialist, follows = "1" })
                : """{"facts":["none"]}""");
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
