using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Verifiers;
using Microsoft.Extensions.Logging;

namespace Kerbscope.Agents.Llm;

/// <summary>The day's limit has no room for this call, so it was not made.</summary>
public sealed class AiLimitReachedException() : Exception("The AI has reached its daily spending limit.");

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
    private DateOnly _stoppedOn;

    /// <exception cref="AiLimitReachedException">There is no room left today.</exception>
    public async Task<AiHold> HoldAsync(decimal pounds, CancellationToken ct)
    {
        var day = JevVerifiers.GetUkToday(timeProvider);
        // A frozen database can ignore the token for a while, so the wait has its own limit.
        var total = await store.TryAddAsync(day, pounds, options.DailyLimitPounds, ct).WaitAsync(LongestWait, ct);
        if (total is not null)
        {
            return new AiHold(day, pounds);
        }

        if (IsFirst(ref _stoppedOn, day))
        {
            logger.LogError(
                "The AI reached its daily limit of £{LimitPounds}. Paid calls stop until the next UK day.",
                options.DailyLimitPounds);
        }

        throw new AiLimitReachedException();
    }

    /// <summary>Replaces the money set aside with the real cost. If that fails, the larger amount stays.</summary>
    public async Task SettleAsync(AiHold hold, decimal pounds)
    {
        try
        {
            var total = await store.CorrectAsync(hold.Day, pounds - hold.Pounds, CancellationToken.None).WaitAsync(LongestWait);
            if (total >= options.DailyLimitPounds * NearlyThere && IsFirst(ref _warnedOn, hold.Day))
            {
                logger.LogWarning(
                    "The AI has cost £{Pounds:0.00} today, close to its daily limit of £{LimitPounds}.",
                    total,
                    options.DailyLimitPounds);
            }
        }
        catch (Exception error)
        {
            logger.LogWarning("The real cost of an AI call was not saved, so its highest cost counts ({ExceptionType}).", error.GetType().Name);
        }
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
