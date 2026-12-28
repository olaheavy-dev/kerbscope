using Kerbscope.Core.Interfaces;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>For development and testing only: a restart forgets the ratings.</summary>
public sealed class InMemoryAnswerRatingStore : IAnswerRatingStore
{
    private readonly Lock _lock = new();
    private readonly Dictionary<Guid, AnswerRating> _ratings = [];
    private readonly Dictionary<DateOnly, int> _newInDay = [];

    public Task<bool> TrySaveAsync(AnswerRating rating, int mostNewInADay, CancellationToken ct = default)
    {
        lock (_lock)
        {
            if (_ratings.TryGetValue(rating.Id, out var saved))
            {
                _ratings[rating.Id] = rating with { RatedOn = saved.RatedOn };
                return Task.FromResult(true);
            }

            var count = _newInDay.GetValueOrDefault(rating.RatedOn);
            if (count >= mostNewInADay)
            {
                return Task.FromResult(false);
            }

            _newInDay[rating.RatedOn] = count + 1;
            _ratings[rating.Id] = rating;
            return Task.FromResult(true);
        }
    }

    public Task<IReadOnlyList<AnswerRating>> ReadAllAsync(CancellationToken ct = default)
    {
        lock (_lock)
        {
            return Task.FromResult<IReadOnlyList<AnswerRating>>([.. _ratings.Values]);
        }
    }

    public Task DeleteUpToAsync(DateOnly day, CancellationToken ct = default)
    {
        lock (_lock)
        {
            foreach (var old in _ratings.Values.Where(rating => rating.RatedOn <= day).ToList())
            {
                _ratings.Remove(old.Id);
            }

            foreach (var old in _newInDay.Keys.Where(counted => counted <= day).ToList())
            {
                _newInDay.Remove(old);
            }

            return Task.CompletedTask;
        }
    }
}
