namespace Kerbscope.Core.Interfaces;

/// <summary>One UK day, in pounds: what the AI has cost, and what is set aside for calls that have not ended.</summary>
public sealed record AiSpend(decimal Spent, decimal Held);

/// <summary>What the AI has cost on each UK day, for everybody together (#280).</summary>
public interface IAiSpendStore
{
    /// <summary>
    /// Sets money aside in one step, only when it fits in the limit with all that is spent and set aside, so two
    /// questions at once cannot both pass it. When it is cancelled, nothing is set aside.
    /// </summary>
    Task<bool> TryHoldAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default);

    /// <summary>Takes away money that was set aside, and adds the real cost.</summary>
    Task<AiSpend> SettleAsync(DateOnly day, decimal heldPounds, decimal costPounds, CancellationToken ct = default);

    Task<AiSpend> ReadAsync(DateOnly day, CancellationToken ct = default);
}
