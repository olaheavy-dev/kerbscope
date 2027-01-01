using System.Net;
using Kerbscope.Core.Interfaces;
using Microsoft.Extensions.Logging;

namespace Kerbscope.Infrastructure.GovUk;

/// <summary>
/// Keeps all our requests to one provider inside its limit. There are as many turns as requests allowed in
/// a second. A turn is free again one second after its answer came, so however long a request takes to
/// arrive, more than the limit can never arrive within one second. The limit is for everyone together, so
/// the app needs one of these per provider, and only one running copy.
/// </summary>
public sealed class ProviderTurns(
    string provider,
    int perSecond,
    TimeProvider? timeProvider = null,
    ILogger<ProviderTurns>? logger = null) : IDisposable
{
    /// <summary>A second, and a little more because a timer can be a few milliseconds early.</summary>
    public static readonly TimeSpan Rest = TimeSpan.FromMilliseconds(1_050);

    /// <summary>A longer wait would feel broken, and the wait has to fit inside <see cref="GovUkRequest.Timeout"/>.</summary>
    public static readonly TimeSpan LongestWait = TimeSpan.FromSeconds(4);

    /// <summary>How long we stop for when the provider says "slow down" but not for how long.</summary>
    public static readonly TimeSpan DefaultPause = TimeSpan.FromMinutes(1);

    private static readonly TimeSpan ReportEvery = TimeSpan.FromHours(1);

    private readonly TimeProvider _clock = timeProvider ?? TimeProvider.System;

    // Never disposed: a turn can still be resting when the app stops, and it holds nothing to clean up.
    private readonly SemaphoreSlim _turns = new(perSecond, perSecond);
    private readonly Lock _lock = new();

    /// <summary>Times are counted from here, so a change of the computer's clock cannot move them.</summary>
    private readonly long _start = (timeProvider ?? TimeProvider.System).GetTimestamp();
    private TimeSpan _pausedUntil;
    private int _waiting;

    private DateOnly _day = DateOnly.FromDateTime((timeProvider ?? TimeProvider.System).GetUtcNow().UtcDateTime);
    private TimeSpan _nextReport = ReportEvery;
    private long _second = -1;
    private int _askedThisSecond;
    private Counts _counts;

    private record struct Counts(int Sent, int BusiestSecond, int Waited, int Refused);

    private TimeSpan Now => _clock.GetElapsedTime(_start);

    /// <summary>Sends a request in its turn, or says that the wait would be too long.</summary>
    /// <exception cref="ProviderException">Too many people are waiting, or the provider told us to stop.</exception>
    public async Task<HttpResponseMessage> SendAsync(Func<Task<HttpResponseMessage>> send, CancellationToken ct)
    {
        CountAsked();
        ThrowIfPaused();
        await WaitForTurnAsync(ct);
        try
        {
            ThrowIfPaused();
        }
        catch (ProviderException)
        {
            _turns.Release();
            throw;
        }

        lock (_lock)
        {
            _counts.Sent++;
        }

        try
        {
            var response = await send();
            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                Pause(GovUkRequest.WaitAskedFor(response, _clock));
            }

            return response;
        }
        finally
        {
            // A request that failed can have arrived too, so its turn rests as well.
            _ = FreeAfterRestAsync();
        }
    }

    /// <summary>Writes the last counts when the app stops.</summary>
    public void Dispose()
    {
        lock (_lock)
        {
            Report();
            _counts = default;
        }
    }

    private async Task WaitForTurnAsync(CancellationToken ct)
    {
        if (_turns.Wait(TimeSpan.Zero, CancellationToken.None))
        {
            return;
        }

        var isInLine = false;
        try
        {
            // A turn takes over a second with its answer, so a longer line would mostly wait to hear "busy".
            lock (_lock)
            {
                isInLine = _waiting < perSecond * 3;
                if (isInLine)
                {
                    _waiting++;
                    _counts.Waited++;
                }
            }

            if (isInLine)
            {
                // The longest wait runs on the shared clock, like the rest of a turn.
                using var tooLong = new CancellationTokenSource(LongestWait, _clock);
                using var either = CancellationTokenSource.CreateLinkedTokenSource(ct, tooLong.Token);
                await _turns.WaitAsync(either.Token);
                return;
            }
        }
        catch (OperationCanceledException)
        {
            // The person left, or else the wait was too long.
            ct.ThrowIfCancellationRequested();
        }
        finally
        {
            if (isInLine)
            {
                lock (_lock)
                {
                    _waiting--;
                }
            }
        }

        lock (_lock)
        {
            _counts.Refused++;
        }

        throw new ProviderException(provider, ProviderFailure.Busy, LongestWait);
    }

    private async Task FreeAfterRestAsync()
    {
        await Task.Delay(Rest, _clock);
        _turns.Release();
    }

    /// <summary>The provider said "slow down", so nobody asks again until the time it gave has passed.</summary>
    private void Pause(TimeSpan? askedFor)
    {
        var pause = askedFor ?? DefaultPause;
        lock (_lock)
        {
            var until = Now + pause;
            if (until <= _pausedUntil)
            {
                return;
            }

            _pausedUntil = until;
        }

        logger?.LogWarning(
            "{Provider} told us to slow down. No requests for {Seconds} seconds.", provider, Math.Ceiling(pause.TotalSeconds));
    }

    private void ThrowIfPaused()
    {
        TimeSpan left;
        lock (_lock)
        {
            left = _pausedUntil - Now;
            if (left > TimeSpan.Zero)
            {
                _counts.Refused++;
            }
        }

        if (left > TimeSpan.Zero)
        {
            throw new ProviderException(provider, ProviderFailure.RateLimited, left);
        }
    }

    /// <summary>
    /// Counts the requests that people needed, retries included, and not only those we let through, because only that shows how close we are to
    /// needing a higher limit. Writes the counts each hour that has requests, and when a new day starts.
    /// </summary>
    private void CountAsked()
    {
        lock (_lock)
        {
            var now = Now;
            var today = DateOnly.FromDateTime(_clock.GetUtcNow().UtcDateTime);
            if (today != _day || now >= _nextReport)
            {
                Report();
                _nextReport = now + ReportEvery;
            }

            if (today != _day)
            {
                _day = today;
                _counts = default;
            }

            var second = (long)now.TotalSeconds;
            _askedThisSecond = second == _second ? _askedThisSecond + 1 : 1;
            _second = second;
            _counts.BusiestSecond = Math.Max(_counts.BusiestSecond, _askedThisSecond);
        }
    }

    /// <summary>Only counts, so it can never hold a number plate.</summary>
    private void Report()
    {
        if (_counts != default && logger?.IsEnabled(LogLevel.Information) == true)
        {
            logger.LogInformation(
                "{Provider} requests on {Day:yyyy-MM-dd}: {Sent} sent, {BusiestSecond} asked for in the busiest second (the limit is {Limit}), {Waited} waited, {Refused} refused.",
                provider,
                _day,
                _counts.Sent,
                _counts.BusiestSecond,
                perSecond,
                _counts.Waited,
                _counts.Refused);
        }
    }
}

/// <summary>
/// Makes each request wait for its turn. It sits inside the retry handler, so a retry takes a turn too.
/// </summary>
public sealed class ProviderTurnsHandler(ProviderTurns turns) : DelegatingHandler
{
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
        turns.SendAsync(() => base.SendAsync(request, cancellationToken), cancellationToken);
}
