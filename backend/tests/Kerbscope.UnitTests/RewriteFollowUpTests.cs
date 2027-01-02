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
        var chat = new Chat(new Ai(Written), isOn: false);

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

    /// <summary>A fault code and a car come only from what the person wrote and opened.</summary>
    [Fact]
    public async Task AFaultCodeThatOnlyTheAiWrote_IsNotLookedUp()
    {
        var chat = new Chat(new Ai("Would a lump in a tyre with fault code P0420 fail the MOT?"));

        var result = await chat.AskAsync(Typed, Earlier);

        Assert.DoesNotContain(result.ToolReceipts, receipt => receipt.ToolName == "lookup_obd_code");
        Assert.DoesNotContain("P0420", JsonSerializer.Serialize(result), StringComparison.Ordinal);
    }

    [Fact]
    public async Task ALetter_KeepsToThePersonsOwnWords()
    {
        var chat = new Chat(new Ai(Written) { Specialist = KerbscopeAgentCatalog.AdvocateLetterDrafterId });

        await chat.AskAsync("write to the garage about that", Earlier);

        Assert.DoesNotContain(Written, chat.Guides.Searched);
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

        public Chat(Ai ai, bool isOn = true)
        {
            Ai = ai;
            var clock = new FixedClock();
            var cars = new MockVehicleDataProvider(clock);
            var (multi, limits, dvla, dvsa) = (new MultiAgentOptions(), new AgentHarnessOptions { RewriteFollowUps = isOn }, new DvlaVesOptions(), new DvsaMotOptions());
            var harness = new KerbscopeAgentHarness(
                limits, new McpOptions(), new UkVehicleDataMcpTools(cars, cars, dvla, dvsa, Guides), new CarVerifierMcpTools(cars, cars, dvla, dvsa, clock),
                [new LoggingAgentRunObserver(new Logger<LoggingAgentRunObserver>(Log))], ai, logger: new Logger<KerbscopeAgentHarness>(Log));
            _orchestrator = new(multi, new SpecialistChooser(multi, limits, ai, logger: new Logger<SpecialistChooser>(Log)), harness);
        }

        public Ai Ai { get; }

        public Guides Guides { get; } = new();

        public List<string> Log { get; } = [];

        public Task<AgentRunResult> AskAsync(string question, string? earlier = null, HelpTopic? topic = null, string? car = null) =>
            _orchestrator.RunAsync(new AgentRunRequest(question, car, Topic: topic, History: earlier is null ? null : [new EarlierQuestion(earlier, RegistrationNumber: car)]));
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
            var search = Raw ?? (written is null ? null : JsonSerializer.Serialize(written));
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
