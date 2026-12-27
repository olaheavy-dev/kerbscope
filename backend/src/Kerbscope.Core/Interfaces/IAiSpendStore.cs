namespace Kerbscope.Core.Interfaces;

/// <summary>What the AI has cost on each UK day, in pounds, for everybody together (#280).</summary>
public interface IAiSpendStore
{
    /// <summary>
    /// Adds an amount in one step, only when the day's total stays within the limit, so two questions at once
    /// cannot both pass it.
    /// </summary>
    /// <returns>The day's new total, or null when the amount does not fit.</returns>
    Task<decimal?> TryAddAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default);

    /// <summary>Corrects a day's total. A negative amount gives money back.</summary>
    /// <returns>The day's new total.</returns>
    Task<decimal> CorrectAsync(DateOnly day, decimal pounds, CancellationToken ct = default);
}
