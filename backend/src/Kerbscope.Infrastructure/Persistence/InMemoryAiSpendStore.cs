using Kerbscope.Core.Interfaces;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>For development and testing only: a restart forgets the total.</summary>
public sealed class InMemoryAiSpendStore : IAiSpendStore
{
    private readonly Lock _lock = new();
    private readonly Dictionary<DateOnly, decimal> _days = [];

    public Task<decimal?> TryAddAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default)
    {
        lock (_lock)
        {
            var total = _days.GetValueOrDefault(day) + pounds;
            if (total > limitPounds)
            {
                return Task.FromResult<decimal?>(null);
            }

            _days[day] = total;
            return Task.FromResult<decimal?>(total);
        }
    }

    public Task<decimal> CorrectAsync(DateOnly day, decimal pounds, CancellationToken ct = default)
    {
        lock (_lock)
        {
            return Task.FromResult(_days[day] = _days.GetValueOrDefault(day) + pounds);
        }
    }
}
