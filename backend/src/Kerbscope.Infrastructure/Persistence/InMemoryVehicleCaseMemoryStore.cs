using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>
/// Thread-safe owner-scoped in-memory implementation of <see cref="IVehicleCaseMemoryStore"/>
/// used when no PostgreSQL connection string is configured.
/// </summary>
public sealed class InMemoryVehicleCaseMemoryStore : IVehicleCaseMemoryStore
{
    private sealed class MutableCase
    {
        public Guid CaseId { get; init; }
        public required string OwnerId { get; init; }
        public required string RegistrationNumber { get; init; }
        public string? VehicleSource { get; set; }
        public string? MotSource { get; set; }
        /// <summary>Null until the car itself is saved. A saved conversation alone leaves it so.</summary>
        public SavedCar? Car { get; set; }
        public DateTimeOffset CreatedAt { get; init; }
        public DateTimeOffset UpdatedAt { get; set; }
        public List<VehicleCaseRunRecord> Runs { get; } = [];
    }

    // One lock for the whole store, around every read and write, so a delete cannot come in the middle of a save.
    // This store is for a computer with no database, where nothing waits long for it.
    private readonly Lock _gate = new();
    private readonly Dictionary<string, MutableCase> _cases = new(StringComparer.Ordinal);
    /// <summary>The conversation of each saved run, by the run's id.</summary>
    private readonly Dictionary<Guid, (string Owner, Guid Conversation)> _conversations = [];

    public string StorageMode => "in-memory";

    public TimeProvider Clock { get; init; } = TimeProvider.System;

    /// <summary>Can change, because what this store holds cannot be opened again under other limits.</summary>
    public SavedLimits Limits { get; set; } = new();

    private static string MakeKey(string ownerId, string reg) => $"{ownerId}\u001f{reg}";

    public Task<SaveCarResult> SaveCarAsync(
        string ownerId,
        SavedCar car,
        bool keepSavedCheck = false,
        CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);
        ArgumentNullException.ThrowIfNull(car);
        var trimmedOwner = ownerId.Trim();
        var reg = JevVerifiers.NormaliseRegistration(car.RegistrationNumber);
        var now = Clock.GetUtcNow();

        lock (_gate)
        {
            var saved = _cases.GetValueOrDefault(MakeKey(trimmedOwner, reg))?.Car;
            if (keepSavedCheck && saved is { MotSource: not "unavailable" })
            {
                return Task.FromResult(new SaveCarResult(saved, KeptEarlier: true));
            }

            // A car that is saved already can always be saved again.
            if (saved is null && _cases.Values.Count(other => other.OwnerId == trimmedOwner && other.Car is not null) >= Limits.Cars)
            {
                return Task.FromResult(new SaveCarResult(null, KeptEarlier: false));
            }

            var entry = GetOrAdd(trimmedOwner, reg, createdAt: now, updatedAt: now);
            entry.Car = car with { RegistrationNumber = reg };
            entry.VehicleSource = car.VehicleSource;
            entry.MotSource = car.MotSource;
            entry.UpdatedAt = now;
            return Task.FromResult(new SaveCarResult(entry.Car, KeptEarlier: false));
        }
    }

    public Task<SaveConversationResult> SaveConversationAsync(
        Guid conversationId,
        IReadOnlyList<VehicleCaseRunRecord> runs,
        CancellationToken cancellationToken = default)
    {
        if (SavedCases.OwnerOf(conversationId, runs) is not { } owner)
        {
            return Task.FromResult(SaveConversationResult.Saved);
        }

        var now = Clock.GetUtcNow();
        lock (_gate)
        {
            // A run that is saved already stays.
            var fresh = runs.Where(run => !_conversations.ContainsKey(run.RunId)).DistinctBy(run => run.RunId).ToArray();
            if (fresh.Length > 0)
            {
                var kept = _conversations.Values
                    .Where(saved => saved.Owner == owner)
                    .CountBy(saved => saved.Conversation)
                    .ToDictionary();
                var answers = kept.GetValueOrDefault(conversationId);
                if (answers == 0 && kept.Count >= Limits.Conversations)
                {
                    return Task.FromResult(SaveConversationResult.TooManyConversations);
                }

                if (answers + fresh.Length > Limits.AnswersInAConversation)
                {
                    return Task.FromResult(SaveConversationResult.TooManyAnswers);
                }
            }

            foreach (var run in fresh)
            {
                _conversations[run.RunId] = (owner, conversationId);
                var reg = JevVerifiers.NormaliseRegistration(run.RegistrationNumber);
                var keyReg = string.IsNullOrWhiteSpace(reg) ? SavedCases.NoCar : reg;
                var entry = GetOrAdd(owner, keyReg, run.CreatedAt, now);
                entry.Runs.Add(run with { OwnerId = owner, RegistrationNumber = keyReg, ConversationId = conversationId });
                entry.UpdatedAt = now;
            }
        }

        return Task.FromResult(SaveConversationResult.Saved);
    }

    public Task<VehicleCaseFileRecord?> GetCaseAsync(
        string ownerId,
        string registrationNumber,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(ownerId))
        {
            return Task.FromResult<VehicleCaseFileRecord?>(null);
        }

        var reg = JevVerifiers.NormaliseRegistration(registrationNumber);
        lock (_gate)
        {
            return Task.FromResult(
                !string.IsNullOrWhiteSpace(reg) && _cases.TryGetValue(MakeKey(ownerId.Trim(), reg), out var entry)
                    ? ToRecord(entry)
                    : null);
        }
    }

    public Task<SavedCases> ListSavedAsync(string ownerId, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(ownerId))
        {
            return Task.FromResult(new SavedCases([], HasMore: false, AnswersWithNoCar: 0));
        }

        var trimmedOwner = ownerId.Trim();
        var withNoCar = 0;
        var summaries = new List<VehicleCaseSummaryRecord>();

        lock (_gate)
        {
            foreach (var entry in _cases.Values.Where(entry => entry.OwnerId == trimmedOwner))
            {
                if (entry.RegistrationNumber == SavedCases.NoCar)
                {
                    withNoCar = entry.Runs.Count;
                    continue;
                }

                summaries.Add(new VehicleCaseSummaryRecord(
                    entry.CaseId,
                    entry.OwnerId,
                    entry.RegistrationNumber,
                    entry.VehicleSource,
                    entry.MotSource,
                    entry.Runs.Count,
                    entry.UpdatedAt,
                    entry.Car?.Make,
                    entry.Car?.Model,
                    entry.Car?.MotExpiryDate,
                    entry.Car?.CheckedOn,
                    entry.Car?.Colour,
                    entry.Car?.BodyArchetype,
                    entry.Car?.ShortAnswer));
            }
        }

        return Task.FromResult(SavedCases.Of(summaries, Limits, withNoCar));
    }

    public Task DeleteCarAsync(string ownerId, string registrationNumber, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);
        var key = MakeKey(ownerId.Trim(), JevVerifiers.NormaliseRegistration(registrationNumber));
        lock (_gate)
        {
            Remove(key);
        }

        return Task.CompletedTask;
    }

    public Task DeleteConversationAsync(string ownerId, Guid conversationId, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);
        var owner = ownerId.Trim();
        lock (_gate)
        {
            foreach (var (key, entry) in _cases.Where(pair => pair.Value.OwnerId == owner).ToArray())
            {
                var deleted = entry.Runs.Where(run => run.ConversationId == conversationId).ToArray();
                foreach (var run in deleted)
                {
                    entry.Runs.Remove(run);
                    _conversations.Remove(run.RunId);
                }

                // Only a row that this conversation was in, as in the database.
                if (deleted.Length > 0 && entry.Car is null && entry.Runs.Count == 0)
                {
                    Remove(key);
                }
            }
        }

        return Task.CompletedTask;
    }

    public Task DeleteAllAsync(string ownerId, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);
        var owner = ownerId.Trim();
        lock (_gate)
        {
            foreach (var key in _cases.Where(pair => pair.Value.OwnerId == owner).Select(pair => pair.Key).ToArray())
            {
                Remove(key);
            }
        }

        return Task.CompletedTask;
    }

    /// <summary>Called inside the lock.</summary>
    private MutableCase GetOrAdd(string owner, string reg, DateTimeOffset createdAt, DateTimeOffset updatedAt)
    {
        var key = MakeKey(owner, reg);
        if (!_cases.TryGetValue(key, out var entry))
        {
            _cases[key] = entry = new MutableCase
            {
                CaseId = Guid.NewGuid(),
                OwnerId = owner,
                RegistrationNumber = reg,
                CreatedAt = createdAt,
                UpdatedAt = updatedAt
            };
        }

        return entry;
    }

    /// <summary>Called inside the lock. A deleted answer can be saved again, so its id goes too.</summary>
    private void Remove(string key)
    {
        if (_cases.Remove(key, out var entry))
        {
            foreach (var run in entry.Runs)
            {
                _conversations.Remove(run.RunId);
            }
        }
    }

    private static VehicleCaseFileRecord ToRecord(MutableCase entry) =>
        new(
            entry.CaseId,
            entry.OwnerId,
            entry.RegistrationNumber,
            entry.VehicleSource,
            entry.MotSource,
            entry.Car?.Make,
            entry.Car?.Model,
            entry.Car?.MotExpiryDate,
            entry.Car?.CheckedOn,
            entry.Car?.Colour,
            entry.Car?.BodyArchetype,
            entry.Car?.ShortAnswer,
            entry.CreatedAt,
            entry.UpdatedAt,
            // The newest ones, and then the oldest first, as the database gives them.
            [.. entry.Runs.OrderBy(run => run.CreatedAt).TakeLast(VehicleCaseFileRecord.MostRuns)])
        {
            RunCount = entry.Runs.Count
        };
}
