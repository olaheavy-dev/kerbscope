using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Agents.Llm;
using Kerbscope.Api;
using Kerbscope.Core.Interfaces;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;

namespace Kerbscope.AcceptanceTests;

/// <summary>What one visitor may ask for in a short time and in one day (#62). Every car and the AI are made up.</summary>
public sealed class VisitorLimitTests
{
    private const string Header = "X-Kerbscope-Visitor";
    private const string Audit = "/v1/vehicles/audit";
    private const string Run = "/v1/assistant/run";
    private const string Stream = "/v1/assistant/stream";
    private const string Ratings = "/v1/assistant/ratings";

    private const string Busy = "You have asked a lot in a short time. Wait a moment and try again.";
    private const string NoMoreChecks = "You have reached today's limit for car checks. You can check more cars after midnight.";
    private const string NoMoreRatings = "You have reached today's limit for ratings. You can rate more answers after midnight.";

    private static readonly string Ann = new('a', 64);
    private static readonly string Ben = new('b', 64);

    private static readonly object Car = new { registrationNumber = "YP17 KRI" };
    private static readonly object Typed = new { message = "Is this car safe?", registrationNumber = "YP17 KRI" };
    private static readonly object Chosen = new { message = "Is this car safe?", registrationNumber = "YP17 KRI", topic = "History" };

    private sealed class Clock(DateTimeOffset now) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = now;
        public override DateTimeOffset GetUtcNow() => Now;
    }

    /// <summary>Answers as the AI service does. It can hold a reply back until the test lets it go.</summary>
    private sealed class StandInAi : HttpMessageHandler
    {
        private const string Reply = """
            data: {"type":"message_start","message":{"usage":{"input_tokens":900,"output_tokens":1}}}
            data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"{\"specialist\":\"mot-history-analyst\"}"}}
            data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":20}}
            data: {"type":"message_stop"}
            """;

        private int _calls;
        public int Calls => _calls;
        public TaskCompletionSource? Held { get; set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref _calls);
            if (Held is { } held)
            {
                await held.Task.WaitAsync(cancellationToken);
            }

            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(Reply, Encoding.UTF8, "text/event-stream")
            };
        }
    }

    /// <summary>Money for the AI that is there, or is not, as the test says.</summary>
    private sealed class Purse : IAiSpendStore
    {
        public bool IsEmpty { get; set; }

        public Task<bool> TryHoldAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default) =>
            Task.FromResult(!IsEmpty);

        public Task<AiSpend> SettleAsync(DateOnly day, decimal heldPounds, decimal costPounds, CancellationToken ct = default) =>
            Task.FromResult(new AiSpend(0m, 0m));

        public Task<AiSpend> ReadAsync(DateOnly day, CancellationToken ct = default) => Task.FromResult(new AiSpend(0m, 0m));
    }

    private static WebApplicationFactory<Program> Server(
        (string Name, int Value)[] limits, StandInAi? ai = null, TimeProvider? clock = null, IAiSpendStore? purse = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Llm:ApiKey", ai is null ? string.Empty : "test-value")
                .UseSetting("Llm:BaseUrl", "http://localhost:1")
                .UseSetting("ConnectionStrings:kerbscope", string.Empty);
            foreach (var (name, value) in limits)
            {
                builder.UseSetting($"VisitorLimits:{name}", value.ToString(System.Globalization.CultureInfo.InvariantCulture));
            }

            builder.ConfigureServices(services =>
            {
                if (ai is not null)
                {
                    services.AddHttpClient<AnthropicChatClient>().ConfigurePrimaryHttpMessageHandler(() => ai);
                }

                if (clock is not null)
                {
                    services.Replace(ServiceDescriptor.Singleton(clock));
                }

                if (purse is not null)
                {
                    services.Replace(ServiceDescriptor.Singleton(purse));
                }
            });
        });

    private static Task<HttpResponseMessage> SendAsync(HttpClient client, string path, object body, string? visitor = null,
        HttpCompletionOption completion = HttpCompletionOption.ResponseContentRead, CancellationToken ct = default)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, path) { Content = JsonContent.Create(body) };
        if (visitor is not null)
        {
            request.Headers.Add(Header, visitor);
        }

        return client.SendAsync(request, completion, ct);
    }

    private static async Task<HttpStatusCode> StatusAsync(HttpClient client, string path, object body, string? visitor = null)
    {
        using var response = await SendAsync(client, path, body, visitor);
        return response.StatusCode;
    }

    private static object Rating() => new
    {
        id = Guid.NewGuid(),
        topic = "mot-history-analyst",
        factIds = Array.Empty<string>(),
        isHelpful = true,
        reasons = Array.Empty<string>()
    };

    /// <returns>The seconds that Retry-After says.</returns>
    private static async Task<int> AssertRefusedAsync(HttpClient client, string path, object body, string words, string? visitor = null)
    {
        using var response = await SendAsync(client, path, body, visitor);
        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
        var reply = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(words, reply.GetProperty("error").GetString());
        var wait = response.Headers.RetryAfter?.Delta;
        Assert.NotNull(wait);
        Assert.True(wait.Value.TotalSeconds >= 1, "Retry-After must not ask for an immediate retry.");
        return (int)wait.Value.TotalSeconds;
    }

    [Fact]
    public async Task WithNoSettings_TheLimitsAreTheOwners()
    {
        await using var server = new WebApplicationFactory<Program>();

        var limits = server.Services.GetRequiredService<VisitorLimitOptions>();

        Assert.Equal(
            (20, 3, 4, 4, 100, 300, 100, 50_000),
            (limits.Burst, limits.SecondsPerExtra, limits.AtOnce, limits.Waiting, limits.AiQuestionsPerDay,
                limits.CarChecksPerDay, limits.RatingsPerDay, limits.MostVisitors));
    }

    [Theory]
    [InlineData(Audit)]
    [InlineData(Run)]
    [InlineData(Stream)]
    public async Task AfterTheBurst_TheNextCheckOrQuestionWaits(string path)
    {
        await using var server = Server([("Burst", 3), ("SecondsPerExtra", 3_600)]);
        using var client = server.CreateClient();
        var body = path == Audit ? Car : Chosen;

        for (var i = 0; i < 3; i++)
        {
            Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, path, body, Ann));
        }

        await AssertRefusedAsync(client, path, body, Busy, Ann);
        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, path, body, Ben));
    }

    [Fact]
    public async Task ChecksAndQuestions_ShareOneBurst_AndItFillsAgain()
    {
        await using var server = Server([("Burst", 2), ("SecondsPerExtra", 2)]);
        using var client = server.CreateClient();

        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Audit, Car, Ann));
        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Run, Chosen, Ann));
        var wait = await AssertRefusedAsync(client, Stream, Chosen, Busy, Ann);
        Assert.InRange(wait, 1, 2);

        await Task.Delay(TimeSpan.FromSeconds(2.5));
        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Stream, Chosen, Ann));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("not-a-code")]
    [InlineData("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")]
    [InlineData("zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz")]
    public async Task WithoutACode_EverybodySharesOneLimit(string? code)
    {
        await using var server = Server([("CarChecksPerDay", 1)]);
        using var client = server.CreateClient();

        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Audit, Car));
        await AssertRefusedAsync(client, Audit, Car, NoMoreChecks, code);
        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Audit, Car, Ann));
    }

    [Theory]
    // Winter: UK time is UTC.
    [InlineData("2026-12-28T23:59:00Z", 60, "2026-12-29T00:00:00Z")]
    // Summer: the UK day ends an hour before the UTC day.
    [InlineData("2027-06-15T22:59:00Z", 60, "2027-06-15T23:00:00Z")]
    // The clocks go forward during this day, so it has 23 hours.
    [InlineData("2027-03-28T00:00:00Z", 23 * 3_600, "2027-03-28T23:00:00Z")]
    // The clocks go back during this day, so it has 25 hours.
    [InlineData("2027-10-30T23:00:00Z", 25 * 3_600, "2027-11-01T00:00:00Z")]
    public async Task TheDaysCarChecks_StartAgainAtMidnightInTheUk(string now, int seconds, string midnight)
    {
        var clock = new Clock(DateTimeOffset.Parse(now, System.Globalization.CultureInfo.InvariantCulture));
        await using var server = Server([("CarChecksPerDay", 2)], clock: clock);
        using var client = server.CreateClient();

        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Audit, Car, Ann));
        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Audit, Car, Ann));
        Assert.Equal(seconds, await AssertRefusedAsync(client, Audit, Car, NoMoreChecks, Ann));

        clock.Now = DateTimeOffset.Parse(midnight, System.Globalization.CultureInfo.InvariantCulture).AddSeconds(-1);
        await AssertRefusedAsync(client, Audit, Car, NoMoreChecks, Ann);
        clock.Now = clock.Now.AddSeconds(1);
        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Audit, Car, Ann));
    }

    [Fact]
    public async Task ARefusalForTheDay_UsesNoneOfTheBurst()
    {
        await using var server = Server([("CarChecksPerDay", 1), ("Burst", 2), ("SecondsPerExtra", 3_600)]);
        using var client = server.CreateClient();

        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Audit, Car, Ann));
        await AssertRefusedAsync(client, Audit, Car, NoMoreChecks, Ann);
        await AssertRefusedAsync(client, Audit, Car, NoMoreChecks, Ann);
        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Run, Chosen, Ann));
    }

    [Fact]
    public async Task Ratings_HaveTheirOwnDailyLimit_AndNoBurst()
    {
        await using var server = Server([("RatingsPerDay", 3), ("Burst", 1), ("SecondsPerExtra", 3_600)]);
        using var client = server.CreateClient();

        for (var i = 0; i < 3; i++)
        {
            Assert.Equal(HttpStatusCode.NoContent, await StatusAsync(client, Ratings, Rating(), Ann));
        }

        await AssertRefusedAsync(client, Ratings, Rating(), NoMoreRatings, Ann);
        Assert.Equal(HttpStatusCode.NoContent, await StatusAsync(client, Ratings, Rating(), Ben));
        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Audit, Car, Ann));
    }

    [Fact]
    public async Task PastTheMostThatAreCounted_TheQuietestIsForgotten()
    {
        await using var server = Server([("CarChecksPerDay", 2), ("MostVisitors", 5)]);
        using var client = server.CreateClient();
        Task<HttpStatusCode> CheckAsync(int visitor) => StatusAsync(client, Audit, Car, CodeOf(visitor));

        for (var visitor = 1; visitor <= 5; visitor++)
        {
            Assert.Equal(HttpStatusCode.OK, await CheckAsync(visitor));
        }

        // The first one is active again, so the second is now the quietest.
        Assert.Equal(HttpStatusCode.OK, await CheckAsync(1));

        // A sixth visitor has its own full limits.
        Assert.Equal(HttpStatusCode.OK, await CheckAsync(6));
        Assert.Equal(HttpStatusCode.OK, await CheckAsync(6));
        Assert.Equal(HttpStatusCode.TooManyRequests, await CheckAsync(6));

        // The active one kept its count.
        Assert.Equal(HttpStatusCode.TooManyRequests, await CheckAsync(1));

        // The quietest one starts again at zero.
        Assert.Equal(HttpStatusCode.OK, await CheckAsync(2));
        Assert.Equal(HttpStatusCode.OK, await CheckAsync(2));
    }

    [Fact]
    public async Task RequestsWithNoCode_StillShareOneCount_WhenAllPlacesAreTaken()
    {
        await using var server = Server([("CarChecksPerDay", 1), ("MostVisitors", 1)]);
        using var client = server.CreateClient();

        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Audit, Car));
        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Audit, Car, Ann));
        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Audit, Car, Ben));
        await AssertRefusedAsync(client, Audit, Car, NoMoreChecks);
    }

    /// <summary>Starts a streamed answer that the AI never finishes, and returns once it holds its place.</summary>
    private static async Task<HttpResponseMessage> HoldAPlaceAsync(HttpClient client, StandInAi ai, CancellationToken ct = default)
    {
        var calls = ai.Calls;
        var response = await SendAsync(client, Stream, Chosen, Ann, HttpCompletionOption.ResponseHeadersRead, ct);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        await UntilAsync(() => Task.FromResult(ai.Calls > calls));
        return response;
    }

    private static async Task UntilAsync(Func<Task<bool>> isSo)
    {
        using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        while (!await isSo())
        {
            await Task.Delay(20, limit.Token);
        }
    }

    [Fact]
    public async Task AStreamedAnswer_HoldsItsPlaceUntilItEnds()
    {
        using var ai = new StandInAi { Held = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously) };
        await using var server = Server([("AtOnce", 1), ("Waiting", 0)], ai);
        using var client = server.CreateClient();

        using var first = await HoldAPlaceAsync(client, ai);
        await AssertRefusedAsync(client, Audit, Car, Busy, Ann);
        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Audit, Car, Ben));

        ai.Held!.SetResult();
        Assert.Contains("final-result", await first.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        await UntilAsync(async () => await StatusAsync(client, Audit, Car, Ann) == HttpStatusCode.OK);
    }

    [Fact]
    public async Task APersonWhoLeavesAStreamedAnswer_FreesItsPlace()
    {
        using var ai = new StandInAi { Held = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously) };
        await using var server = Server([("AtOnce", 1), ("Waiting", 0)], ai);
        using var client = server.CreateClient();
        using var leaving = new CancellationTokenSource();

        var first = await HoldAPlaceAsync(client, ai, leaving.Token);
        await AssertRefusedAsync(client, Audit, Car, Busy, Ann);
        await leaving.CancelAsync();
        first.Dispose();

        await UntilAsync(async () => await StatusAsync(client, Audit, Car, Ann) == HttpStatusCode.OK);
        Assert.False(ai.Held!.Task.IsCompleted);
    }

    [Fact]
    public async Task OnePlaceCanWait_AndGoesOnWhenThereIsRoom()
    {
        using var ai = new StandInAi { Held = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously) };
        await using var server = Server([("AtOnce", 1), ("Waiting", 1)], ai);
        using var client = server.CreateClient();

        using var first = await HoldAPlaceAsync(client, ai);
        var second = SendAsync(client, Audit, Car, Ann);
        await Task.Delay(300);
        Assert.False(second.IsCompleted);
        await AssertRefusedAsync(client, Audit, Car, Busy, Ann);

        ai.Held!.SetResult();
        using var served = await second.WaitAsync(TimeSpan.FromSeconds(10));
        Assert.Equal(HttpStatusCode.OK, served.StatusCode);
    }

    [Fact]
    public async Task ARequestThatWaitedForAPlace_CountsOnceInTheBurst()
    {
        using var ai = new StandInAi { Held = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously) };
        await using var server = Server([("AtOnce", 1), ("Waiting", 1), ("Burst", 3), ("SecondsPerExtra", 3_600)], ai);
        using var client = server.CreateClient();

        using var first = await HoldAPlaceAsync(client, ai);
        var second = SendAsync(client, Audit, Car, Ann);
        await Task.Delay(300);
        await AssertRefusedAsync(client, Audit, Car, Busy, Ann);
        ai.Held!.SetResult();
        using var served = await second.WaitAsync(TimeSpan.FromSeconds(10));
        Assert.Equal(HttpStatusCode.OK, served.StatusCode);

        Assert.Equal(HttpStatusCode.OK, await StatusAsync(client, Audit, Car, Ann));
        await AssertRefusedAsync(client, Audit, Car, Busy, Ann);
    }

    private static async Task<JsonElement> AskAsync(HttpClient client, object question, string visitor, string path = Run)
    {
        using var response = await SendAsync(client, path, question, visitor);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var text = await response.Content.ReadAsStringAsync();
        if (path == Stream)
        {
            text = text.Split("event: final-result\ndata: ")[1];
        }

        return JsonSerializer.Deserialize<JsonElement>(text);
    }

    private static string StatusOf(JsonElement answer) => answer.GetProperty("status").GetString()!;

    [Theory]
    [InlineData(Run)]
    [InlineData(Stream)]
    public async Task AfterTheDaysAiQuestions_ThePersonChoosesATopic_AndGetsEveryCheckedFact(string path)
    {
        using var ai = new StandInAi();
        await using var server = Server([("AiQuestionsPerDay", 2)], ai);
        using var client = server.CreateClient();

        // One question makes two paid calls here, and counts once.
        await AskAsync(client, Typed, Ann, path);
        await AskAsync(client, Typed, Ann, path);
        Assert.Equal(4, ai.Calls);

        var typed = await AskAsync(client, Typed, Ann, path);
        var chosen = await AskAsync(client, Chosen, Ann, path);

        Assert.Equal(4, ai.Calls);
        Assert.Equal("TopicNeeded", StatusOf(typed));
        Assert.Equal("Completed", StatusOf(chosen));
        Assert.NotEmpty(chosen.GetProperty("summary").GetString()!);
        Assert.Equal("Completed", StatusOf(await AskAsync(client, Typed, Ben, path)));
        Assert.Equal(6, ai.Calls);
    }

    [Fact]
    public async Task AQuestionThatMakesNoPaidCall_IsNotCounted()
    {
        using var ai = new StandInAi();
        var purse = new Purse { IsEmpty = true };
        await using var server = Server([("AiQuestionsPerDay", 1)], ai, purse: purse);
        using var client = server.CreateClient();

        // A letter's words are fixed, and the next two find the daily money limit full.
        await AskAsync(client, new { message = "Write a letter", topic = "Letter" }, Ann);
        await AskAsync(client, Typed, Ann);
        await AskAsync(client, Chosen, Ann);
        Assert.Equal(0, ai.Calls);

        purse.IsEmpty = false;
        await AskAsync(client, Typed, Ann);
        Assert.Equal(2, ai.Calls);
        Assert.Equal("TopicNeeded", StatusOf(await AskAsync(client, Typed, Ann)));
    }

    /// <returns>How many of these requests, sent at the same moment, were not refused.</returns>
    private static async Task<int> AllowedAtOnceAsync(HttpClient client, int count, string path, Func<int, object> body,
        Func<int, string> visitor)
    {
        var statuses = await Task.WhenAll(Enumerable.Range(0, count).Select(i =>
            Task.Run(() => StatusAsync(client, path, body(i), visitor(i)))));
        return statuses.Count(status => status != HttpStatusCode.TooManyRequests);
    }

    private static string CodeOf(int number) => number.ToString("x64", System.Globalization.CultureInfo.InvariantCulture);

    private static (string, int)[] RoomForAll(params (string, int)[] limits) => [("Burst", 10_000), ("AtOnce", 10_000), .. limits];

    [Theory]
    [InlineData(Audit, "CarChecksPerDay")]
    [InlineData(Ratings, "RatingsPerDay")]
    public async Task ManyAtTheSameMoment_NeverPassADaysCount(string path, string limit)
    {
        await using var server = Server(RoomForAll((limit, 20)));
        using var client = server.CreateClient();

        Assert.Equal(20, await AllowedAtOnceAsync(client, 200, path, _ => path == Audit ? Car : Rating(), _ => Ann));
    }

    [Fact]
    public async Task ManyQuestionsAtTheSameMoment_NeverPassTheDaysAiQuestions()
    {
        using var ai = new StandInAi();
        await using var server = Server(RoomForAll(("AiQuestionsPerDay", 5)), ai, purse: new Purse());
        using var client = server.CreateClient();

        await AllowedAtOnceAsync(client, 60, Run, _ => Typed, _ => Ann);

        // Each counted question makes two paid calls.
        Assert.Equal(10, ai.Calls);
    }

    private static VisitorDays Days(int visitors, int aiQuestions = 1) =>
        new(new VisitorLimitOptions { MostVisitors = visitors, AiQuestionsPerDay = aiQuestions }, TimeProvider.System);

    [Fact]
    public void ManyNewVisitorsAtTheSameMoment_NeverPassTheMostThatAreCounted()
    {
        var days = Days(visitors: 100);

        Parallel.For(0, 100_000, new ParallelOptions { MaxDegreeOfParallelism = 16 },
            i => Assert.True(days.TryCount(CodeOf(i), VisitorAction.CarCheck)));

        Assert.Equal(100, days.Counted);
    }

    [Fact]
    public void AQuestionOfAForgottenVisitor_GivesNothingBack()
    {
        var days = Days(visitors: 1);
        var running = days.TryCountAiQuestion(Ann);
        Assert.NotNull(running);

        // Somebody else takes the only place, and then the first one starts again and uses its question.
        Assert.NotNull(days.TryCountAiQuestion(Ben));
        Assert.NotNull(days.TryCountAiQuestion(Ann));
        days.UncountAiQuestion(running);

        Assert.Null(days.TryCountAiQuestion(Ann));
    }

    /// <summary>Keeps every log line, with its values and the scopes around it.</summary>
    private sealed class EveryLog : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Lines { get; } = [];

        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull
        {
            Keep(state);
            return null;
        }

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            Lines.Enqueue($"{formatter(state, exception)} {exception}");
            Keep(state);
        }

        private void Keep(object? state)
        {
            Lines.Enqueue($"{state}");
            if (state is IEnumerable<KeyValuePair<string, object?>> values)
            {
                Lines.Enqueue(string.Join(' ', values.Select(value => $"{value.Key}={value.Value}")));
            }
        }

        public void Dispose()
        {
        }
    }

    [Fact]
    public async Task TheCode_IsInNoLogAndNoTrace()
    {
        const string code = "5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed5eed";
        var logs = new EveryLog();
        var traces = new ConcurrentQueue<string>();
        using var listener = new ActivityListener
        {
            ShouldListenTo = _ => true,
            Sample = (ref _) => ActivitySamplingResult.AllDataAndRecorded,
            ActivityStopped = activity => traces.Enqueue(string.Join(' ',
                activity.TagObjects.Select(tag => $"{tag.Key}={tag.Value}")
                    .Concat(activity.Baggage.Select(item => $"{item.Key}={item.Value}"))
                    .Append(activity.DisplayName)))
        };
        ActivitySource.AddActivityListener(listener);
        await using var server = Server([("CarChecksPerDay", 1), ("RatingsPerDay", 1)]).WithWebHostBuilder(builder => builder
            .UseSetting("Logging:LogLevel:Default", "Trace")
            .UseSetting("Logging:LogLevel:Microsoft.AspNetCore", "Trace")
            .ConfigureLogging(logging => logging.SetMinimumLevel(LogLevel.Trace).AddProvider(logs)));
        using var client = server.CreateClient();

        await StatusAsync(client, Audit, Car, code);
        await AssertRefusedAsync(client, Audit, Car, NoMoreChecks, code);
        await StatusAsync(client, Run, Chosen, code);
        await StatusAsync(client, Stream, Chosen, code);
        await StatusAsync(client, Ratings, Rating(), code);
        await AssertRefusedAsync(client, Ratings, Rating(), NoMoreRatings, code);

        // The most detailed level was really on.
        Assert.Contains(logs.Lines, line => line.Contains("Rate limits exceeded", StringComparison.Ordinal));
        Assert.NotEmpty(traces);
        Assert.DoesNotContain(logs.Lines, line => line.Contains("5eed5eed", StringComparison.Ordinal));
        Assert.DoesNotContain(traces, line => line.Contains("5eed5eed", StringComparison.Ordinal));
    }
}
