using System.Collections.Concurrent;
using Kerbscope.Core.Interfaces;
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

    private readonly ConcurrentDictionary<string, MutableCase> _cases = new(StringComparer.Ordinal);

    private readonly ConcurrentDictionary<Guid, byte> _runIds = new();

    public string StorageMode => "in-memory";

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
        var now = DateTimeOffset.UtcNow;

        var entry = _cases.GetOrAdd(MakeKey(trimmedOwner, reg), _ => new MutableCase
        {
            CaseId = Guid.NewGuid(),
            OwnerId = trimmedOwner,
            RegistrationNumber = reg,
            CreatedAt = now,
            UpdatedAt = now
        });

        lock (entry)
        {
            if (keepSavedCheck && entry.Car is { MotSource: not "unavailable" } kept)
            {
                return Task.FromResult(new SaveCarResult(kept, KeptEarlier: true));
            }

            entry.Car = car with { RegistrationNumber = reg };
            entry.VehicleSource = car.VehicleSource;
            entry.MotSource = car.MotSource;
            entry.UpdatedAt = now;
            return Task.FromResult(new SaveCarResult(entry.Car, KeptEarlier: false));
        }
    }

    public Task AppendAgentRunsAsync(
        IReadOnlyList<VehicleCaseRunRecord> runs,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(runs);
        foreach (var run in runs)
        {
            ArgumentException.ThrowIfNullOrWhiteSpace(run.OwnerId);
        }

        var now = DateTimeOffset.UtcNow;
        foreach (var run in runs)
        {
            // A run that is saved already stays.
            if (!_runIds.TryAdd(run.RunId, 0))
            {
                continue;
            }

            var owner = run.OwnerId.Trim();
            var reg = JevVerifiers.NormaliseRegistration(run.RegistrationNumber);
            var keyReg = string.IsNullOrWhiteSpace(reg) ? SavedCases.NoCar : reg;
            var entry = _cases.GetOrAdd(MakeKey(owner, keyReg), _ => new MutableCase
            {
                CaseId = Guid.NewGuid(),
                OwnerId = owner,
                RegistrationNumber = keyReg,
                CreatedAt = run.CreatedAt,
                UpdatedAt = now
            });

            lock (entry)
            {
                entry.Runs.Add(run with { OwnerId = owner, RegistrationNumber = keyReg });
                entry.UpdatedAt = now;
            }
        }

        return Task.CompletedTask;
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
        if (string.IsNullOrWhiteSpace(reg) || !_cases.TryGetValue(MakeKey(ownerId.Trim(), reg), out var entry))
        {
            return Task.FromResult<VehicleCaseFileRecord?>(null);
        }

        lock (entry)
        {
            return Task.FromResult<VehicleCaseFileRecord?>(ToRecord(entry));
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

        foreach (var entry in _cases.Values)
        {
            if (!string.Equals(entry.OwnerId, trimmedOwner, StringComparison.Ordinal))
            {
                continue;
            }

            lock (entry)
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
                    entry.Car?.CheckedOn));
            }
        }

        return Task.FromResult(new SavedCases(
            [.. summaries.OrderByDescending(c => c.UpdatedAt).Take(SavedCases.MostCars)],
            summaries.Count > SavedCases.MostCars,
            withNoCar));
    }

    public Task DeleteCarAsync(string ownerId, string registrationNumber, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);
        Remove(MakeKey(ownerId.Trim(), JevVerifiers.NormaliseRegistration(registrationNumber)));
        return Task.CompletedTask;
    }

    public Task DeleteAllAsync(string ownerId, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);
        var owner = ownerId.Trim();
        foreach (var (key, entry) in _cases)
        {
            if (entry.OwnerId == owner)
            {
                Remove(key);
            }
        }

        return Task.CompletedTask;
    }

    /// <summary>A deleted answer can be saved again, so its id goes too.</summary>
    private void Remove(string key)
    {
        if (!_cases.TryRemove(key, out var entry))
        {
            return;
        }

        Guid[] ids;
        lock (entry)
        {
            ids = [.. entry.Runs.Select(run => run.RunId)];
        }

        foreach (var id in ids)
        {
            _runIds.TryRemove(id, out _);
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
            entry.CreatedAt,
            entry.UpdatedAt,
            entry.Runs.ToArray());
}
