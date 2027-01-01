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
    /// <summary>
    /// A clock that only a test moves. Its timers fire inside <see cref="Advance"/>, so no test here waits for
    /// real time, and a busy computer cannot change what a test sees.
    /// </summary>
    private sealed class Clock : TimeProvider
    {
        private readonly Lock _lock = new();
        private readonly List<Timer> _timers = [];
        private TimeSpan _passed;
        private readonly DateTimeOffset _start = new(2026, 12, 26, 9, 0, 0, TimeSpan.Zero);

        public override DateTimeOffset GetUtcNow() => _start + Passed;
        public override long GetTimestamp() => Passed.Ticks;
        public override long TimestampFrequency => TimeSpan.TicksPerSecond;

        public TimeSpan Passed
        {
            get
            {
                lock (_lock)
                {
                    return _passed;
                }
            }
        }

        /// <summary>How many timers are set to fire at this time on the clock.</summary>
        public int DueAt(TimeSpan time)
        {
            lock (_lock)
            {
                return _timers.Count(timer => timer.Due == time);
            }
        }

        /// <summary>Moves the clock, and fires each timer on the way at its own time, the earliest first.</summary>
        public void Advance(TimeSpan time)
        {
            var end = Passed + time;
            while (true)
            {
                Timer? next;
                lock (_lock)
                {
                    next = _timers.Where(timer => timer.Due <= end).MinBy(timer => timer.Due);
                    if (next is null)
                    {
                        _passed = end;
                        return;
                    }

                    _passed = next.Due!.Value;
                    next.Due = next.Period > TimeSpan.Zero ? next.Due + next.Period : null;
                    if (next.Due is null)
                    {
                        _timers.Remove(next);
                    }
                }

                next.Fire();
            }
        }

        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period)
        {
            var timer = new Timer(this, callback, state);
            timer.Change(dueTime, period);
            return timer;
        }

        private sealed class Timer(Clock clock, TimerCallback callback, object? state) : ITimer
        {
            public TimeSpan? Due { get; set; }
            public TimeSpan Period { get; private set; }

            public void Fire() => callback(state);

            public bool Change(TimeSpan dueTime, TimeSpan period)
            {
                lock (clock._lock)
                {
                    clock._timers.Remove(this);
                    Period = period == Timeout.InfiniteTimeSpan ? TimeSpan.Zero : period;
                    Due = dueTime == Timeout.InfiniteTimeSpan ? null : clock._passed + dueTime;
                    if (Due is not null)
                    {
                        clock._timers.Add(this);
                    }
                }

                return true;
            }

            public void Dispose()
            {
                lock (clock._lock)
                {
                    clock._timers.Remove(this);
                    Due = null;
                }
            }

            public ValueTask DisposeAsync()
            {
                Dispose();
                return ValueTask.CompletedTask;
            }
        }
    }

    /// <summary>
    /// Waits for work that is already on its way, such as the step after a timer fired. The limit is only there so that a fault
    /// ends the test. It is far longer than any busy computer needs, so it never decides if the test passes.
    /// </summary>
    private static async Task UntilAsync(Func<bool> isTrue, string what)
    {
        var start = Stopwatch.GetTimestamp();
        while (!isTrue())
        {
            Assert.True(Stopwatch.GetElapsedTime(start) < TimeSpan.FromMinutes(2), $"This never happened: {what}");
            await Task.Delay(1);
        }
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

    /// <summary>
    /// For a wait that needs a turn. The clock here never ends a wait by itself, so a turn that was lost would leave the test waiting
    /// for ever. Like the limit in <see cref="UntilAsync"/>, this one only ends a test that has a fault.
    /// </summary>
    private static Task<T> Soon<T>(Task<T> task) => task.WaitAsync(TimeSpan.FromMinutes(2));

    private static Task Soon(Task task) => task.WaitAsync(TimeSpan.FromMinutes(2));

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
        var clock = new Clock();
        var connect = TimeSpan.FromMilliseconds(400);
        var arrived = new ConcurrentQueue<TimeSpan>();
        var requests = 0;
        var turns = new ProviderTurns("DVLA", 2, clock);

        var sent = Enumerable.Range(0, 6).Select(_ => turns.SendAsync(
            async () =>
            {
                // The first two also have to connect.
                if (Interlocked.Increment(ref requests) <= 2)
                {
                    await Task.Delay(connect, clock);
                }

                arrived.Enqueue(clock.Passed);
                return new HttpResponseMessage(HttpStatusCode.OK);
            },
            CancellationToken.None)).ToList();

        // Two are on their way. The other four are in the line, each with its longest wait on the same clock.
        Assert.Equal(2, clock.DueAt(connect));
        Assert.Equal(4, clock.DueAt(ProviderTurns.LongestWait));

        for (var pair = 1; pair <= 3; pair++)
        {
            var arrival = connect + (ProviderTurns.Rest * (pair - 1));
            if (pair > 1)
            {
                // One tick before the rest ends, nobody new has a turn.
                clock.Advance(arrival - clock.Passed - TimeSpan.FromTicks(1));
                Assert.Equal((pair - 1) * 2, arrived.Count);
            }

            clock.Advance(arrival - clock.Passed);
            await UntilAsync(
                () => arrived.Count == pair * 2 && clock.DueAt(arrival + ProviderTurns.Rest) == 2,
                $"pair {pair} arrived and its two turns began to rest");
        }

        await Soon(Task.WhenAll(sent));
        var times = arrived.Order().ToList();
        Assert.Equal(6, times.Count);
        for (var i = 2; i < times.Count; i++)
        {
            Assert.True(times[i] - times[i - 2] >= TimeSpan.FromSeconds(1));
        }
    }

    [Fact]
    public async Task AWaitInTheLine_EndsAfterTheLongestWait_OnTheSharedClock()
    {
        var clock = new Clock();
        var turns = new ProviderTurns("DVLA", 1, clock);
        var answer = new TaskCompletionSource<HttpResponseMessage>();
        var sent = turns.SendAsync(() => answer.Task, CancellationToken.None);
        var waiting = turns.SendAsync(() => throw new InvalidOperationException("This must not be sent."), CancellationToken.None);
        Assert.Equal(1, clock.DueAt(ProviderTurns.LongestWait));

        clock.Advance(ProviderTurns.LongestWait - TimeSpan.FromTicks(1));
        Assert.False(waiting.IsCompleted);

        clock.Advance(TimeSpan.FromTicks(1));
        var error = await Assert.ThrowsAsync<ProviderException>(() => Soon(waiting));
        Assert.Equal(ProviderFailure.Busy, error.Failure);
        Assert.Equal(ProviderTurns.LongestWait, error.RetryAfter);

        // The person who gave up left the line, and the turn comes back after its rest.
        answer.SetResult(new HttpResponseMessage(HttpStatusCode.OK));
        await Soon(sent);
        clock.Advance(ProviderTurns.Rest);
        await Soon(turns.SendAsync(Ok, CancellationToken.None));
    }

    [Fact]
    public async Task ALongLine_IsRefusedAtOnce()
    {
        var clock = new Clock();
        var turns = new ProviderTurns("DVLA", 2, clock);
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
        await Soon(Task.WhenAll(sent));
        clock.Advance(ProviderTurns.Rest);
        await Soon(next);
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
        var clock = new Clock();
        var turns = new ProviderTurns("DVLA", 2, clock);
        var first = new TaskCompletionSource<HttpResponseMessage>();
        var second = new TaskCompletionSource<HttpResponseMessage>();
        var sent = new[] { turns.SendAsync(() => first.Task, CancellationToken.None), turns.SendAsync(() => second.Task, CancellationToken.None) };
        var waiting = turns.SendAsync(() => throw new InvalidOperationException("This must not be sent."), CancellationToken.None);

        first.SetResult(await SlowDown(30)());
        second.SetResult(await SlowDown(1)());
        await Soon(Task.WhenAll(sent));
        clock.Advance(ProviderTurns.Rest);

        var error = await Assert.ThrowsAsync<ProviderException>(() => Soon(waiting));
        Assert.Equal(ProviderFailure.RateLimited, error.Failure);
        Assert.InRange(error.RetryAfter!.Value.TotalSeconds, 20, 30);

        // The person who was stopped gave the turn back: after the pause, two can be sent at once again.
        clock.Advance(TimeSpan.FromSeconds(30));
        var calls = 0;
        var held = new TaskCompletionSource<HttpResponseMessage>();
        var two = Enumerable.Range(0, 2).Select(_ => turns.SendAsync(
            () =>
            {
                calls++;
                return held.Task;
            },
            CancellationToken.None)).ToList();
        Assert.Equal(2, calls);
        held.SetResult(new HttpResponseMessage(HttpStatusCode.OK));
        await Soon(Task.WhenAll(two));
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
        await Soon(turns.SendAsync(Ok, CancellationToken.None));
        Assert.Equal(
            ["DVLA told us to slow down. No requests for 30 seconds.",
             "DVLA requests on 2026-12-26: 2 sent, 6 asked for in the busiest second (the limit is 3), 0 waited, 4 refused."],
            log.Lines);

        clock.Advance(TimeSpan.FromHours(24));
        await Soon(turns.SendAsync(Ok, CancellationToken.None));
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
