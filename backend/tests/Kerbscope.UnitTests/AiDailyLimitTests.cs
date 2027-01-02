using System.Net;
using System.Runtime.CompilerServices;
using System.Text;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Verifiers;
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
        public List<(LogLevel Level, string Text, Exception? Exception)> Lines { get; } = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            lock (Lines)
            {
                Lines.Add((logLevel, formatter(state, exception), exception));
            }
        }
    }

    /// <summary>An AI that never leaves this computer.</summary>
    private sealed class FakeAi(UsageDetails? usage = null, Exception? error = null) : IChatClient
    {
        private int _calls;
        public int Calls => _calls;

        public Task<ChatResponse> GetResponseAsync(IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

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
        public Task<bool> TryHoldAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default) =>
            throw new InvalidOperationException("The database is down.");

        public Task<AiSpend> SettleAsync(DateOnly day, decimal heldPounds, decimal costPounds, CancellationToken ct = default) =>
            throw new InvalidOperationException("The database is down.");

        public Task<AiSpend> ReadAsync(DateOnly day, CancellationToken ct = default) =>
            throw new InvalidOperationException("The database is down.");
    }

    /// <summary>A database that ignores the request to stop, and does the work after we gave up.</summary>
    private sealed class FrozenStore(IAiSpendStore inner) : IAiSpendStore
    {
        public TaskCompletionSource Thaw { get; } = new();

        public async Task<bool> TryHoldAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default)
        {
            await Thaw.Task;
            return await inner.TryHoldAsync(day, pounds, limitPounds, CancellationToken.None);
        }

        public Task<AiSpend> SettleAsync(DateOnly day, decimal heldPounds, decimal costPounds, CancellationToken ct = default) =>
            inner.SettleAsync(day, heldPounds, costPounds, ct);

        public Task<AiSpend> ReadAsync(DateOnly day, CancellationToken ct = default) => inner.ReadAsync(day, ct);
    }

    /// <summary>Sets the money aside at the moment that the person leaves.</summary>
    private sealed class AnswersOnCancelStore(IAiSpendStore inner) : IAiSpendStore
    {
        public async Task<bool> TryHoldAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default)
        {
            var left = new TaskCompletionSource();
            await using var _ = ct.Register(left.SetResult);
            await left.Task;
            return await inner.TryHoldAsync(day, pounds, limitPounds, CancellationToken.None);
        }

        public Task<AiSpend> SettleAsync(DateOnly day, decimal heldPounds, decimal costPounds, CancellationToken ct = default) =>
            inner.SettleAsync(day, heldPounds, costPounds, ct);

        public Task<AiSpend> ReadAsync(DateOnly day, CancellationToken ct = default) => inner.ReadAsync(day, ct);
    }

    private sealed class NeverAnswersStore(IAiSpendStore inner) : IAiSpendStore
    {
        public async Task<bool> TryHoldAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default)
        {
            await Task.Delay(Timeout.Infinite, ct);
            return false;
        }

        public Task<AiSpend> SettleAsync(DateOnly day, decimal heldPounds, decimal costPounds, CancellationToken ct = default) =>
            inner.SettleAsync(day, heldPounds, costPounds, ct);

        public Task<AiSpend> ReadAsync(DateOnly day, CancellationToken ct = default) => inner.ReadAsync(day, ct);
    }

    /// <summary>Needs a real database: "Host=localhost;Port=...;Username=postgres;Password=...".</summary>
    private sealed class DatabaseFactAttribute : FactAttribute
    {
        public DatabaseFactAttribute()
        {
            // On GitHub a skip would hide them, so there they run, and fail without a database.
            if (string.IsNullOrEmpty(Database) && Environment.GetEnvironmentVariable("GITHUB_ACTIONS") != "true")
            {
                Skip = "Set KERBSCOPE_TEST_DATABASE to a PostgreSQL database.";
            }
        }
    }

    private static string? Database => Environment.GetEnvironmentVariable("KERBSCOPE_TEST_DATABASE");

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

    /// <summary>Also checks that nothing stays set aside after the calls.</summary>
    private async Task<decimal> SpentAsync(DateOnly? day = null)
    {
        var spend = await _store.ReadAsync(day ?? Today);
        Assert.Equal(0m, spend.Held);
        return spend.Spent;
    }

    private static UsageDetails Usage(long tokensIn, long tokensOut) => new() { InputTokenCount = tokensIn, OutputTokenCount = tokensOut };

    /// <summary>A call that gives no count keeps the most that it can cost, and an agent's instructions are part of that (#487).</summary>
    [Fact]
    public async Task AnAgentsInstructionsCostAsMuchAsTheSameWordsInAMessage()
    {
        var words = new string('é', 4_000);

        var inAMessage = await CostOfAsync([new(ChatRole.System, words), new(ChatRole.User, "Hello")], new());
        var asInstructions = await CostOfAsync([new(ChatRole.User, "Hello")], new() { Instructions = words });
        var without = await CostOfAsync([new(ChatRole.User, "Hello")], new());

        Assert.Equal(inAMessage, asInstructions);
        Assert.True(asInstructions > without);

        static async Task<decimal> CostOfAsync(ChatMessage[] messages, ChatOptions options)
        {
            var (store, llm, log) = (new InMemoryAiSpendStore(), new LlmOptions { ApiKey = "test", DailyLimitPounds = 1m }, new LogBook());
            var client = new MeteredChatClient(new FakeAi(), new AiDailyLimit(store, llm, TimeProvider.System, log), llm, TimeProvider.System, log);
            await client.GetResponseAsync(messages, options);
            return (await store.ReadAsync(JevVerifiers.GetUkToday(TimeProvider.System))).Spent;
        }
    }

    public static TheoryData<string> WordsOutsideTheText => ["tool", "call", "result", "thinking"];

    /// <summary>An agent with tools sends more than text, and all of it is paid for (#674).</summary>
    [Theory]
    [MemberData(nameof(WordsOutsideTheText))]
    public async Task WhatAnAgentSendsForItsTools_IsHeldToo(string where)
    {
        var words = new string('w', 5_000);
        ChatOptions options = new() { ModelId = Haiku45, MaxOutputTokens = 10 };
        List<ChatMessage> messages = [new(ChatRole.User, "Is that safe?")];
        switch (where)
        {
            case "tool":
                options.Tools = [AIFunctionFactory.Create((string code) => code, "lookup_fault_code", words)];
                break;
            case "call":
                messages.Add(new(ChatRole.Assistant, [new FunctionCallContent("1", "search_guides", new Dictionary<string, object?> { ["words"] = words })]));
                break;
            case "result":
                messages.Add(new(ChatRole.Tool, [new FunctionResultContent("1", new { text = words })]));
                break;
            default:
                messages.Add(new(ChatRole.Assistant, [new TextReasoningContent("") { ProtectedData = words }]));
                break;
        }

        var without = await HeldAsync([messages[0]], new() { ModelId = Haiku45, MaxOutputTokens = 10 });
        var with = await HeldAsync(messages, options);

        // A token is never less than one byte, so 5,000 letters hold the price of at least 5,000 tokens.
        Assert.True(with - without >= AiPrice.For(Haiku45).Pounds(5_000, 0, new LlmOptions().DollarsPerPound), $"{without} and {with}");

        // With no count from the service, the cost stays at what was held.
        async Task<decimal> HeldAsync(IReadOnlyList<ChatMessage> sent, ChatOptions sentOptions)
        {
            var store = new InMemoryAiSpendStore();
            await Client(new FakeAi(), store: store).GetResponseAsync(sent, sentOptions);
            return (await store.ReadAsync(Today)).Spent;
        }
    }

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

    [Theory]
    [InlineData(HttpRequestError.NameResolutionError)]
    [InlineData(HttpRequestError.ConnectionError)]
    [InlineData(HttpRequestError.SecureConnectionError)]
    public async Task ACallThatNeverReachedTheService_CostsNothing(HttpRequestError reason)
    {
        var unreachable = new HttpRequestException(reason, "no network");

        await Assert.ThrowsAsync<HttpRequestException>(() => AskAsync(Client(new FakeAi(error: unreachable))));

        Assert.Equal(0m, await SpentAsync());
    }

    [Fact]
    public async Task CallsWithNoCount_AlsoWarnBeforeTheLimit()
    {
        // Each costs 0.174p, so the fifth of six passes 80%.
        var client = Client(new FakeAi(), limit: 0.0105m);
        for (var i = 0; i < 4; i++)
        {
            await AskAsync(client);
        }

        Assert.DoesNotContain(_log.Lines, line => line.Level == LogLevel.Warning);
        await AskAsync(client);

        Assert.Single(_log.Lines, line => line.Level == LogLevel.Warning);
        Assert.DoesNotContain(_log.Lines, line => line.Level == LogLevel.Error);
    }

    [Fact]
    public async Task ABusyMoment_IsNotTheLimit()
    {
        var limit = new AiDailyLimit(_store, new LlmOptions { DailyLimitPounds = 1m }, _clock, _log);
        var first = await limit.HoldAsync(0.9m, CancellationToken.None);
        await Assert.ThrowsAsync<AiLimitReachedException>(() => limit.HoldAsync(0.2m, CancellationToken.None));
        Assert.DoesNotContain(_log.Lines, line => line.Level == LogLevel.Error);
        Assert.Contains("busy", Assert.Single(_log.Lines).Text, StringComparison.Ordinal);

        await limit.SettleAsync(first, 0.9m);
        await Assert.ThrowsAsync<AiLimitReachedException>(() => limit.HoldAsync(0.2m, CancellationToken.None));

        Assert.Contains("£0.90", Assert.Single(_log.Lines, line => line.Level == LogLevel.Error).Text, StringComparison.Ordinal);
    }

    [Fact]
    public async Task ADatabaseThatAnswersTooLate_KeepsNoMoney()
    {
        var ai = new FakeAi();
        var frozen = new FrozenStore(_store);

        await Assert.ThrowsAsync<TimeoutException>(() => AskAsync(Client(ai, store: frozen)));
        frozen.Thaw.SetResult();

        Assert.True(SpinWait.SpinUntil(() => _store.ReadAsync(Today).Result.Held == 0m, TimeSpan.FromSeconds(5)));
        Assert.Equal(0m, await SpentAsync());
        Assert.Equal(0, ai.Calls);
    }

    [Fact]
    public async Task AHoldThatSucceedsAsThePersonLeaves_KeepsNoMoney()
    {
        for (var i = 0; i < 200; i++)
        {
            using var person = new CancellationTokenSource();
            var limit = new AiDailyLimit(new AnswersOnCancelStore(_store), new LlmOptions(), _clock, _log);
            var holding = limit.HoldAsync(0.001m, person.Token);
            await person.CancelAsync();
            try
            {
                await limit.SettleAsync(await holding, 0m);
            }
            catch (OperationCanceledException)
            {
                // Nobody has the hold now, so it must come back by itself.
            }
        }

        Assert.True(SpinWait.SpinUntil(() => _store.ReadAsync(Today).Result.Held == 0m, TimeSpan.FromSeconds(5)));
        Assert.Empty(_log.Lines);
    }

    [Fact]
    public async Task APersonWhoLeavesBeforeTheHold_LeavesNoWarning()
    {
        using var person = new CancellationTokenSource();
        var limit = new AiDailyLimit(new NeverAnswersStore(_store), new LlmOptions(), _clock, _log);
        var holding = limit.HoldAsync(0.001m, person.Token);
        await person.CancelAsync();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => holding);

        await Task.Delay(50);
        Assert.Empty(_log.Lines);
    }

    [DatabaseFact]
    public async Task InPostgres_WithoutItsTable_NoPaidCallIsMade()
    {
        var schema = $"ai_limit_test_{Guid.NewGuid():N}";
        await using var admin = Npgsql.NpgsqlDataSource.Create(Database!);
        await using (var create = admin.CreateCommand($"CREATE SCHEMA {schema}"))
        {
            await create.ExecuteNonQueryAsync();
        }

        try
        {
            await using var store = new PostgresAiSpendStore(
                TestDatabase.In(schema).ConnectionString);
            var ai = new FakeAi();

            // Without a time limit, so a slow computer gives the same reason.
            var error = await Assert.ThrowsAsync<Npgsql.PostgresException>(
                () => store.TryHoldAsync(Today, 0.001m, 1m, CancellationToken.None));
            Assert.Equal(Npgsql.PostgresErrorCodes.UndefinedTable, error.SqlState);

            // The limit waits for at most 2 seconds, so here the reason can also be that the time was over.
            await Assert.ThrowsAnyAsync<Exception>(() => AskAsync(Client(ai, store: store)));
            Assert.Equal(0, ai.Calls);
        }
        finally
        {
            await using var drop = admin.CreateCommand($"DROP SCHEMA {schema} CASCADE");
            await drop.ExecuteNonQueryAsync();
        }
    }

    [DatabaseFact]
    public async Task InPostgres_ManyServersAtOnceNeverPassTheLimit_AndARestartKeepsTheTotal()
    {
        var day = DateOnly.FromDayNumber(Random.Shared.Next(1, 700_000));
        // Its own schema, so a database in use keeps its totals. Two releases make the tables at once.
        var schema = $"ai_limit_test_{Guid.NewGuid():N}";
        await using var admin = Npgsql.NpgsqlDataSource.Create(Database!);
        await using (var create = admin.CreateCommand($"CREATE SCHEMA {schema}"))
        {
            await create.ExecuteNonQueryAsync();
        }

        try
        {
            var inSchema = TestDatabase.In(schema).ConnectionString;
            await Task.WhenAll(DatabaseSchema.MigrateAsync(inSchema), DatabaseSchema.MigrateAsync(inSchema));
            await CheckPostgresAsync(day, inSchema);
        }
        finally
        {
            await using var drop = admin.CreateCommand($"DROP SCHEMA {schema} CASCADE");
            await drop.ExecuteNonQueryAsync();
        }
    }

    private static async Task CheckPostgresAsync(DateOnly day, string database)
    {
        await using var first = new PostgresAiSpendStore(database);
        await using var second = new PostgresAiSpendStore(database);

        var held = await Task.WhenAll(Enumerable.Range(0, 200).Select(i =>
            (i % 2 == 0 ? first : second).TryHoldAsync(day, 0.03m, 1m)));

        Assert.Equal(33, held.Count(isHeld => isHeld));
        await using var afterRestart = new PostgresAiSpendStore(database);
        Assert.Equal(new AiSpend(0m, 0.99m), await afterRestart.ReadAsync(day));
        Assert.False(await afterRestart.TryHoldAsync(day, 0.03m, 1m));
        Assert.Equal(new AiSpend(0.01m, 0.96m), await afterRestart.SettleAsync(day, 0.03m, 0.01m));
        Assert.True(await afterRestart.TryHoldAsync(day, 0.03m, 1m));
        Assert.False(await afterRestart.TryHoldAsync(day.AddDays(1), 1.01m, 1m));
        Assert.Equal(new AiSpend(0m, 0m), await afterRestart.ReadAsync(day.AddDays(1)));
    }

    [Fact]
    public async Task FailedSettlementWarnsWithoutRepeatingTheDatabaseMessage()
    {
        var limit = new AiDailyLimit(new BrokenStore(), new LlmOptions(), _clock, _log);
        await limit.SettleAsync(new AiHold(new DateOnly(2026, 3, 1), 0.5m), 0.1m);
        var warning = Assert.Single(_log.Lines, entry => entry.Level == LogLevel.Warning);
        Assert.Null(warning.Exception);
        Assert.Contains("InvalidOperationException", warning.Text, StringComparison.Ordinal);
        Assert.DoesNotContain("The database is down.", warning.Text, StringComparison.Ordinal);
    }
}
