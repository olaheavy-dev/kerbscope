using System.Net;
using System.Globalization;
using Kerbscope.Core.Interfaces;
using Microsoft.Extensions.Logging;

namespace Kerbscope.Infrastructure.GovUk;

/// <summary>
/// Keeps all our requests to one provider inside its limit. Each request takes the next free turn. The
/// limit is for everyone together, so the app needs one of these per provider, and only one running copy.
/// </summary>
public sealed class ProviderTurns(
    string provider,
    int perSecond,
    TimeProvider? timeProvider = null,
    ILogger<ProviderTurns>? logger = null)
{
    /// <summary>A little over a second, because requests can arrive closer together than we sent them.</summary>
    public static readonly TimeSpan Window = TimeSpan.FromMilliseconds(1_100);

    /// <summary>A longer wait would feel broken, and the wait has to fit inside <see cref="GovUkRequest.Timeout"/>.</summary>
    public static readonly TimeSpan LongestWait = TimeSpan.FromSeconds(4);

    /// <summary>How long we stop for when the provider says "slow down" but not for how long.</summary>
    public static readonly TimeSpan DefaultPause = TimeSpan.FromMinutes(1);

    private static readonly TimeSpan ReportEvery = TimeSpan.FromHours(1);

    private readonly TimeProvider _clock = timeProvider ?? TimeProvider.System;
    private readonly long _start = (timeProvider ?? TimeProvider.System).GetTimestamp();
    private readonly Lock _lock = new();

    /// <summary>The newest turns, as time since the start. A clock change cannot move them.</summary>
    private readonly Queue<TimeSpan> _turns = new();
    private TimeSpan _pausedUntil;

    private DateOnly _day = DateOnly.FromDateTime((timeProvider ?? TimeProvider.System).GetUtcNow().UtcDateTime);
    private TimeSpan _nextReport = ReportEvery;
    private int _sent;
    private int _busiestSecond;
    private int _waited;
    private int _refused;

    /// <summary>Waits for a turn, or says at once that the wait would be too long.</summary>
    /// <exception cref="ProviderException">Too many people are waiting, or the provider told us to stop.</exception>
    public async Task WaitAsync(CancellationToken ct)
    {
        var wait = TakeTurn();
        if (wait > TimeSpan.Zero)
        {
            await Task.Delay(wait, _clock, ct);
            ThrowIfPaused();
        }
    }

    /// <summary>The provider said "slow down", so nobody asks again until the time it gave has passed.</summary>
    public void Pause(TimeSpan? askedFor)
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

    private TimeSpan Now => _clock.GetElapsedTime(_start);

    private TimeSpan TakeTurn()
    {
        string? report;
        TimeSpan wait;
        bool isRefused;
        lock (_lock)
        {
            var now = Now;
            report = ReportIfDue(now);
            wait = _turns.Count < perSecond ? TimeSpan.Zero : _turns.Peek() + Window - now;
            wait = wait > TimeSpan.Zero ? wait : TimeSpan.Zero;
            isRefused = now < _pausedUntil || wait > LongestWait;
            if (isRefused)
            {
                _refused++;
            }
            else
            {
                Take(now + wait, isWaiting: wait > TimeSpan.Zero);
            }
        }

        if (report is not null && logger?.IsEnabled(LogLevel.Information) == true)
        {
            // The report has only counts, so it can never hold a number plate.
            logger.LogInformation("{Report}", report);
        }

        if (isRefused)
        {
            ThrowIfPaused();
            throw new ProviderException(provider, ProviderFailure.Busy, wait);
        }

        return wait;
    }

    private void Take(TimeSpan turn, bool isWaiting)
    {
        if (_turns.Count == perSecond)
        {
            _turns.Dequeue();
        }

        _turns.Enqueue(turn);
        _sent++;
        _waited += isWaiting ? 1 : 0;
        _busiestSecond = Math.Max(_busiestSecond, _turns.Count(t => t > turn - TimeSpan.FromSeconds(1)));
    }

    private void ThrowIfPaused()
    {
        TimeSpan left;
        lock (_lock)
        {
            left = _pausedUntil - Now;
        }

        if (left > TimeSpan.Zero)
        {
            throw new ProviderException(provider, ProviderFailure.RateLimited, left);
        }
    }

    /// <summary>Each hour that has requests, and once more for the day before when a new day starts.</summary>
    private string? ReportIfDue(TimeSpan now)
    {
        var today = DateOnly.FromDateTime(_clock.GetUtcNow().UtcDateTime);
        var isNewDay = today != _day;
        if (!isNewDay && now < _nextReport)
        {
            return null;
        }

        var report = _sent + _refused == 0
            ? null
            : string.Create(
                CultureInfo.InvariantCulture,
                $"{provider} requests on {_day:yyyy-MM-dd}: {_sent} sent, at most {_busiestSecond} in a second (our limit is {perSecond}), {_waited} waited, {_refused} refused.");
        _nextReport = now + ReportEvery;
        if (isNewDay)
        {
            _day = today;
            (_sent, _busiestSecond, _waited, _refused) = (0, 0, 0, 0);
        }

        return report;
    }
}

/// <summary>
/// Makes each request wait for its turn. It sits inside the retry handler, so a retry takes a turn too.
/// </summary>
public sealed class ProviderTurnsHandler(ProviderTurns turns) : DelegatingHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        await turns.WaitAsync(cancellationToken);
        var response = await base.SendAsync(request, cancellationToken);
        if (response.StatusCode == HttpStatusCode.TooManyRequests)
        {
            turns.Pause(GovUkRequest.WaitAskedFor(response));
        }

        return response;
    }
}
