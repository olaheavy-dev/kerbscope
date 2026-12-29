using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Core.Interfaces;
using Kerbscope.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Kerbscope.AcceptanceTests;

/// <summary>The whole server taking "Was this helpful?" (#281).</summary>
public sealed class AnswerRatingApiTests
{
    private const string Path = "/v1/assistant/ratings";

    private static WebApplicationFactory<Program> Server(Action<IServiceCollection>? services = null, string? keepDays = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.WithRoomForManyRequests();
            builder.UseSetting("ConnectionStrings:kerbscope", string.Empty);
            builder.UseSetting("Llm:ApiKey", string.Empty);
            if (keepDays is not null)
            {
                builder.UseSetting("Ratings:KeepDays", keepDays);
            }

            if (services is not null)
            {
                builder.ConfigureServices(services);
            }
        });

    private static IAnswerRatingStore Store(WebApplicationFactory<Program> server) =>
        server.Services.GetRequiredService<IAnswerRatingStore>();

    private static object Rating(Guid? id = null, bool isHelpful = true, params string[] reasons) => new
    {
        id = id ?? Guid.NewGuid(),
        topic = "mot-history-analyst",
        factIds = new[] { "vehicle.identity", "source.1" },
        isHelpful,
        reasons,
    };

    private static Task<HttpResponseMessage> PostJsonAsync(HttpClient client, string json) =>
        client.PostAsync(Path, new StringContent(json, Encoding.UTF8, "application/json"));

    [Fact]
    public async Task AGoodRatingIsSaved_WithTheUkDayOnly()
    {
        await using var server = Server();
        using var client = server.CreateClient();
        var id = Guid.NewGuid();

        using var response = await client.PostAsJsonAsync(Path, Rating(id, false, "NotAnswered", "Missing", "Missing"));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var saved = Assert.Single(await Store(server).ReadAllAsync());
        Assert.Equal(id, saved.Id);
        Assert.Equal("mot-history-analyst", saved.Topic);
        Assert.Equal(["vehicle.identity", "source.1"], saved.FactIds);
        Assert.False(saved.IsHelpful);
        Assert.Equal([RatingReason.NotAnswered, RatingReason.Missing], saved.Reasons);
        var london = TimeZoneInfo.FindSystemTimeZoneById("Europe/London");
        Assert.Equal(DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, london).DateTime), saved.RatedOn);
    }

    [Fact]
    public async Task TheSameIdTwice_IsOneRow()
    {
        await using var server = Server();
        using var client = server.CreateClient();
        var id = Guid.NewGuid();

        using var no = await client.PostAsJsonAsync(Path, Rating(id, false));
        using var reason = await client.PostAsJsonAsync(Path, Rating(id, false, "LooksWrong"));

        Assert.Equal(HttpStatusCode.NoContent, reason.StatusCode);
        Assert.Equal([RatingReason.LooksWrong], Assert.Single(await Store(server).ReadAllAsync()).Reasons);
    }

    private const string Good = """
        "id":"2b6f0b52-6a3c-4b39-9d0f-6a3f1c2d9b10","topic":"mot-history-analyst","factIds":["vehicle.identity"],"isHelpful":false,"reasons":[]
        """;

    public static TheoryData<string> BadBodies => new()
    {
        Good.Replace("mot-history-analyst", "car-wash-analyst", StringComparison.Ordinal),
        Good.Replace("vehicle.identity", "vehicle.colour", StringComparison.Ordinal),
        Good.Replace("""["vehicle.identity"]""", "null", StringComparison.Ordinal),
        Good.Replace("""["vehicle.identity"]""", "[null]", StringComparison.Ordinal),
        // Thirteen ids, one more than there are.
        Good.Replace("""["vehicle.identity"]""", JsonSerializer.Serialize(Enumerable.Repeat("source.1", 13)), StringComparison.Ordinal),
        Good.Replace("\"reasons\":[]", "\"reasons\":[\"TooLong\"]", StringComparison.Ordinal),
        Good.Replace("\"reasons\":[]", "\"reasons\":[0]", StringComparison.Ordinal),
        Good.Replace("\"reasons\":[]", "\"reasons\":null", StringComparison.Ordinal),
        Good.Replace("\"isHelpful\":false,\"reasons\":[]", "\"isHelpful\":true,\"reasons\":[\"Missing\"]", StringComparison.Ordinal),
        Good.Replace("\"isHelpful\":false,", "", StringComparison.Ordinal),
        Good.Replace("2b6f0b52-6a3c-4b39-9d0f-6a3f1c2d9b10", "00000000-0000-0000-0000-000000000000", StringComparison.Ordinal),
        Good + ",\"question\":\"Why did it fail?\"",
        Good + ",\"answer\":\"Front brake discs worn\"",
        Good + ",\"registrationNumber\":\"YP17KRI\"",
        // Five reasons, one more than there are.
        Good.Replace("\"reasons\":[]", "\"reasons\":[\"Missing\",\"Missing\",\"Missing\",\"Missing\",\"Missing\"]", StringComparison.Ordinal),
    };

    [Theory]
    [MemberData(nameof(BadBodies))]
    public async Task AnythingElseGets400_AndNothingIsSaved(string fields)
    {
        await using var server = Server();
        using var client = server.CreateClient();

        using var response = await PostJsonAsync(client, "{" + fields + "}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(await Store(server).ReadAllAsync());
    }

    [Fact]
    public async Task TheBodyThatTheBadOnesStartFrom_IsGood()
    {
        await using var server = Server();
        using var client = server.CreateClient();

        using var response = await PostJsonAsync(client, "{" + Good + "}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    [Fact]
    public async Task TheRowAndTheLogsAndTheTraces_HoldNoPlateQuestionOrId()
    {
        var logs = new LogLines();
        var traces = new ConcurrentQueue<string>();
        // The listener hears every test that runs at the same time, so it keeps only the traces of these requests.
        var mine = ActivityTraceId.CreateRandom();
        using var listener = new ActivityListener
        {
            ShouldListenTo = _ => true,
            Sample = (ref _) => ActivitySamplingResult.AllDataAndRecorded,
            ActivityStopped = activity =>
            {
                if (activity.TraceId == mine)
                {
                    traces.Enqueue(
                        $"{activity.DisplayName} {string.Join(' ', activity.TagObjects.Select(tag => $"{tag.Key}={tag.Value}"))}");
                }
            },
        };
        ActivitySource.AddActivityListener(listener);
        await using var server = Server(services => services
            .AddSingleton<ILoggerProvider>(logs)
            .AddLogging(logging => logging.SetMinimumLevel(LogLevel.Trace)));
        using var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("traceparent", $"00-{mine}-{ActivitySpanId.CreateRandom()}-01");
        var id = Guid.NewGuid();

        using var good = await client.PostAsJsonAsync(Path, Rating(id));
        using var bad = await PostJsonAsync(client, "{" + Good + ",\"registrationNumber\":\"YP17KRI\",\"question\":\"Why did it fail\"}");

        Assert.Equal(HttpStatusCode.NoContent, good.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.Contains(traces, trace => trace.Contains(Path, StringComparison.Ordinal));
        var seen = string.Join('\n', logs.Lines.Concat(traces));
        Assert.Contains(Path, seen, StringComparison.Ordinal);
        foreach (var secret in new[] { id.ToString(), id.ToString("N"), "2b6f0b52", "YP17KRI", "Why did it fail" })
        {
            Assert.DoesNotContain(secret, seen, StringComparison.OrdinalIgnoreCase);
        }

        Assert.DoesNotContain("YP17KRI", JsonSerializer.Serialize(await Store(server).ReadAllAsync()), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Rating2001_Gets429_AndAReasonStillSaves()
    {
        await using var server = Server();
        using var client = server.CreateClient();
        var id = Guid.NewGuid();
        using (await client.PostAsJsonAsync(Path, Rating(id, false)))
        {
        }

        for (var number = 2; number <= 2_000; number++)
        {
            using var response = await client.PostAsJsonAsync(Path, Rating());
            Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        }

        using var tooMany = await client.PostAsJsonAsync(Path, Rating());
        using var reason = await client.PostAsJsonAsync(Path, Rating(id, false, "Missing"));

        Assert.Equal(HttpStatusCode.TooManyRequests, tooMany.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, reason.StatusCode);
        Assert.Equal(2_000, (await Store(server).ReadAllAsync()).Count);
    }

    [Fact]
    public async Task ADatabaseThatFails_Gets503_AndOnlyTheKindOfErrorIsLogged()
    {
        var logs = new LogLines();
        await using var server = Server(services =>
        {
            services.RemoveAll<IAnswerRatingStore>();
            services.AddSingleton<IAnswerRatingStore, BrokenStore>();
            services.AddSingleton<ILoggerProvider>(logs);
        });
        using var client = server.CreateClient();
        var id = Guid.NewGuid();

        using var response = await client.PostAsJsonAsync(Path, Rating(id));

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        var seen = string.Join('\n', logs.Lines) + await response.Content.ReadAsStringAsync();
        Assert.Contains("TimeoutException", seen, StringComparison.Ordinal);
        Assert.DoesNotContain(BrokenStore.Private, seen, StringComparison.Ordinal);
        Assert.DoesNotContain(id.ToString(), seen, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ASaveThatTakesTooLong_IsCancelled_SoItCannotLandLater()
    {
        var store = new SlowStore();
        await using var server = Server(services =>
        {
            services.RemoveAll<IAnswerRatingStore>();
            services.AddSingleton<IAnswerRatingStore>(store);
        });
        using var client = server.CreateClient();

        using var response = await client.PostAsJsonAsync(Path, Rating());

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        // The store never ends on its own, so only its token can stop it.
        await store.Cancelled.Task.WaitAsync(TimeSpan.FromSeconds(3));
    }

    [Fact]
    public async Task APersonWhoLeavesDuringASave_CancelsIt()
    {
        var store = new SlowStore();
        await using var server = Server(services =>
        {
            services.RemoveAll<IAnswerRatingStore>();
            services.AddSingleton<IAnswerRatingStore>(store);
        });
        // The real web server: the test server runs a request under xUnit's synchronisation context, which
        // puts off what follows the wait, and that hid the fault in the code before this test.
        server.UseRealServer();
        using var client = server.CreateClient();
        using var leave = new CancellationTokenSource();

        var request = client.PostAsJsonAsync(Path, Rating(), leave.Token);
        await store.Called.Task.WaitAsync(TimeSpan.FromSeconds(3));
        await leave.CancelAsync();

        // Well before the save's own 5 seconds, so only the person leaving can have cancelled it.
        await store.Cancelled.Task.WaitAsync(TimeSpan.FromSeconds(3));
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => request);
    }

    /// <summary>With the real web server, because the test server has no limit on a body.</summary>
    [Theory]
    [InlineData(4_096, false, HttpStatusCode.NoContent)]
    [InlineData(4_097, false, HttpStatusCode.RequestEntityTooLarge)]
    [InlineData(4_097, true, HttpStatusCode.RequestEntityTooLarge)]
    public async Task ABodyOver4096BytesIsRefused(int bytes, bool isChunked, HttpStatusCode expected)
    {
        await using var server = Server();
        server.UseRealServer();
        using var client = server.CreateClient();
        var json = "{" + Good.Trim() + "}";
        // Spaces make the body longer and change nothing in it.
        using var content = new StringContent(json + new string(' ', bytes - json.Length), Encoding.UTF8, "application/json");
        using var request = new HttpRequestMessage(HttpMethod.Post, Path) { Content = content };
        // The page's own proxy sends the body in pieces, with no length.
        request.Headers.TransferEncodingChunked = isChunked;

        using var response = await client.SendAsync(request);

        Assert.Equal(expected, response.StatusCode);
    }

    [Theory]
    [InlineData("0")]
    [InlineData("91")]
    public async Task KeepDaysOutside1To90_StopsTheServer(string days)
    {
        await using var server = Server(keepDays: days);

        var error = Assert.Throws<InvalidOperationException>(() => server.CreateClient());

        Assert.Contains("Ratings:KeepDays must be from 1 to 90", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task ALiveServerWithNoDatabase_Gets503()
    {
        await using var server = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => MadeUpCarsTests.AsLive(builder)
            .UseSetting("ConnectionStrings:kerbscope", string.Empty)
            .UseSetting("Llm:ApiKey", string.Empty));
        using var client = server.CreateClient();

        using var response = await client.PostAsJsonAsync(Path, Rating());

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
    }

    [Theory]
    [InlineData(null, 90)]
    [InlineData("7", 7)]
    public async Task OldRowsGo_WhenTheServerStarts_AndOnceADay(string? setting, int keepDays)
    {
        var clock = new DayClock(new DateTimeOffset(2026, 12, 28, 12, 0, 0, TimeSpan.Zero));
        var today = new DateOnly(2026, 12, 28);
        var store = new InMemoryAnswerRatingStore();
        foreach (var age in new[] { keepDays, keepDays - 1 })
        {
            await store.TrySaveAsync(new AnswerRating(Guid.NewGuid(), "mot-history-analyst", [], true, [], today.AddDays(-age)), 10);
        }

        await using var server = Server(
            services =>
            {
                services.RemoveAll<IAnswerRatingStore>();
                services.AddSingleton<IAnswerRatingStore>(store);
                services.RemoveAll<TimeProvider>();
                services.AddSingleton<TimeProvider>(clock);
            },
            setting);
        using var client = server.CreateClient();

        await UntilAsync(async () => (await store.ReadAllAsync()).Count == 1);
        Assert.Equal(today.AddDays(1 - keepDays), Assert.Single(await store.ReadAllAsync()).RatedOn);

        await UntilAsync(() => Task.FromResult(clock.IsWaitingADay));
        clock.PassADay();
        await UntilAsync(async () => (await store.ReadAllAsync()).Count == 0);
    }

    private static async Task UntilAsync(Func<Task<bool>> isTrue)
    {
        for (var tries = 0; !await isTrue(); tries++)
        {
            Assert.True(tries < 500, "It did not happen within 5 seconds.");
            await Task.Delay(10);
        }
    }

    /// <summary>Holds back a wait of one day until the test lets it pass. Other waits are real.</summary>
    private sealed class DayClock(DateTimeOffset start) : TimeProvider
    {
        private DateTimeOffset _now = start;
        private Action? _fire;

        public bool IsWaitingADay => Volatile.Read(ref _fire) is not null;

        public override DateTimeOffset GetUtcNow() => _now;

        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period)
        {
            if (dueTime != TimeSpan.FromHours(24))
            {
                return System.CreateTimer(callback, state, dueTime, period);
            }

            Volatile.Write(ref _fire, () => callback(state));
            return System.CreateTimer(_ => { }, null, Timeout.InfiniteTimeSpan, Timeout.InfiniteTimeSpan);
        }

        public void PassADay()
        {
            _now = _now.AddHours(24);
            Interlocked.Exchange(ref _fire, null)!();
        }
    }

    /// <summary>Its delete fails as the server stops, as a closing database can.</summary>
    private sealed class ClosingStore : IAnswerRatingStore
    {
        public TaskCompletionSource Deleting { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public async Task DeleteUpToAsync(DateOnly day, CancellationToken ct = default)
        {
            var stopped = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            await using var registration = ct.Register(() => stopped.TrySetResult());
            Deleting.TrySetResult();
            await stopped.Task;
            throw new InvalidOperationException("The connection closed.");
        }

        public Task<bool> TrySaveAsync(AnswerRating rating, int mostNewInADay, CancellationToken ct = default) =>
            Task.FromResult(true);

        public Task<IReadOnlyList<AnswerRating>> ReadAllAsync(CancellationToken ct = default) =>
            Task.FromResult<IReadOnlyList<AnswerRating>>([]);
    }

    [Fact]
    public async Task ACleanupThatFailsAsTheServerStops_DoesNotFaultIt()
    {
        var store = new ClosingStore();
        await using var server = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseSetting("ConnectionStrings:kerbscope", string.Empty)
            .ConfigureServices(services =>
            {
                services.RemoveAll<IAnswerRatingStore>();
                services.AddSingleton<IAnswerRatingStore>(store);
            }));
        using var client = server.CreateClient();
        var cleanup = server.Services.GetServices<IHostedService>().OfType<BackgroundService>()
            .Single(service => service.GetType().Name == "OldRatingCleanup");
        await store.Deleting.Task.WaitAsync(TimeSpan.FromSeconds(10));

        await cleanup.StopAsync(CancellationToken.None);

        Assert.False(cleanup.ExecuteTask!.IsFaulted, cleanup.ExecuteTask.Exception?.Message);
    }

    private sealed class SlowStore : IAnswerRatingStore
    {
        public TaskCompletionSource Called { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public TaskCompletionSource Cancelled { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public async Task<bool> TrySaveAsync(AnswerRating rating, int mostNewInADay, CancellationToken ct = default)
        {
            ct.Register(() => Cancelled.TrySetResult());
            Called.TrySetResult();
            // Like a frozen database, it does not react to the token.
            await new TaskCompletionSource().Task;
            return true;
        }

        public Task<IReadOnlyList<AnswerRating>> ReadAllAsync(CancellationToken ct = default) =>
            Task.FromResult<IReadOnlyList<AnswerRating>>([]);

        public Task DeleteUpToAsync(DateOnly day, CancellationToken ct = default) => Task.CompletedTask;
    }

    private sealed class BrokenStore : IAnswerRatingStore
    {
        public const string Private = "private detail of the database";

        public Task<bool> TrySaveAsync(AnswerRating rating, int mostNewInADay, CancellationToken ct = default) =>
            throw new TimeoutException(Private);

        public Task<IReadOnlyList<AnswerRating>> ReadAllAsync(CancellationToken ct = default) =>
            throw new TimeoutException(Private);

        public Task DeleteUpToAsync(DateOnly day, CancellationToken ct = default) => Task.CompletedTask;
    }

    private sealed class LogLines : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Lines { get; } = [];
        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull
        {
            Lines.Enqueue($"scope: {state}");
            return null;
        }

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter) =>
            Lines.Enqueue($"{logLevel}: {formatter(state, exception)} {exception}");

        public void Dispose()
        {
        }
    }
}
