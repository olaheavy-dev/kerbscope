using Kerbscope.Core.Interfaces;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>For development and testing only: a restart forgets the total.</summary>
public sealed class InMemoryAiSpendStore : IAiSpendStore
{
    private static readonly AiSpend Nothing = new(0m, 0m);

    private readonly Lock _lock = new();
    private readonly Dictionary<DateOnly, AiSpend> _days = [];

    public Task<bool> TryHoldAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default)
    {
        lock (_lock)
        {
            var now = _days.GetValueOrDefault(day, Nothing);
            if (now.Spent + now.Held + pounds > limitPounds)
            {
                return Task.FromResult(false);
            }

            _days[day] = now with { Held = now.Held + pounds };
            return Task.FromResult(true);
        }
    }

    public Task<AiSpend> SettleAsync(DateOnly day, decimal heldPounds, decimal costPounds, CancellationToken ct = default)
    {
        lock (_lock)
        {
            var now = _days.GetValueOrDefault(day, Nothing);
            return Task.FromResult(_days[day] = new AiSpend(now.Spent + costPounds, now.Held - heldPounds));
        }
    }

    public Task<AiSpend> ReadAsync(DateOnly day, CancellationToken ct = default)
    {
        lock (_lock)
        {
            return Task.FromResult(_days.GetValueOrDefault(day, Nothing));
        }
    }
}
