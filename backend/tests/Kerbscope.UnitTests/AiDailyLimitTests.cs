using System.Net;
using System.Runtime.CompilerServices;
using System.Text;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Interfaces;
using Kerbscope.Infrastructure.Persistence;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;

namespace Kerbscope.UnitTests;

public sealed class AiDailyLimitTests
{
    private const string Haiku45 = "claude-haiku-4-5-20251001";
    private static readonly DateOnly Today = new(2026, 12, 27);

    private sealed class Clock(DateTimeOffset now) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = now;
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class LogBook : ILogger<AiDailyLimit>, ILogger<MeteredChatClient>
    {
        public List<(LogLevel Level, string Text)> Lines { get; } = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            lock (Lines)
            {
                Lines.Add((logLevel, formatter(state, exception)));
            }
        }
    }

    /// <summary>An AI that never leaves this computer.</summary>
    private sealed class FakeAi(UsageDetails? usage = null, Exception? error = null) : IChatClient
    {
        private int _calls;
        public int Calls => _calls;

        public Task<ChatResponse> GetResponseAsync(IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages,
            ChatOptions? options = null,
            [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref _calls);
            await Task.Yield();
            if (error is not null)
            {
                throw error;
            }

            yield return new ChatResponseUpdate(ChatRole.Assistant, "one");
            yield return new ChatResponseUpdate(ChatRole.Assistant, "two");
            if (usage is not null)
            {
                yield return new ChatResponseUpdate(ChatRole.Assistant, [new UsageContent(usage)]);
            }
        }

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }

    private sealed class OneReply(string stream) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(stream, Encoding.UTF8, "text/event-stream")
            });
    }

    private sealed class BrokenStore : IAiSpendStore
    {
        public Task<decimal?> TryAddAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default) =>
            throw new InvalidOperationException("The database is down.");

        public Task<decimal> CorrectAsync(DateOnly day, decimal pounds, CancellationToken ct = default) =>
            throw new InvalidOperationException("The database is down.");
    }

    private readonly InMemoryAiSpendStore _store = new();
    private readonly Clock _clock = new(new DateTimeOffset(2026, 12, 27, 12, 0, 0, TimeSpan.Zero));
    private readonly LogBook _log = new();

    private MeteredChatClient Client(IChatClient ai, decimal limit = 1m, IAiSpendStore? store = null)
    {
        var options = new LlmOptions { DailyLimitPounds = limit };
        return new MeteredChatClient(ai, new AiDailyLimit(store ?? _store, options, _clock, _log), options, _clock, _log);
    }

    private static async Task<string> AskAsync(MeteredChatClient client, string question = "Is it safe?", int mostOut = 256)
    {
        var text = new StringBuilder();
        await foreach (var update in client.GetStreamingResponseAsync(
            [new ChatMessage(ChatRole.User, question)],
            new ChatOptions { ModelId = Haiku45, MaxOutputTokens = mostOut }))
        {
            text.Append(update.Text);
        }

        return text.ToString();
    }

    private Task<decimal> SpentAsync(DateOnly? day = null) => _store.CorrectAsync(day ?? Today, 0m);

    private static UsageDetails Usage(long tokensIn, long tokensOut) => new() { InputTokenCount = tokensIn, OutputTokenCount = tokensOut };

    [Fact]
    public async Task ACallCostsWhatTheServiceCounted_InPounds()
    {
        Assert.Equal("onetwo", await AskAsync(Client(new FakeAi(Usage(2_000, 256)))));

        // $1 for a million tokens in and $5 for a million out, at $1.3158 for £1.
        Assert.Equal((0.002m + 0.00128m) / 1.3158m, await SpentAsync());
    }

    [Fact]
    public async Task AtTheLimit_NoCallIsMade_AndTheLogSaysSoOnceADay()
    {
        var ai = new FakeAi();
        var client = Client(ai, limit: 0.001m);

        await Assert.ThrowsAsync<AiLimitReachedException>(() => AskAsync(client));
        await Assert.ThrowsAsync<AiLimitReachedException>(() => AskAsync(client));

        Assert.Equal(0, ai.Calls);
        Assert.Equal(0m, await SpentAsync());
        Assert.Single(_log.Lines, line => line.Level == LogLevel.Error);
    }

    [Fact]
    public async Task ManyQuestionsAtOnce_NeverPassTheLimit()
    {
        // Without a count from the service, every call keeps the most that it can cost.
        var ai = new FakeAi();
        var client = Client(ai, limit: 0.01m);

        var results = await Task.WhenAll(Enumerable.Range(0, 200).Select(_ => Task.Run(async () =>
        {
            try
            {
                await AskAsync(client);
                return true;
            }
            catch (AiLimitReachedException)
            {
                return false;
            }
        })));

        // Each can cost up to 0.17p, so five fit into 1p.
        Assert.Equal(5, results.Count(made => made));
        Assert.Equal(ai.Calls, results.Count(made => made));
        Assert.InRange(await SpentAsync(), 0.0001m, 0.01m);
    }

    [Fact]
    public async Task TheLimitStartsAgain_AtMidnightInTheUk()
    {
        // In summer the UK is an hour ahead: 22:30 in UTC is 23:30, and 23:30 is the next day.
        _clock.Now = new DateTimeOffset(2026, 7, 1, 22, 30, 0, TimeSpan.Zero);
        var ai = new FakeAi(Usage(1_000, 256));
        var client = Client(ai, limit: 0.0025m);
        await AskAsync(client);
        await Assert.ThrowsAsync<AiLimitReachedException>(() => AskAsync(client));

        _clock.Now = _clock.Now.AddHours(1);
        await AskAsync(client);

        Assert.Equal(2, ai.Calls);
        Assert.True(await SpentAsync(new DateOnly(2026, 7, 1)) > 0);
        Assert.True(await SpentAsync(new DateOnly(2026, 7, 2)) > 0);
    }

    [Fact]
    public async Task AnErrorFromTheService_CostsNothing()
    {
        var refused = new HttpRequestException("busy", null, HttpStatusCode.TooManyRequests);

        await Assert.ThrowsAsync<HttpRequestException>(() => AskAsync(Client(new FakeAi(error: refused))));

        Assert.Equal(0m, await SpentAsync());
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ACallThatStopsHalfway_CountsTheMostThatItCanCost(bool connectionBroke)
    {
        if (connectionBroke)
        {
            await Assert.ThrowsAsync<HttpRequestException>(() => AskAsync(Client(new FakeAi(error: new HttpRequestException("cut off")))));
        }
        else
        {
            // The person closed the page after the first word.
            await foreach (var _ in Client(new FakeAi(Usage(1, 1))).GetStreamingResponseAsync(
                [new ChatMessage(ChatRole.User, "Is it safe?")],
                new ChatOptions { ModelId = Haiku45, MaxOutputTokens = 256 }))
            {
                break;
            }
        }

        // 1,000 tokens to spare, 11 bytes of question, and every token of the answer.
        Assert.Equal((0.001011m + 0.00128m) / 1.3158m, await SpentAsync());
    }

    [Fact]
    public async Task WhenTheTotalCannotBeRead_NoCallIsMade()
    {
        var ai = new FakeAi();

        await Assert.ThrowsAsync<InvalidOperationException>(() => AskAsync(Client(ai, store: new BrokenStore())));

        Assert.Equal(0, ai.Calls);
    }

    [Fact]
    public async Task AVeryLongText_IsNotSent()
    {
        var ai = new FakeAi();

        await Assert.ThrowsAsync<InvalidOperationException>(() => AskAsync(Client(ai), new string('a', 100_000)));

        Assert.Equal(0, ai.Calls);
    }

    [Fact]
    public async Task CloseToTheLimit_TheLogWarnsOnceADay_AndNeverHoldsTheQuestion()
    {
        var client = Client(new FakeAi(Usage(3_000, 256)), limit: 0.006m);

        await AskAsync(client, "a secret question");
        Assert.DoesNotContain(_log.Lines, line => line.Level == LogLevel.Warning);
        await AskAsync(client, "a secret question");

        Assert.Single(_log.Lines, line => line.Level == LogLevel.Warning);
        Assert.DoesNotContain(_log.Lines, line => line.Text.Contains("secret", StringComparison.Ordinal));
    }

    [Fact]
    public void AModelWithNoPrice_StopsTheServer()
    {
        var error = Assert.Throws<InvalidOperationException>(() => new LlmOptions { Model = "claude-new" }.Validate());

        Assert.Contains("claude-new", error.Message, StringComparison.Ordinal);
        new LlmOptions().Validate();
    }

    [Fact]
    public async Task TheRealClient_ReadsTheCount_EvenWhenTheReplyWasCutShort()
    {
        const string stream = """
            data: {"type":"message_start","message":{"usage":{"input_tokens":700,"cache_read_input_tokens":50,"output_tokens":1}}}
            data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"{"}}
            data: {"type":"message_delta","delta":{"stop_reason":"max_tokens"},"usage":{"output_tokens":256}}
            data: {"type":"message_stop"}
            """;
        using var http = new HttpClient(new OneReply(stream));
        using var ai = new AnthropicChatClient(http, new LlmOptions { ApiKey = "test" });

        await Assert.ThrowsAsync<InvalidOperationException>(() => AskAsync(Client(ai)));

        Assert.Equal((0.00075m + 0.00128m) / 1.3158m, await SpentAsync());
    }

    /// <summary>
    /// Needs a real database, so it runs only when KERBSCOPE_TEST_DATABASE names one:
    /// "Host=localhost;Port=...;Username=postgres;Password=...".
    /// </summary>
    [Fact]
    public async Task InPostgres_ManyServersAtOnceNeverPassTheLimit_AndARestartKeepsTheTotal()
    {
        if (Environment.GetEnvironmentVariable("KERBSCOPE_TEST_DATABASE") is not { Length: > 0 } database)
        {
            return;
        }

        var day = DateOnly.FromDayNumber(Random.Shared.Next(1, 700_000));
        await using var first = new PostgresAiSpendStore(database);
        await using var second = new PostgresAiSpendStore(database);
        await first.CorrectAsync(day, 0m);

        var totals = await Task.WhenAll(Enumerable.Range(0, 200).Select(i =>
            (i % 2 == 0 ? first : second).TryAddAsync(day, 0.03m, 1m)));

        Assert.Equal(33, totals.Count(total => total is not null));
        await using var afterRestart = new PostgresAiSpendStore(database);
        Assert.Equal(0.99m, await afterRestart.CorrectAsync(day, 0m));
        Assert.Null(await afterRestart.TryAddAsync(day, 0.03m, 1m));
        Assert.Equal(0.98m, await afterRestart.CorrectAsync(day, -0.01m));
        Assert.Null(await afterRestart.TryAddAsync(day.AddDays(1), 1.01m, 1m));
    }
}
