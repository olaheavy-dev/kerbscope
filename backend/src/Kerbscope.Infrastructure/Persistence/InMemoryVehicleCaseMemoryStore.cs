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

        foreach (var run in runs)
        {
            // A run that is saved already stays.
            if (!_runIds.TryAdd(run.RunId, 0))
            {
                continue;
            }

            var owner = run.OwnerId.Trim();
            var reg = JevVerifiers.NormaliseRegistration(run.RegistrationNumber);
            var keyReg = string.IsNullOrWhiteSpace(reg) ? "GENERAL" : reg;
            var entry = _cases.GetOrAdd(MakeKey(owner, keyReg), _ => new MutableCase
            {
                CaseId = Guid.NewGuid(),
                OwnerId = owner,
                RegistrationNumber = keyReg,
                CreatedAt = run.CreatedAt,
                UpdatedAt = run.CreatedAt
            });

            lock (entry)
            {
                entry.Runs.Add(run with { OwnerId = owner, RegistrationNumber = keyReg });
                entry.UpdatedAt = run.CreatedAt > entry.UpdatedAt ? run.CreatedAt : entry.UpdatedAt;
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

    public Task<IReadOnlyList<VehicleCaseSummaryRecord>> ListRecentCasesAsync(
        string ownerId,
        int limit = 25,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(ownerId))
        {
            return Task.FromResult<IReadOnlyList<VehicleCaseSummaryRecord>>([]);
        }

        var trimmedOwner = ownerId.Trim();
        var bounded = Math.Clamp(limit, 1, 50);
        var summaries = new List<VehicleCaseSummaryRecord>();

        foreach (var entry in _cases.Values)
        {
            if (!string.Equals(entry.OwnerId, trimmedOwner, StringComparison.Ordinal))
            {
                continue;
            }

            lock (entry)
            {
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

        IReadOnlyList<VehicleCaseSummaryRecord> ordered = summaries
            .OrderByDescending(c => c.UpdatedAt)
            .Take(bounded)
            .ToArray();

        return Task.FromResult(ordered);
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
