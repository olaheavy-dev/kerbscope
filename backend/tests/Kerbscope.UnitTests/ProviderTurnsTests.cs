using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Infrastructure.GovUk;
using Microsoft.Extensions.Logging;

namespace Kerbscope.UnitTests;

public sealed class ProviderTurnsTests
{
    private sealed class Clock : TimeProvider
    {
        private TimeSpan _passed;
        private readonly DateTimeOffset _start = new(2026, 12, 26, 9, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => _start + _passed;
        public override long GetTimestamp() => _passed.Ticks;
        public override long TimestampFrequency => TimeSpan.TicksPerSecond;
        public void Advance(TimeSpan time) => _passed += time;
    }

    private sealed class TurnLog : ILogger<ProviderTurns>
    {
        public List<string> Lines { get; } = [];
        public IDisposable? BeginScope<TState>(TState state)
            where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            Lines.Add(formatter(state, exception));
    }

    private static Task<HttpResponseMessage> Ok() => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK));

    private static Func<Task<HttpResponseMessage>> SlowDown(int? seconds) => () =>
    {
        var response = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
        response.Headers.RetryAfter = seconds is { } wait ? new(TimeSpan.FromSeconds(wait)) : null;
        return Task.FromResult(response);
    };

    [Fact]
    public async Task ASlowConnection_NeverLetsMoreThanTheLimitArriveWithinASecond()
    {
        var arrived = new ConcurrentQueue<long>();
        var requests = 0;
        var turns = new ProviderTurns("DVLA", 2);

        await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => turns.SendAsync(
            async () =>
            {
                // The first two also have to connect.
                await Task.Delay(Interlocked.Increment(ref requests) <= 2 ? 400 : 0);
                arrived.Enqueue(Stopwatch.GetTimestamp());
                return new HttpResponseMessage(HttpStatusCode.OK);
            },
            CancellationToken.None)));

        var times = arrived.Order().ToList();
        Assert.Equal(6, times.Count);
        for (var i = 2; i < times.Count; i++)
        {
            Assert.True(Stopwatch.GetElapsedTime(times[i - 2], times[i]) >= TimeSpan.FromSeconds(1));
        }
    }

    [Fact]
    public async Task ALongLine_IsRefusedAtOnce()
    {
        var turns = new ProviderTurns("DVLA", 2);
        var answer = new TaskCompletionSource<HttpResponseMessage>();
        using var leave = new CancellationTokenSource();
        var sent = Enumerable.Range(0, 2).Select(_ => turns.SendAsync(() => answer.Task, CancellationToken.None)).ToList();
        var waiting = Enumerable.Range(0, 6).Select(_ => turns.SendAsync(Ok, leave.Token)).ToList();

        var refused = turns.SendAsync(Ok, CancellationToken.None);

        Assert.True(refused.IsCompleted);
        var error = await Assert.ThrowsAsync<ProviderException>(() => refused);
        Assert.Equal(ProviderFailure.Busy, error.Failure);
        Assert.Equal(ProviderTurns.LongestWait, error.RetryAfter);
        await leave.CancelAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => Task.WhenAll(waiting));

        // The people who left freed their places.
        var next = turns.SendAsync(Ok, CancellationToken.None);
        Assert.False(next.IsCompleted);
        answer.SetResult(new HttpResponseMessage(HttpStatusCode.OK));
        await Task.WhenAll([.. sent, next]);
    }

    [Theory]
    [InlineData(90, 90)]
    [InlineData(0, 60)]
    [InlineData(-1, 60)]
    public async Task RetryDate_UsesTheSharedClock(int offset, int expected)
    {
        var clock = new Clock();
        var turns = new ProviderTurns("DVLA", 3, clock);
        using var response = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
        response.Headers.RetryAfter = new(clock.GetUtcNow().AddSeconds(offset));
        await turns.SendAsync(() => Task.FromResult(response), CancellationToken.None);

        var error = await Assert.ThrowsAsync<ProviderException>(() => turns.SendAsync(Ok, CancellationToken.None));
        Assert.Equal(TimeSpan.FromSeconds(expected), error.RetryAfter);
    }

    [Theory]
    [InlineData(30, 30)]
    [InlineData(null, 60)]
    public async Task SlowDown_StopsEveryoneForTheTimeItGives_OrAMinute(int? asked, int expected)
    {
        var clock = new Clock();
        var turns = new ProviderTurns("DVLA", 3, clock);
        await turns.SendAsync(SlowDown(asked), CancellationToken.None);

        var error = await Assert.ThrowsAsync<ProviderException>(() => turns.SendAsync(Ok, CancellationToken.None));
        Assert.Equal(ProviderFailure.RateLimited, error.Failure);
        Assert.Equal(TimeSpan.FromSeconds(expected), error.RetryAfter);

        clock.Advance(TimeSpan.FromSeconds(expected));
        await turns.SendAsync(Ok, CancellationToken.None);
    }

    [Fact]
    public async Task SlowDown_ShorterThanTheLastOne_ChangesNothing_AndPeopleWhoWaitStopToo()
    {
        var turns = new ProviderTurns("DVLA", 2);
        var first = new TaskCompletionSource<HttpResponseMessage>();
        var second = new TaskCompletionSource<HttpResponseMessage>();
        var sent = new[] { turns.SendAsync(() => first.Task, CancellationToken.None), turns.SendAsync(() => second.Task, CancellationToken.None) };
        var waiting = turns.SendAsync(() => throw new InvalidOperationException("This must not be sent."), CancellationToken.None);

        first.SetResult(await SlowDown(30)());
        second.SetResult(await SlowDown(1)());
        await Task.WhenAll(sent);

        var error = await Assert.ThrowsAsync<ProviderException>(() => waiting);
        Assert.Equal(ProviderFailure.RateLimited, error.Failure);
        Assert.InRange(error.RetryAfter!.Value.TotalSeconds, 20, 30);
    }

    [Fact]
    public async Task TheLog_SaysWhatPeopleAskedFor_AndWhatWasSent()
    {
        var clock = new Clock();
        var log = new TurnLog();
        var turns = new ProviderTurns("DVLA", 3, clock, log);
        await turns.SendAsync(Ok, CancellationToken.None);
        await turns.SendAsync(SlowDown(30), CancellationToken.None);
        for (var i = 0; i < 4; i++)
        {
            await Assert.ThrowsAsync<ProviderException>(() => turns.SendAsync(Ok, CancellationToken.None));
        }

        clock.Advance(TimeSpan.FromHours(1));
        await turns.SendAsync(Ok, CancellationToken.None);
        Assert.Equal(
            ["DVLA told us to slow down. No requests for 30 seconds.",
             "DVLA requests on 2026-12-26: 2 sent, 6 asked for in the busiest second (the limit is 3), 0 waited, 4 refused."],
            log.Lines);

        clock.Advance(TimeSpan.FromHours(24));
        await Task.Delay(ProviderTurns.Rest * 1.5);
        await turns.SendAsync(Ok, CancellationToken.None);
        Assert.StartsWith("DVLA requests on 2026-12-26: 3 sent", log.Lines[2], StringComparison.Ordinal);

        turns.Dispose();
        Assert.StartsWith("DVLA requests on 2026-12-27: 1 sent, 1 asked for", log.Lines[3], StringComparison.Ordinal);
    }

    private sealed class SlowDvla : IDvlaVesClient
    {
        public int Requests;
        public TaskCompletionSource<DvlaVehicleRecord?> Answer { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default)
        {
            Interlocked.Increment(ref Requests);
            return Answer.Task.WaitAsync(ct);
        }
    }

    [Fact]
    public async Task TheSamePlateTwiceAtOnce_MakesOneRequest_EvenWhenTheFirstPersonLeaves()
    {
        var dvla = new SlowDvla();
        using var cache = new InMemoryVehicleResponseCache();
        var shared = new SharedLookups<DvlaVehicleRecord>();
        using var leave = new CancellationTokenSource();
        var first = new CachingDvlaVesClient(dvla, cache, null, shared).LookupVehicleAsync("YP17KRI", leave.Token);
        var second = new CachingDvlaVesClient(dvla, cache, null, shared).LookupVehicleAsync("yp17 kri", CancellationToken.None);

        await leave.CancelAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => first);
        dvla.Answer.SetResult(new DvlaVehicleRecord("YP17KRI", "FORD", "FIESTA", 2017, "BLUE", "PETROL", 1, 1, "EURO 6", "Taxed", "Valid", "hatchback"));

        Assert.Equal("FORD", (await second)!.Make);
        Assert.Equal(1, dvla.Requests);
    }

    [Fact]
    public async Task AFailedLookup_IsNotKept()
    {
        var calls = 0;
        var shared = new SharedLookups<string>();
        Task<string?> Read() => ++calls == 1 ? throw new ProviderException("DVLA", ProviderFailure.Unavailable) : Task.FromResult<string?>("ok");

        await Assert.ThrowsAsync<ProviderException>(() => shared.GetAsync("A", Read, CancellationToken.None));
        Assert.Equal("ok", await shared.GetAsync("A", Read, CancellationToken.None));
    }

    [Fact]
    public void APlateNobodyKnows_IsRememberedForTenMinutes()
    {
        var clock = new Clock();
        using var cache = new InMemoryVehicleResponseCache(timeProvider: clock);
        cache.SetDvla("YP17KRI", null);
        cache.SetMotProfile("YP17KRI", null);

        Assert.True(cache.TryGetDvla("YP17KRI", out var record));
        Assert.Null(record);
        clock.Advance(TimeSpan.FromMinutes(10));
        Assert.False(cache.TryGetDvla("YP17KRI", out _));
        Assert.False(cache.TryGetMotProfile("YP17KRI", out _));
    }
}
