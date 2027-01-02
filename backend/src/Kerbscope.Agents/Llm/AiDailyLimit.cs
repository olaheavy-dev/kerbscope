using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Verifiers;
using Microsoft.Extensions.Logging;

namespace Kerbscope.Agents.Llm;

/// <summary>A daily limit, of money or of one visitor's questions, has no room for this call, so it was not made.</summary>
public sealed class AiLimitReachedException(AiStop stop = AiStop.DailyMoney)
    : Exception("A daily limit has no room for this AI call.")
{
    public AiStop Stop { get; } = stop;
}

/// <summary>Why a call was not made.</summary>
public enum AiStop
{
    /// <summary>The money for everybody today is spent.</summary>
    DailyMoney,

    /// <summary>Money remains, but other calls have set it aside.</summary>
    Busy,

    /// <summary>This visitor's questions for today are used up.</summary>
    Visitor
}

/// <summary>Money set aside for one call, on the day that it began.</summary>
public sealed record AiHold(DateOnly Day, decimal Pounds);

/// <summary>
/// Stops paid AI calls for everybody at the owner's daily limit (#280). Each call first sets aside the most
/// that it can cost, and gives back what it did not use. When the total cannot be read, no call is made.
/// </summary>
public sealed class AiDailyLimit(
    IAiSpendStore store,
    LlmOptions options,
    TimeProvider timeProvider,
    ILogger<AiDailyLimit> logger)
{
    private const decimal NearlyThere = 0.8m;
    private static readonly TimeSpan LongestWait = TimeSpan.FromSeconds(2);

    private readonly Lock _lock = new();
    private DateOnly _warnedOn;
    private DateOnly _busyOn;
    private DateOnly _stoppedOn;
    private DateOnly _lateOn;

    /// <summary>
    /// A visitor at today's limit (#62) is treated as the money limit is: no call, and the same fallback. The
    /// visitor's place is taken first, and given back when there is no money for the call.
    /// </summary>
    /// <exception cref="AiLimitReachedException">There is no room for this call.</exception>
    public async Task<AiHold> HoldAsync(decimal pounds, IPaidQuestionCount? visitorCount, CancellationToken ct)
    {
        var wasCounted = visitorCount?.IsCounted ?? false;
        if (visitorCount?.TryCount() == false)
        {
            throw new AiLimitReachedException(AiStop.Visitor);
        }

        var isHeld = false;
        try
        {
            var hold = await HoldAsync(pounds, ct);
            isHeld = true;
            return hold;
        }
        finally
        {
            if (!isHeld && !wasCounted)
            {
                visitorCount?.Uncount();
            }
        }
    }

    /// <exception cref="AiLimitReachedException">There is no room for this call.</exception>
    public async Task<AiHold> HoldAsync(decimal pounds, CancellationToken ct)
    {
        var hold = new AiHold(JevVerifiers.GetUkToday(timeProvider), pounds);
        if (await TryHoldAsync(hold, ct))
        {
            return hold;
        }

        throw new AiLimitReachedException(await LogNoRoomAsync(hold, ct));
    }

    /// <summary>Replaces the money set aside with the real cost. If that fails, the larger amount stays.</summary>
    public async Task SettleAsync(AiHold hold, decimal pounds)
    {
        try
        {
            var today = await store.SettleAsync(hold.Day, hold.Pounds, pounds, CancellationToken.None).WaitAsync(LongestWait);
            if (today.Spent >= options.DailyLimitPounds * NearlyThere && IsFirst(ref _warnedOn, hold.Day))
            {
                logger.LogWarning(
                    "The AI has cost £{Pounds:0.00} today, close to its daily limit of £{LimitPounds}.",
                    today.Spent,
                    options.DailyLimitPounds);
            }
        }
        catch (Exception error)
        {
            logger.LogWarning("The real cost of an AI call may not have been saved, so the most that it can cost stays set aside ({ExceptionType}).", error.GetType().Name);
        }
    }

    private async Task<bool> TryHoldAsync(AiHold hold, CancellationToken ct)
    {
        var stop = CancellationTokenSource.CreateLinkedTokenSource(ct);
        stop.CancelAfter(LongestWait);
        var holding = store.TryHoldAsync(hold.Day, hold.Pounds, options.DailyLimitPounds, stop.Token);
        var isAnswered = false;
        try
        {
            // A frozen database can ignore the token for a while, so the wait has its own limit.
            var isHeld = await holding.WaitAsync(LongestWait, ct);
            isAnswered = true;
            return isHeld;
        }
        finally
        {
            // Not "is it completed": it can end well just after the wait gave up, and then nobody knows of the money.
            if (isAnswered)
            {
                stop.Dispose();
            }
            else
            {
                _ = GiveBackLateAsync(holding, hold, stop);
            }
        }
    }

    /// <summary>The database answered after we stopped waiting. No call was made, so nothing may stay set aside.</summary>
    private async Task GiveBackLateAsync(Task<bool> holding, AiHold hold, CancellationTokenSource stop)
    {
        try
        {
            if (await holding)
            {
                await store.SettleAsync(hold.Day, hold.Pounds, 0m, CancellationToken.None);
            }
        }
        catch (OperationCanceledException)
        {
            // The database stopped before it set anything aside.
        }
        catch (Exception error)
        {
            if (IsFirst(ref _lateOn, hold.Day))
            {
                logger.LogWarning("Money set aside for an AI call that was not made may still count today ({ExceptionType}).", error.GetType().Name);
            }
        }
        finally
        {
            stop.Dispose();
        }
    }

    /// <summary>Tells a spent limit from a busy moment, when other calls have set aside the rest.</summary>
    private async Task<AiStop> LogNoRoomAsync(AiHold hold, CancellationToken ct)
    {
        var today = await store.ReadAsync(hold.Day, ct).WaitAsync(LongestWait, ct);
        if (today.Spent + hold.Pounds > options.DailyLimitPounds)
        {
            if (IsFirst(ref _stoppedOn, hold.Day))
            {
                logger.LogError(
                    "The AI has cost £{Pounds:0.00} today, and its daily limit of £{LimitPounds} has no room for the next call.",
                    today.Spent,
                    options.DailyLimitPounds);
            }

            return AiStop.DailyMoney;
        }

        if (IsFirst(ref _busyOn, hold.Day))
        {
            logger.LogWarning(
                "An AI call was skipped at a busy moment: £{Pounds:0.00} spent today and £{HeldPounds:0.00} set aside, of £{LimitPounds}.",
                today.Spent,
                today.Held,
                options.DailyLimitPounds);
        }

        return AiStop.Busy;
    }

    private bool IsFirst(ref DateOnly last, DateOnly day)
    {
        lock (_lock)
        {
            if (last >= day)
            {
                return false;
            }

            last = day;
            return true;
        }
    }
}
