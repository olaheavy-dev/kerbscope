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

    private const string Turbo = "sorry I read it wrong, its P0299";

    /// <summary>
    /// The 11 messages of our 59 whose answer needs the link: Kerbscope.Evals/Data/conversations/whole.json. Seven get nothing
    /// from it, because a wrong fact costs more than a missing one.
    /// </summary>
    [Theory]
    [InlineData("is that dangerous", null, Code, "P0420", true)]
    [InlineData("could I drive it home 60 miles like that", null, Code, null, false)]
    [InlineData("is that dangerous", null, Tyre, "MOT 5.2.3", true)]
    [InlineData("would it fail on that", null, Tyre, "MOT 5.2.3", false)]
    [InlineData("would that get an MOT", null, "and the dpf has been taken off", "MOT 8.2.2", false)]
    [InlineData("is that the turbo", Corsa, Turbo, null, false)]
    [InlineData("will it wreck the engine if I leave it", Corsa, Turbo, null, false)]
    [InlineData("mine have a lip on the edge, is that the same thing", null, "how worn can brake discs get before they fail", null, false)]
    [InlineData("haha ok. so would I pay anything to drive it there", Fiesta, "is it ok for the clean air zone in Birmingham", null, false)]
    [InlineData("is it safe", null, "advert says cat s, what is that", null, false)]
    [InlineData("would you buy one", null, "advert says cat s, what is that", null, false)]
    public async Task WhatEachMessageThatNeedsTheLinkGets(string says, string? car, string earlier, string? fact, bool comesFirst)
    {
        var alone = await AskAsync(says, car, null);
        var result = await AskAsync(says, car, earlier);

        Assert.Equal(fact, result.Earlier?.Guide?.Citation.SectionRef ?? result.Earlier?.Names);
        Assert.Equal(comesFirst, result.Earlier?.ComesFirst == true);
        Assert.Equal(comesFirst ? 1 : null, result.GoesOnFrom);
        if (comesFirst)
        {
            Assert.Equal([result.Earlier!.FactId], result.FactIds);
            Assert.Equal(result.Earlier.Words, result.Summary);
            // No guide that only matched "dangerous" is left, in the sources or in the steps.
            Assert.Empty(result.Citations);
            Assert.Single(result.ToolReceipts);
        }
        else
        {
            Assert.Equal((alone.Status, alone.Summary), (result.Status, result.Summary));
            Assert.Equal(alone.Citations, result.Citations);
        }
    }

    /// <summary>
    /// With a car open, the earlier fact still comes first. Its warnings stay under it, because "is it safe?" can mean the
    /// car. A clean record that nobody asked for does not.
    /// </summary>
    [Theory]
    [InlineData(Tyre, "source.1")]
    [InlineData(Code, "obd.code")]
    public async Task WithACarOpenItComesFirstToo_AndOnlyTheWarningsStayUnderIt(string earlier, string id)
    {
        var alone = await AskAsync("is that dangerous?", Fiesta, null);
        var result = await AskAsync("is that dangerous?", Fiesta, earlier);

        Assert.True(result.Earlier!.ComesFirst);
        Assert.Contains("vehicle.mileage", alone.FactIds);
        Assert.Equal([id, "mot.defects"], result.FactIds);
        Assert.Equal(["mot.defects"], result.Card!.Lines.Select(line => line.Id));
        Assert.StartsWith(result.Earlier.Words + "\nDVSA", result.Summary, StringComparison.Ordinal);
    }

    [Fact]
    public async Task TheWordsAreTheApprovedOnes()
    {
        var code = await AskAsync("is that dangerous?", null, Code);
        var guide = await AskAsync("is that dangerous?", null, Tyre);
        var cost = await AskAsync("is that expensive to fix?", null, Tyre);

        Assert.Equal(
            "About your earlier question\nOBD P0420 (SAE J2012 / ISO 15031-6 generic OBD-II DTC): Catalyst System Efficiency Below Threshold (Bank 1).\nKerbscope could not find a checked answer to your new question.",
            code.Summary);
        Assert.StartsWith("About your earlier question\nMOT 5.2.3 (", guide.Summary, StringComparison.Ordinal);
        // Only the short words of the part that the question names.
        Assert.Contains("lump", Assert.Single(guide.Earlier!.Guide!.Words).Words, StringComparison.OrdinalIgnoreCase);
        Assert.Equal("Lumps, bulges and tears", guide.Earlier.Guide.Words[0].Title);
        Assert.NotNull(guide.Earlier.Guide.FullText);
        // The rule says what is dangerous, and nothing about a cost.
        Assert.False(guide.Earlier.SaysNoAnswer);
        Assert.True(cost.Earlier!.SaysNoAnswer);
        Assert.Equal(("P0420", "lump"), (code.Earlier!.Names, guide.Earlier.Names));
        // The person's words stay on the page: nothing sends them back, so nothing can save them.
        Assert.All([code, guide], result => Assert.DoesNotContain("reader says", JsonSerializer.Serialize(result), StringComparison.Ordinal));
        Assert.All([code, guide], result => Assert.DoesNotContain("lump in the side of my", JsonSerializer.Serialize(result), StringComparison.Ordinal));
    }

    /// <summary>The earlier question has to name the rule. Where our search puts a guide says nothing: a light finds brake discs.</summary>
    [Theory]
    [InlineData("airbag light is on, is it an MOT fail")]
    [InlineData("my seat belt is torn, is it a fail")]
    [InlineData("is a cracked headlight a fail")]
    [InlineData("there is a tear in my seat")]
    [InlineData("a wire is hanging out")]
    [InlineData("the mirror is missing")]
    [InlineData("my tyre is fine, but the airbag light is on")]
    [InlineData("rust on the exhaust")]
    [InlineData("a bulge in my tyre and worn brake discs")]
    [InlineData("P0420 and a bulge in my tyre")]
    [InlineData("my tyre")]
    [InlineData("how do I check a garage quote")]
    [InlineData("what happens when I end my PCP early")]
    [InlineData("how much is road tax")]
    [InlineData("advert says cat s, what is that")]
    public async Task AnEarlierQuestionThatDoesNotNameTheRuleShowsNothing(string earlier)
    {
        foreach (var car in new[] { null, Fiesta })
        {
            foreach (var says in new[] { "is that dangerous?", "is that right?", "what does that mean?", "is that expensive?" })
            {
                var alone = await AskAsync(says, car, null);
                var linked = await AskAsync(says, car, earlier);

                Assert.Null(linked.Earlier);
                Assert.Null(linked.GoesOnFrom);
                Assert.Equal((alone.Status, alone.Summary), (linked.Status, linked.Summary));
                Assert.Equal(alone.Citations, linked.Citations);
            }
        }
    }

    [Theory]
    [InlineData("is a worn brake disc a fail", "MOT 1.1.14", "brake disc")]
    [InlineData("how worn can brake discs get before they fail", "MOT 1.1.14", "brake discs")]
    [InlineData("my sills are rusty", "MOT 6.1.1", "rusty")]
    [InlineData("my diesel is smoking", "MOT 8.2.2", "smoking")]
    [InlineData("someone removed the DPF", "MOT 8.2.2", "removed")]
    [InlineData("my tyre is bald", "MOT 5.2.3", "bald")]
    public async Task AnEarlierQuestionThatNamesTheRuleShowsIt(string earlier, string rule, string names)
    {
        var result = await AskAsync("is that dangerous?", null, earlier);

        Assert.Equal((rule, names, true), (result.Earlier?.Guide?.Citation.SectionRef, result.Earlier?.Names, result.Earlier?.ComesFirst));
    }

    public static TheoryData<string, string?, string, string> NoBlock() => new()
    {
        // The new question names its subject and points at nothing.
        { "what about tyre tread?", null, Code, History },
        // It already shows this fact.
        { "is this brake disc worn too much?", null, "Is a worn brake disc a fail?", History },
        { "is that P0420 bad?", null, Code, History },
        // Nothing else is there, so the page asks for a car.
        { "is it taxed?", null, Code, History },
        { "is it taxed?", Fiesta, Code, History },
        { "is it stolen?", null, Code, History },
        { "is it stolen?", Fiesta, Code, History },
        { "is this insured?", Fiesta, Code, History },
        { "how many owners has it had?", null, Code, History },
        { "what engine is it?", null, Code, History },
        { "is this insured?", null, Code, History },
        { "can I get my money back for it?", null, Code, History },
        // The earlier question names nothing, has no fact, or has an unknown code.
        { "is that dangerous?", null, "is that bad?", History },
        { "is that dangerous?", null, "best pizza in Leeds", History },
        { "is that dangerous?", null, "What does P9999 mean?", History },
        // Never law.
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
        foreach (var earlier in new[] { "can I reject a faulty car within 30 days of buying it from a dealer?", "what does CRA 2015 s.9 say?", "what is section 75?", "home delivery car broke down", "bought online, changed my mind", "can I hand my PCP car back early?", "the tyre has a lump, can I reject the car within 30 days?" })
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
                string[] shown = [.. linked.Citations.Append(linked.Earlier?.Guide?.Citation).OfType<RagCitation>().Select(c => c.SectionRef)];
                kept += alone.Length;
                lost.AddRange(alone.Except(shown).Select(guide => $"\"{says}\" after \"{earlier}\": {guide}"));
            }
        }

        output.WriteLine($"{labelled.Count} questions, {kept} needed guides, {lost.Count} lost.");
        Assert.True(kept >= 100, $"{kept} needed guides");
        Assert.True(lost.Count == 0, $"{lost.Count} lost\n{string.Join('\n', lost)}");
    }

    [Fact]
    public async Task AWarningAboutALumpStays_WhenTheNewAnswerShowsOnlyTheTread()
    {
        var result = await AskAsync("how much tread does that tyre need?", null, Tyre);

        Assert.DoesNotContain("lump", Assert.Single(Assert.Single(result.Guides).Words).Words, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("lump", Assert.Single(result.Earlier!.Guide!.Words).Words, StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>
    /// "A lump in my tyre", then "how much tread does that tyre need?": both are in one section, and the answer shows only
    /// the part about tread. Each word that names a part, with each word that names another one or the same.
    /// </summary>
    [Fact]
    public async Task TwoPartsOfOneSection_TheEarlierPartIsInTheAnswerOrInTheRow()
    {
        var (inAnswer, inRow) = (0, 0);
        var lost = new List<string>();
        foreach (var (section, thing) in new[] { ("MOT 5.2.3", "tyre"), ("MOT 1.1.14", "brake disc"), ("MOT 6.1.1", "sill"), ("MOT 6.1.1", "subframe"), ("MOT 8.2.2", "diesel"), ("MOT 8.2.2", "dpf") })
        {
            string[] words = [.. Guides.Single(guide => guide.SectionRef == section).ShortParts.SelectMany(part => part.UseFor)];
            foreach (var before in words)
            {
                var earlier = $"my {thing} is {before}";
                if ((await AskAsync("is that dangerous?", null, earlier)).Earlier?.Guide is not { } fact)
                {
                    continue;
                }

                foreach (var now in words)
                {
                    // Only words that we know, or the answer shows every part.
                    var says = $"is that car safe with {now}?";
                    var result = await AskAsync(says, null, earlier);
                    var shown = result.Guides.SelectMany(guide => guide.Words).Select(part => part.Words).ToHashSet();
                    var isInAnswer = fact.Words.All(part => shown.Contains(part.Words));
                    var isInRow = result.Earlier?.Guide?.Words.SequenceEqual(fact.Words) == true;
                    (inAnswer, inRow) = (inAnswer + (isInAnswer ? 1 : 0), inRow + (isInRow ? 1 : 0));
                    if (result.Guides.Count > 0 && isInAnswer == isInRow)
                    {
                        lost.Add($"\"{says}\" after \"{earlier}\": {(isInRow ? "twice" : "nowhere")}");
                    }
                }
            }
        }

        output.WriteLine($"{inAnswer} in the answer, {inRow} in the row, {lost.Count} wrong.");
        Assert.True(inAnswer > 20 && inRow > 20, $"{inAnswer} in the answer, {inRow} in the row");
        Assert.True(lost.Count == 0, $"{lost.Count} wrong\n{string.Join('\n', lost.Take(20))}");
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
                    read.AddRange(messages.EnumerateArray().Select(m => (m.GetProperty("says").GetString()!, Needed(m))));
                }
                else if (item.TryGetProperty("question", out _))
                {
                    read.Add((item.GetProperty("question").GetString()!, Needed(item)));
                }
            }
        }

        return [.. read.Where(q => q.Item2.Length > 0).DistinctBy(q => q.Item1)];

        // Every text in the label that names a section of our guides, whatever the field is called.
        static string[] Needed(JsonElement label) =>
            [.. label.EnumerateObject().Where(p => p.Name is not ("question" or "says")).SelectMany(p => Texts(p.Value)).Where(Sections.Contains)];

        static IEnumerable<string> Texts(JsonElement value) => value.ValueKind switch
        {
            JsonValueKind.String => [value.GetString()!],
            JsonValueKind.Array => value.EnumerateArray().SelectMany(Texts),
            JsonValueKind.Object => value.EnumerateObject().SelectMany(p => Texts(p.Value)),
            _ => []
        };
    }

    private static readonly RagDocumentChunk[] Guides =
    [
        .. Directory.GetFiles(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"), "*.md", SearchOption.AllDirectories)
            .SelectMany(file => MarkdownRagChunker.ParseDocument(File.ReadAllText(file)))
    ];

    private static readonly HashSet<string> Sections = [.. Guides.Select(guide => guide.SectionRef)];

    private static readonly IRagKnowledgeStore Found = new RememberedGuides();

    /// <summary>It was asked and paid for before, and its rule is known by its number (#671).</summary>
    [Fact]
    public async Task TheEarlierQuestion_IsNotSentToTheSearchThatCostsMoney()
    {
        var paid = new PaidSearch();

        var result = await AskAsync("would it fail on that", null, Tyre, paid: paid);

        Assert.Equal("MOT 5.2.3", result.Earlier?.Guide?.Citation.SectionRef);
        Assert.DoesNotContain(paid.Sent, question => question.Contains("tyre", StringComparison.Ordinal));
    }

    private sealed class PaidSearch : IGuideSearch
    {
        public List<string> Sent { get; } = [];

        public Task<IReadOnlyList<RagSearchHit>> SearchAsync(string question, string withoutPlate, int topK, CancellationToken ct)
        {
            Sent.Add(question);
            return Found.SearchAsync(new RagSearchRequest(question, TopK: topK), ct);
        }
    }

    private static async Task<AgentRunResult> AskAsync(
        string says, string? car, string? earlier, string specialist = History,
        Func<AgentRunRequest, AgentRunRequest>? with = null, AgentHarnessOptions? limits = null, IGuideSearch? paid = null)
    {
        using var ai = new LinkingAi(specialist);
        var cars = new MockVehicleDataProvider();
        var (multi, dvla, dvsa) = (new MultiAgentOptions(), new DvlaVesOptions(), new DvsaMotOptions());
        limits ??= new AgentHarnessOptions();
        var harness = new KerbscopeAgentHarness(
            limits, new McpOptions(), new UkVehicleDataMcpTools(cars, cars, dvla, dvsa, Found, guideSearch: paid),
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
