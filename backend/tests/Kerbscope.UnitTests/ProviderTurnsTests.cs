using System.Diagnostics;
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

    [Fact]
    public async Task AFullSecond_MakesTheNextOneWait()
    {
        var turns = new ProviderTurns("DVLA", 2);
        var watch = Stopwatch.StartNew();

        await turns.WaitAsync(CancellationToken.None);
        await turns.WaitAsync(CancellationToken.None);
        Assert.True(watch.Elapsed < TimeSpan.FromMilliseconds(900));

        await turns.WaitAsync(CancellationToken.None);
        Assert.True(watch.Elapsed > TimeSpan.FromSeconds(1));
    }

    [Fact]
    public async Task ALongLine_IsRefusedAtOnce_WithTheWait()
    {
        var turns = new ProviderTurns("DVLA", 2, new Clock());
        using var leave = new CancellationTokenSource();
        // Two go at once, and six fit into the four seconds that follow.
        var waiting = Enumerable.Range(0, 8).Select(_ => turns.WaitAsync(leave.Token)).ToList();

        var error = await Assert.ThrowsAsync<ProviderException>(() => turns.WaitAsync(CancellationToken.None));

        Assert.Equal(ProviderFailure.Busy, error.Failure);
        Assert.InRange(error.RetryAfter!.Value, ProviderTurns.LongestWait, TimeSpan.FromSeconds(6));
        await leave.CancelAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => Task.WhenAll(waiting));
    }

    [Fact]
    public async Task SlowDown_StopsEveryoneForTheTimeItGives()
    {
        var clock = new Clock();
        var turns = new ProviderTurns("DVLA", 2, clock);
        turns.Pause(TimeSpan.FromSeconds(30));
        turns.Pause(TimeSpan.FromSeconds(5));

        var error = await Assert.ThrowsAsync<ProviderException>(() => turns.WaitAsync(CancellationToken.None));
        Assert.Equal(ProviderFailure.RateLimited, error.Failure);
        Assert.Equal(TimeSpan.FromSeconds(30), error.RetryAfter);

        clock.Advance(TimeSpan.FromSeconds(30));
        await turns.WaitAsync(CancellationToken.None);
    }

    [Fact]
    public async Task SlowDown_WithoutATime_StopsForAMinute()
    {
        var turns = new ProviderTurns("DVLA", 2, new Clock());
        turns.Pause(null);

        var error = await Assert.ThrowsAsync<ProviderException>(() => turns.WaitAsync(CancellationToken.None));
        Assert.Equal(TimeSpan.FromMinutes(1), error.RetryAfter);
    }

    [Fact]
    public async Task SomeoneAlreadyWaiting_StopsToo()
    {
        var turns = new ProviderTurns("DVLA", 1);
        await turns.WaitAsync(CancellationToken.None);
        var waiting = turns.WaitAsync(CancellationToken.None);
        turns.Pause(TimeSpan.FromSeconds(30));

        var error = await Assert.ThrowsAsync<ProviderException>(() => waiting);
        Assert.Equal(ProviderFailure.RateLimited, error.Failure);
    }

    [Fact]
    public async Task TheLog_SaysHowCloseWeAreToTheLimit()
    {
        var clock = new Clock();
        var log = new TurnLog();
        var turns = new ProviderTurns("DVLA", 2, clock, log);
        await turns.WaitAsync(CancellationToken.None);
        await turns.WaitAsync(CancellationToken.None);
        Assert.Empty(log.Lines);

        clock.Advance(TimeSpan.FromHours(1));
        await turns.WaitAsync(CancellationToken.None);
        Assert.Equal("DVLA requests on 2026-12-26: 2 sent, at most 2 in a second (our limit is 2), 0 waited, 0 refused.", Assert.Single(log.Lines));

        clock.Advance(TimeSpan.FromHours(24));
        await turns.WaitAsync(CancellationToken.None);
        Assert.StartsWith("DVLA requests on 2026-12-26: 3 sent", log.Lines[1], StringComparison.Ordinal);

        clock.Advance(TimeSpan.FromHours(1));
        await turns.WaitAsync(CancellationToken.None);
        Assert.StartsWith("DVLA requests on 2026-12-27: 1 sent", log.Lines[2], StringComparison.Ordinal);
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
