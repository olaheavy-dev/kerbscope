using System.Runtime.CompilerServices;
using System.Text.Json;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Models;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.Infrastructure.Rag;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Kerbscope.UnitTests;

/// <summary>
/// The AI that sorts a question also writes a follow-up out again, for the search of our guides only (#673). Off by default.
/// What the AI writes here is made up, so these tests say what our code does with it, and not how good it is.
/// </summary>
public sealed class RewriteFollowUpTests
{
    private const string Earlier = "There is a lump in my tyre from a pothole";
    private const string Typed = "would it fail the test on that";
    private const string Written = "Would a tyre with a lump fail the MOT?";

    [Fact]
    public async Task TheSearchGetsTheWrittenOutQuestion()
    {
        var chat = new Chat(new Ai(Written));

        var result = await chat.AskAsync(Typed, Earlier);

        Assert.Equal(Written, chat.Guides.SearchedFirst);
        Assert.Contains("- search:", chat.Ai.Sent[0], StringComparison.Ordinal);
        Assert.Contains("\"required\":[\"follows\",\"specialist\",\"search\"]", chat.Ai.SortingSchema, StringComparison.Ordinal);
        Assert.DoesNotContain(Written, JsonSerializer.Serialize(result), StringComparison.Ordinal);
        Assert.All(chat.Log, line => Assert.DoesNotContain(Written, line, StringComparison.Ordinal));
        // The AI that chooses the facts gets the person's own words.
        Assert.All(chat.Ai.Sent, sent => Assert.DoesNotContain(Written, sent, StringComparison.Ordinal));
    }

    [Fact]
    public void ItIsOff_UnlessASettingSaysOtherwise()
    {
        static bool With(string? value) => AgentHarnessOptions.BindFrom(new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["AgentHarness:RewriteFollowUps"] = value }).Build()).RewriteFollowUps;

        Assert.False(new AgentHarnessOptions().RewriteFollowUps);
        Assert.False(With(null));
        Assert.False(With("perhaps"));
        Assert.True(With("true"));
    }

    [Fact]
    public async Task SwitchedOff_TheAiIsNotAskedForIt_AndOneThatSendsItChangesNothing()
    {
        var chat = new Chat(new Ai(Written) { SendsItUnasked = true }, isOn: false);

        await chat.AskAsync(Typed, Earlier);

        Assert.Equal([Typed], chat.Guides.Searched);
        Assert.DoesNotContain("search", chat.Ai.SortingSchema, StringComparison.Ordinal);
        Assert.DoesNotContain("- search:", chat.Ai.Sent[0], StringComparison.Ordinal);
    }

    /// <summary>There is nothing to write it out from.</summary>
    [Fact]
    public async Task AFirstQuestion_IsAskedAsBefore()
    {
        var (on, off) = (new Chat(new Ai(Written)), new Chat(new Ai(Written), isOn: false));

        await on.AskAsync("is a lump in a tyre a fail");
        await off.AskAsync("is a lump in a tyre a fail");

        Assert.Equal(off.Ai.Sent, on.Ai.Sent);
        Assert.Equal(off.Ai.SortingSchema, on.Ai.SortingSchema);
        Assert.Equal(["is a lump in a tyre a fail"], on.Guides.Searched);
    }

    /// <summary>A button skips the AI that would write it, and a second call for it costs money.</summary>
    [Fact]
    public async Task APressedButton_GetsNone()
    {
        var chat = new Chat(new Ai(Written));

        await chat.AskAsync(Typed, Earlier, HelpTopic.History);

        Assert.Equal([Typed], chat.Guides.Searched);
    }

    [Theory]
    [InlineData("\"\"")]
    [InlineData("\"   \"")]
    [InlineData("null")]
    [InlineData("7")]
    [InlineData("[\"a lump\"]")]
    [InlineData("\"\\ud800 lump\"")]
    [InlineData(null)]
    public async Task ATextThatIsNoSentence_IsNotUsed(string? search)
    {
        var chat = new Chat(new Ai { Raw = search });

        await chat.AskAsync(Typed, Earlier);

        Assert.Equal([Typed], chat.Guides.Searched);
    }

    [Theory]
    [InlineData(300, true)]
    [InlineData(301, false)]
    public async Task ALongText_IsNotUsed(int length, bool isUsed)
    {
        var text = "lump ".PadRight(length, 'a');
        var chat = new Chat(new Ai(text));

        await chat.AskAsync(Typed, Earlier);

        Assert.Equal([isUsed ? text : Typed], chat.Guides.Searched);
    }

    /// <summary>With no link, the AI says that the question stands alone. So it has nothing to add to it.</summary>
    [Theory]
    [InlineData("none")]
    [InlineData("3")]
    [InlineData("x")]
    public async Task WithNoLinkToAnEarlierQuestion_TheTypedOneIsSearched(string follows)
    {
        var chat = new Chat(new Ai(Written) { Follows = follows });

        await chat.AskAsync(Typed, Earlier);

        Assert.Equal([Typed], chat.Guides.Searched);
    }

    /// <summary>The earlier questions lose their plates before the AI sees them. This is for an AI that writes one all the same.</summary>
    [Theory]
    [InlineData("Would YP17 KRI fail the MOT on a lump?")]
    [InlineData("Would YP17KRI fail the MOT on a lump?")]
    [InlineData("Would y p 1 7 k r i fail the MOT on a lump?")]
    [InlineData("Would YP17\nKRI fail the MOT on a lump?")]
    [InlineData("Would LD21 VWI fail the MOT on a lump?")]
    public async Task APlateInTheWrittenOutQuestion_IsTakenOutAgain(string written)
    {
        var chat = new Chat(new Ai(written));

        await chat.AskAsync(Typed, Earlier, car: "YP17 KRI");

        Assert.Equal("Would [registration] fail the MOT on a lump?", chat.Guides.SearchedFirst);
        Assert.All(chat.Guides.Searched, text => Assert.DoesNotContain("KRI", text, StringComparison.OrdinalIgnoreCase));
    }

    [Theory]
    [InlineData("sorry no lump, would it still fail the test on that", Earlier, "Would a tyre with a lump fail the MOT?", false)]
    [InlineData("sorry no lump, would it still fail the test on that", Earlier, "Would a worn tyre with no lump fail the MOT?", true)]
    [InlineData("it isn’t bulging, would it fail the test", Earlier, "Would a bulging tyre fail the MOT?", false)]
    [InlineData("it isn’t bulging, would it fail the test", Earlier, "Would a tyre that is not bulging fail the MOT?", true)]
    [InlineData(Typed, "my tyre is worn but has no lump", "Would a worn tyre with a lump fail the MOT?", false)]
    [InlineData(Typed, "my tyre is worn but has no lump", "Would a worn tyre without a lump fail the MOT?", true)]
    public async Task ADenialStaysADenial(string typed, string earlier, string written, bool isUsed)
    {
        var chat = new Chat(new Ai(written));

        await chat.AskAsync(typed, earlier);

        Assert.Equal(isUsed ? written : typed, chat.Guides.SearchedFirst);
    }

    /// <summary>The AI links one question, and the "no" can stand in another, or after the start that the AI got.</summary>
    [Theory]
    [InlineData("2", "my tyre is worn but has no lump", "is that serious")]
    [InlineData("1", "my tyre has a lump", "sorry, no lump, only worn")]
    [InlineData("1", "LONG my tyre is worn, and the garage had a good look at it, but there is no lump")]
    public async Task ADenialInAnyTurn_StaysADenial(string follows, params string[] earlier)
    {
        var chat = new Chat(new Ai(Written) { Follows = follows });

        await chat.AskManyAsync(Typed, [.. earlier.Select(said => said.Replace("LONG", string.Concat(Enumerable.Repeat("I drove over a hole in the road. ", 8)), StringComparison.Ordinal))]);

        Assert.DoesNotContain(Written, chat.Guides.Searched);
    }

    /// <summary>Each sign that can stand in "isn't", with each verb.</summary>
    [Fact]
    public void ADenialIsSeen_HoweverItIsWritten()
    {
        string[] verbs = ["is", "are", "was", "were", "do", "does", "did", "has", "have", "had", "ca", "could", "wo", "would", "should", "must", "might", "need", "ai"];
        string[] signs = ["'", "\u2018", "\u2019", "\u02BC", "\u2032", "\uFF07", "\u00B4", "`", " ", ""];
        string[] others = ["no lump", "nope, just worn", "nobody found a lump", "it lacks a lump", "never a lump", "there is none", "ignore the lump", "the lump was repaired", "the lump is gone"];
        var said = verbs.SelectMany(_ => signs, (verb, sign) => $"it {verb}n{sign}t a lump").Concat(others);

        Assert.All(said, words => Assert.False(QuestionSubject.KeepsTheDenials(Written, [words, Typed]), words));
    }

    [Theory]
    [InlineData("is that a fail or not", true)]
    [InlineData("is that a fail or not?", true)]
    [InlineData("that's a fail, isn't it?", true)]
    [InlineData("that’s a fail, isn’t it", true)]
    [InlineData("thats a fail, isnt it", true)]
    [InlineData("the lump isn't there", false)]
    [InlineData("why isn't it a fail", false)]
    [InlineData("is it a lump or not a lump", false)]
    // A good text that is refused all the same. The plan names this limit.
    [InlineData("no, a dealer sold it", false)]
    public void AQuestionTag_IsNoDenial(string typed, bool keeps) =>
        Assert.Equal(keeps, QuestionSubject.KeepsTheDenials(Written, [Earlier, typed]));

    [Theory]
    [InlineData("Would a tyre with no lump fail the MOT?", Earlier, false)]
    [InlineData("How is a lump fixed?", "no lump, only worn", false)]
    [InlineData("Is a tyre with a repaired lump a fail?", "the lump was repaired", true)]
    [InlineData("Is a tyre without a lump a fail?", "the lump was repaired", true)]
    public void ATextDeniesOnlyWhatThePersonDoes(string written, string said, bool keeps) =>
        Assert.Equal(keeps, QuestionSubject.KeepsTheDenials(written, [said, Typed]));

    /// <summary>
    /// The AI leaves the lump out. The rule on tread alone would sound like an all clear, so every part of the passage shows.
    /// </summary>
    [Fact]
    public async Task ADangerThatTheAiLeavesOut_StillShows()
    {
        const string written = "Is a car tyre with 2mm tread legal?";
        var (typed, rewritten) = (new Chat(new Ai()), new Chat(new Ai(written)));

        var alone = await typed.AskAsync(written);
        var result = await rewritten.AskAsync("is it legal", "my tyre has 2mm tread and a lump");

        Assert.Equal(written, rewritten.Guides.SearchedFirst);
        Assert.Null(result.Earlier);
        Assert.DoesNotContain(alone.Guides.SelectMany(guide => guide.Words), part => part.Words.Contains("lump", StringComparison.OrdinalIgnoreCase));
        Assert.Contains(result.Guides.SelectMany(guide => guide.Words), part => part.Words.Contains("lump", StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>The general rule for plates does not know this one. It is found only because it is the open car's.</summary>
    [Fact]
    public void ThePlateOfTheOpenCar_IsTakenOutInAnyFormat() => Assert.Equal(
        "Would [registration] fail the MOT on a lump?",
        SpecialistChooser.UsableSearchText("Would 9-QI fail the MOT\u0007on a lump?", new AgentRunRequest(Typed, "9QI")));

    /// <summary>A fault code and a car come only from what the person wrote and opened.</summary>
    [Fact]
    public async Task AFaultCodeThatOnlyTheAiWrote_IsNotLookedUp()
    {
        var chat = new Chat(new Ai("Would a lump in a tyre with fault code P0420 fail the MOT?"));

        var result = await chat.AskAsync(Typed, Earlier);

        Assert.DoesNotContain(result.ToolReceipts, receipt => receipt.ToolName == "lookup_obd_code");
        Assert.DoesNotContain("P0420", JsonSerializer.Serialize(result), StringComparison.Ordinal);
    }

    /// <summary>The letter button skips the AI, so today no letter has such a text. This is the second line of defence.</summary>
    [Fact]
    public async Task ALetter_KeepsToThePersonsOwnWords()
    {
        var chat = new Chat(new Ai());
        const string typed = "Draft a Consumer Rights Act 2015 rejection letter for my car";

        await chat.WriteLetterAsync(new AgentRunRequest(
            typed, DealerLetter: true,
            CraInput: new CraCheckInput(new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 15), SellerType.Dealer, PaymentMethod.PcpFinance)) { SearchText = Written });

        Assert.Equal([typed], chat.Guides.Searched);
    }

    /// <summary>It fails, or cannot choose: nobody guesses, and the person is asked (#123).</summary>
    [Theory]
    [InlineData("unclear")]
    [InlineData("nobody")]
    [InlineData(null)]
    public async Task WhenTheAiCannotChoose_ThePersonIsAsked(string? specialist)
    {
        var chat = new Chat(new Ai(Written) { Specialist = specialist });

        var result = await chat.AskAsync(Typed, Earlier);

        Assert.Equal(AgentRunStatuses.TopicNeeded, result.Status);
        Assert.Empty(chat.Guides.Searched);
    }

    private sealed class Chat
    {
        private readonly KerbscopeMultiAgentOrchestrator _orchestrator;
        private readonly KerbscopeAgentHarness _harness;

        public Chat(Ai ai, bool isOn = true)
        {
            Ai = ai;
            var clock = new FixedClock();
            var cars = new MockVehicleDataProvider(clock);
            var (multi, limits, dvla, dvsa) = (new MultiAgentOptions(), new AgentHarnessOptions { RewriteFollowUps = isOn }, new DvlaVesOptions(), new DvsaMotOptions());
            _harness = new KerbscopeAgentHarness(
                limits, new McpOptions(), new UkVehicleDataMcpTools(cars, cars, dvla, dvsa, Guides), new CarVerifierMcpTools(cars, cars, dvla, dvsa, clock),
                [new LoggingAgentRunObserver(new Logger<LoggingAgentRunObserver>(Log))], ai, logger: new Logger<KerbscopeAgentHarness>(Log));
            _orchestrator = new(multi, new SpecialistChooser(multi, limits, ai, logger: new Logger<SpecialistChooser>(Log)), _harness);
        }

        public Ai Ai { get; }

        public Guides Guides { get; } = new();

        public List<string> Log { get; } = [];

        public Task<AgentRunResult> AskAsync(string question, string? earlier = null, HelpTopic? topic = null, string? car = null) =>
            _orchestrator.RunAsync(new AgentRunRequest(question, car, Topic: topic, History: earlier is null ? null : [new EarlierQuestion(earlier, RegistrationNumber: car)]));

        public Task<AgentRunResult> AskManyAsync(string question, string[] earlier) =>
            _orchestrator.RunAsync(new AgentRunRequest(question, History: [.. earlier.Select(said => new EarlierQuestion(said))]));

        public Task<AgentRunResult> WriteLetterAsync(AgentRunRequest request)
        {
            var writer = KerbscopeAgentCatalog.GetById(KerbscopeAgentCatalog.AdvocateLetterDrafterId);
            return _harness.RunAsync(writer, new AgentHandoff("test", writer.Name, writer.Id, "letter", "test"), request);
        }
    }

    /// <summary>Our real passages, and what they were searched for.</summary>
    private sealed class Guides : IRagKnowledgeStore
    {
        private readonly SeedCorpusKnowledgeStore _real = new(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));

        /// <summary>The answer first, and then the row "About your earlier question" when it has one (#590).</summary>
        public List<string> Searched { get; } = [];

        public string SearchedFirst => Searched[0];

        public int ChunkCount => _real.ChunkCount;

        public Task<IReadOnlyList<RagSearchHit>> SearchAsync(RagSearchRequest request, CancellationToken ct = default)
        {
            Searched.Add(request.Query);
            return _real.SearchAsync(request, ct);
        }
    }

    private sealed class Ai(string? written = null) : IChatClient
    {
        public string? Specialist { get; init; } = KerbscopeAgentCatalog.MotHistoryAnalystId;

        public string Follows { get; init; } = "1";

        /// <summary>JSON in place of the sentence. The reply has no "search" when both are null.</summary>
        public string? Raw { get; init; }

        /// <summary>It sends the sentence also when nobody asked for one. Otherwise it keeps to the schema, as a real AI does.</summary>
        public bool SendsItUnasked { get; init; }

        public List<string> Sent { get; } = [];

        public string SortingSchema { get; private set; } = string.Empty;

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            Sent.Add(string.Join("\n", messages.Select(m => m.Text).Prepend(options!.Instructions)));
            var schema = ((ChatResponseFormatJson)options.ResponseFormat!).Schema!.Value;
            await Task.Yield();
            if (!schema.GetProperty("properties").TryGetProperty("specialist", out _))
            {
                yield return new(ChatRole.Assistant, """{"facts":["source.1"]}""");
                yield break;
            }

            SortingSchema = schema.GetRawText();
            var isAsked = SendsItUnasked || schema.GetProperty("properties").TryGetProperty("search", out _);
            var search = !isAsked ? null : Raw ?? (written is null ? null : JsonSerializer.Serialize(written));
            yield return new(ChatRole.Assistant,
                $$"""{"follows":"{{Follows}}","specialist":{{JsonSerializer.Serialize(Specialist)}}{{(search is null ? "" : $",\"search\":{search}")}}}""");
        }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }

    private sealed class FixedClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(2026, 12, 20, 12, 0, 0, TimeSpan.Zero);
    }

    private sealed class Logger<T>(List<string> lines) : ILogger<T>
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            lines.Add($"{formatter(state, exception)} {exception}");
    }
}
