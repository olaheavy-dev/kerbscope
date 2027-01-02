using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Core.Interfaces;
using Kerbscope.Infrastructure.Persistence;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging.Abstractions;

namespace Kerbscope.UnitTests;

/// <summary>One record for each AI call, with no field but the ones listed here (#267).</summary>
public sealed class AiCallRecordTests : IDisposable
{
    private const string Secret = "zzsecret MK15CLI";
    private const string Model = "claude-haiku-5-5";

    /// <summary>The whole list of what a record can hold, besides its name and its times.</summary>
    private static readonly string[] Allowed =
    [
        "langfuse.observation.type",
        "langfuse.observation.model.name",
        "langfuse.observation.usage_details",
        "langfuse.observation.cost_details",
        "langfuse.observation.metadata.instructions_version",
        "langfuse.observation.metadata.cost_pounds",
        "langfuse.observation.metadata.result"
    ];

    private readonly AiCallRecords _records = new($"test-{Guid.NewGuid():N}");
    private readonly ConcurrentQueue<Activity> _written = [];
    private readonly ActivityListener _listener;

    public AiCallRecordTests()
    {
        _listener = new ActivityListener
        {
            ShouldListenTo = source => source.Name == _records.SourceName,
            Sample = (ref _) => ActivitySamplingResult.AllDataAndRecorded,
            ActivityStopped = _written.Enqueue
        };
        ActivitySource.AddActivityListener(_listener);
    }

    public void Dispose()
    {
        _listener.Dispose();
        _records.Dispose();
    }

    /// <summary>One made-up AI: a reply, and then perhaps an end that is not a good one.</summary>
    private sealed class MadeUpAi(Exception? end = null, bool hasUsage = true) : IChatClient
    {
        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages,
            ChatOptions? options = null,
            [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await Task.Yield();
            yield return new ChatResponseUpdate(ChatRole.Assistant, "reply " + Secret);
            if (hasUsage)
            {
                yield return new ChatResponseUpdate(
                    ChatRole.Assistant,
                    [new UsageContent(new UsageDetails { InputTokenCount = 900, OutputTokenCount = 20 })]);
            }

            cancellationToken.ThrowIfCancellationRequested();
            if (end is not null)
            {
                throw end;
            }
        }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }

    private sealed class Visitor(bool hasRoom) : IPaidQuestionCount
    {
        public bool TryCount() => hasRoom;

        public void Uncount()
        {
        }
    }

    private sealed class ListeningAi : IChatClient
    {
        public string Instructions { get; private set; } = string.Empty;

        public object? Step { get; private set; }

        public object? Person { get; private set; }

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages,
            ChatOptions? options = null,
            [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await Task.Yield();
            Instructions = options!.Instructions!;
            Step = options.AdditionalProperties?.GetValueOrDefault(AiStep.Property);
            Person = options.AdditionalProperties?.GetValueOrDefault(AiStep.PersonTokenProperty);
            yield return new ChatResponseUpdate(ChatRole.Assistant, """{"specialist":"greeting"}""");
        }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 12, 29, 12, 0, 0, TimeSpan.Zero);

        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class BrokenStore : IAiSpendStore
    {
        public Task<bool> TryHoldAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default) =>
            throw new TimeoutException();

        public Task<AiSpend> SettleAsync(DateOnly day, decimal heldPounds, decimal costPounds, CancellationToken ct = default) =>
            throw new TimeoutException();

        public Task<AiSpend> ReadAsync(DateOnly day, CancellationToken ct = default) => throw new TimeoutException();
    }

    /// <summary>Other calls have set the money aside, and little of it is spent.</summary>
    private sealed class BusyStore : IAiSpendStore
    {
        public Task<bool> TryHoldAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default) =>
            Task.FromResult(false);

        public Task<AiSpend> SettleAsync(DateOnly day, decimal heldPounds, decimal costPounds, CancellationToken ct = default) =>
            Task.FromResult(new AiSpend(0m, 0m));

        public Task<AiSpend> ReadAsync(DateOnly day, CancellationToken ct = default) => Task.FromResult(new AiSpend(0m, 1m));
    }

    private readonly Clock _clock = new();

    private MeteredChatClient Client(
        IChatClient ai, decimal limit = 1m, IPaidQuestionCount? visitor = null, IAiSpendStore? store = null)
    {
        var options = new LlmOptions { ApiKey = "test", DailyLimitPounds = limit };
        var daily = new AiDailyLimit(store ?? new InMemoryAiSpendStore(), options, _clock, NullLogger<AiDailyLimit>.Instance);
        return new MeteredChatClient(
            ai, daily, options, _clock, NullLogger<MeteredChatClient>.Instance, visitor, _records);
    }

    private static ChatOptions Options(AiStep? step = null) => new()
    {
        ModelId = Model,
        AdditionalProperties = new() { [AiStep.Property] = step ?? AiStep.ChooseFacts }
    };

    private static async Task AskAsync(MeteredChatClient client, ChatOptions? options = null, CancellationToken ct = default) =>
        await client.GetResponseAsync([new(ChatRole.User, Secret)], options ?? Options(), ct);

    private Activity Only() => Assert.Single(_written);

    private string? Tag(string name) => (string?)Only().GetTagItem(name);

    private static InvalidOperationException Stopped(string reason)
    {
        var error = new InvalidOperationException("Stopped " + Secret);
        error.Data["stop_reason"] = reason;
        return error;
    }

    private void AssertOnlyAllowed()
    {
        var record = Only();
        Assert.Empty(record.TagObjects.Select(tag => tag.Key).Except(Allowed));
        Assert.Empty(record.Events);
        Assert.Empty(record.Links);
        Assert.Empty(record.Baggage);
        Assert.Null(record.StatusDescription);
        Assert.Equal(default, record.ParentSpanId);
        var all = record.DisplayName + string.Join('|', record.TagObjects.Select(tag => $"{tag.Key}={tag.Value}"));
        Assert.DoesNotContain("zzsecret", all, StringComparison.Ordinal);
        Assert.DoesNotContain("MK15CLI", all, StringComparison.Ordinal);
    }

    [Fact]
    public async Task AnAnsweredCall_HasItsStepModelTokensCostAndTime()
    {
        await AskAsync(Client(new MadeUpAi()));

        AssertOnlyAllowed();
        Assert.Equal("choose-facts", Only().DisplayName);
        Assert.Equal(Allowed.Length, Only().TagObjects.Count());
        Assert.Equal("generation", Tag("langfuse.observation.type"));
        Assert.Equal(Model, Tag("langfuse.observation.model.name"));
        Assert.Equal("""{"input":900,"output":20}""", Tag("langfuse.observation.usage_details"));
        // 900 tokens at $0.10 and 20 at $0.50 for each million.
        Assert.Equal("""{"total":0.0001}""", Tag("langfuse.observation.cost_details"));
        Assert.Equal("0.000076", Tag("langfuse.observation.metadata.cost_pounds"));
        Assert.Equal("1", Tag("langfuse.observation.metadata.instructions_version"));
        Assert.Equal("answered", Tag("langfuse.observation.metadata.result"));
        Assert.True(Only().Duration >= TimeSpan.Zero);
    }

    public static TheoryData<string, string> Ends => new()
    {
        { "refusal", "refused" },
        { "max_tokens", "stopped_early" },
        { "service", "failed" },
        { "broken", "failed" }
    };

    [Theory]
    [MemberData(nameof(Ends))]
    public async Task ACallThatDoesNotEndWell_SaysHowItEnded_AndNothingOfTheError(string end, string result)
    {
        Exception error = end switch
        {
            "service" => new HttpRequestException(Secret, null, HttpStatusCode.InternalServerError),
            "broken" => new InvalidOperationException(Secret),
            _ => Stopped(end)
        };

        await Assert.ThrowsAnyAsync<Exception>(() => AskAsync(Client(new MadeUpAi(error))));

        AssertOnlyAllowed();
        Assert.Equal(result, Tag("langfuse.observation.metadata.result"));
    }

    [Theory]
    [InlineData(false, "timed_out")]
    [InlineData(true, "cancelled")]
    public async Task ACallThatWeStopWaitingFor_IsTimedOut_UnlessThePersonLeft(bool hasLeft, string result)
    {
        using var person = new CancellationTokenSource();
        if (hasLeft)
        {
            await person.CancelAsync();
        }

        var options = Options();
        options.AdditionalProperties![AiStep.PersonTokenProperty] = person.Token;

        await Assert.ThrowsAnyAsync<Exception>(() =>
            AskAsync(Client(new MadeUpAi(new OperationCanceledException(Secret))), options));

        AssertOnlyAllowed();
        Assert.Equal(result, Tag("langfuse.observation.metadata.result"));
    }

    [Fact]
    public async Task AReaderThatStopsEarly_IsRecordedAsCancelled()
    {
        await foreach (var _ in Client(new MadeUpAi()).GetStreamingResponseAsync([new(ChatRole.User, Secret)], Options()))
        {
            break;
        }

        AssertOnlyAllowed();
        Assert.Equal("cancelled", Tag("langfuse.observation.metadata.result"));
    }

    [Theory]
    [InlineData("daily")]
    [InlineData("visitor")]
    [InlineData("broken")]
    [InlineData("busy")]
    public async Task ACallThatIsStopped_IsRecordedOnceInAUkDay(string stop)
    {
        MeteredChatClient ForARequest() => stop switch
        {
            "daily" => Client(new MadeUpAi(), limit: 0m),
            "visitor" => Client(new MadeUpAi(), visitor: new Visitor(hasRoom: false)),
            "broken" => Client(new MadeUpAi(), store: new BrokenStore()),
            _ => Client(new MadeUpAi(), store: new BusyStore())
        };

        // A client is made for each request, so a new one asks each time.
        await Assert.ThrowsAnyAsync<Exception>(() => AskAsync(ForARequest()));
        await Assert.ThrowsAnyAsync<Exception>(() => AskAsync(ForARequest()));
        Assert.Single(_written);

        _clock.Now = _clock.Now.AddDays(1);
        await Assert.ThrowsAnyAsync<Exception>(() => AskAsync(ForARequest()));
        Assert.Equal(2, _written.Count);
    }

    [Fact]
    public async Task ACallWithNoCount_SendsNoTokens_AndTheMostThatItCanCost()
    {
        await Assert.ThrowsAnyAsync<Exception>(() =>
            AskAsync(Client(new MadeUpAi(new InvalidOperationException(), hasUsage: false))));

        AssertOnlyAllowed();
        Assert.Null(Tag("langfuse.observation.usage_details"));
        Assert.NotEqual("""{"total":0}""", Tag("langfuse.observation.cost_details"));
    }

    [Theory]
    [InlineData(true, "daily_limit")]
    [InlineData(false, "visitor_limit")]
    public async Task ACallThatALimitStops_IsRecorded_AndCostsNothing(bool isDaily, string result)
    {
        var client = isDaily
            ? Client(new MadeUpAi(), limit: 0m)
            : Client(new MadeUpAi(), visitor: new Visitor(hasRoom: false));

        await Assert.ThrowsAsync<AiLimitReachedException>(() => AskAsync(client));

        AssertOnlyAllowed();
        Assert.Equal(result, Tag("langfuse.observation.metadata.result"));
        Assert.Null(Tag("langfuse.observation.usage_details"));
        Assert.Equal("""{"total":0}""", Tag("langfuse.observation.cost_details"));
    }

    [Fact]
    public async Task ACallThatABusyMomentStops_IsNotCalledTheDailyLimit()
    {
        await Assert.ThrowsAsync<AiLimitReachedException>(() => AskAsync(Client(new MadeUpAi(), store: new BusyStore())));

        AssertOnlyAllowed();
        Assert.Equal("busy", Tag("langfuse.observation.metadata.result"));
    }

    [Fact]
    public async Task ARecord_HasNoParent_AndLeavesTheRequestsActivityAsItWas()
    {
        using var request = new Activity("a web request").SetIdFormat(ActivityIdFormat.W3C).Start();
        request.AddBaggage("car", Secret);

        await AskAsync(Client(new MadeUpAi()));

        AssertOnlyAllowed();
        Assert.NotEqual(request.TraceId, Only().TraceId);
        Assert.Same(request, Activity.Current);
    }

    [Fact]
    public async Task AStepThatIsNotOnTheList_IsNotNamed()
    {
        var options = Options();
        options.AdditionalProperties![AiStep.Property] = Secret;

        await AskAsync(Client(new MadeUpAi()), options);

        AssertOnlyAllowed();
        Assert.Equal("other", Only().DisplayName);
        Assert.Null(Tag("langfuse.observation.metadata.instructions_version"));
    }

    private static string Hash(string text) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(text)))[..16];

    /// <summary>
    /// A change to an instruction text must change its version, or the records cannot say which text gave which
    /// result. When this fails, raise the version in <see cref="AiStep"/> and put the new version and hash here.
    /// </summary>
    [Fact]
    public async Task EachInstructionText_MatchesItsVersion()
    {
        var ai = new ListeningAi();
        var chooser = new SpecialistChooser(new(), new(), ai, new LlmOptions { ApiKey = "test" });
        using var person = new CancellationTokenSource();
        await chooser.ChooseAsync(new AgentRunRequest("Is it safe?"), person.Token);

        var facts = LlmOptions.FactInstructionsFor(Model, []) + LlmOptions.FactInstructionsFor("claude-haiku-4-5", []);

        Assert.Equal((1, "08C0AD6D09C44E95"), (AiStep.ChooseSpecialist.InstructionsVersion, Hash(ai.Instructions)));
        Assert.Equal((1, "AD3B9E0F2BAAC29E"), (AiStep.ChooseFacts.InstructionsVersion, Hash(facts)));
        // Frozen before the trial's paid run (#674): nobody tunes them after reading which questions went wrong.
        Assert.Equal((2, "9C3271E5DF78AD0B"), (AiStep.LookUp.InstructionsVersion, Hash(LookupAgent.Instructions)));
        Assert.Equal((2, "0BCB5877A8821482"), (AiStep.ReadGuides.InstructionsVersion, Hash(GuideReader.Instructions)));
        Assert.Equal((1, "8BF486F8F8570751"), (AiStep.ReadFoundGuides.InstructionsVersion, Hash(FoundGuideReader.Instructions)));
        Assert.Equal((1, "99FAF0EFF2B4B523"), (AiStep.WriteSearches.InstructionsVersion, Hash(FoundGuideReader.SearchInstructions)));
        // Version 2 has the same words, and asks for ids only in the form and the results of the tools.
        // The AI reads these too: the names, descriptions and inputs of its tools, and the form of its reply.
        var tools = new LookupTools(null!, new(new AgentRunRequest("Is it safe?"), [], MayShowRights: true, MayLookUpCodes: true), new FoundFacts([]), (_, _) => Task.FromResult<string?>(null));
        Assert.Equal("B2AB732847090CF3", Hash(string.Join('\n', tools.All.Cast<AIFunction>().Select(tool => $"{tool.Name}\n{tool.Description}\n{tool.JsonSchema.GetRawText()}"))));
        Assert.Equal("74A11F459B852335", Hash(ChosenFacts.Schema.GetRawText()));
        Assert.Same(AiStep.ChooseSpecialist, ai.Step);

        // With rewriting on, a follow-up has longer instructions and a name of its own.
        var rewriting = new ListeningAi();
        await new SpecialistChooser(new(), new() { RewriteFollowUps = true }, rewriting, new LlmOptions { ApiKey = "test" })
            .ChooseAsync(new AgentRunRequest("Is it safe?", History: [new EarlierQuestion("A lump in my tyre")]), person.Token);
        Assert.Equal((1, "A57FCEC3492D38AE"), (AiStep.ChooseSpecialistAndRewrite.InstructionsVersion, Hash(rewriting.Instructions)));
        Assert.Same(AiStep.ChooseSpecialistAndRewrite, rewriting.Step);

        // The person's own token, and not the one with our time limit.
        Assert.Equal(person.Token, ai.Person);
    }
}
