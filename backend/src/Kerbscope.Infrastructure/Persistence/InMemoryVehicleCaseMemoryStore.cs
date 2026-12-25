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
        public string? LatestVehicleJson { get; set; }
        public string? LatestVerificationJson { get; set; }
        public DateTimeOffset CreatedAt { get; init; }
        public DateTimeOffset UpdatedAt { get; set; }
        public List<VehicleCaseRunRecord> Runs { get; } = [];
    }

    private readonly ConcurrentDictionary<string, MutableCase> _cases = new(StringComparer.Ordinal);

    public string StorageMode => "in-memory";

    private static string MakeKey(string ownerId, string reg) => $"{ownerId}\u001f{reg}";

    public Task<VehicleCaseFileRecord> UpsertAuditSnapshotAsync(
        string ownerId,
        string registrationNumber,
        string vehicleSource,
        string motSource,
        string vehicleJson,
        string verificationJson,
        bool keepSavedCheck = false,
        CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);
        var trimmedOwner = ownerId.Trim();
        var reg = JevVerifiers.NormaliseRegistration(registrationNumber);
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
            if (keepSavedCheck && entry.LatestVerificationJson is not null)
            {
                return Task.FromResult(ToRecord(entry));
            }

            entry.VehicleSource = vehicleSource;
            entry.MotSource = motSource;
            entry.LatestVehicleJson = vehicleJson;
            entry.LatestVerificationJson = verificationJson;
            entry.UpdatedAt = now;
            return Task.FromResult(ToRecord(entry));
        }
    }

    public Task AppendAgentRunAsync(
        VehicleCaseRunRecord run,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(run);
        ArgumentException.ThrowIfNullOrWhiteSpace(run.OwnerId);
        var trimmedOwner = run.OwnerId.Trim();
        var reg = JevVerifiers.NormaliseRegistration(run.RegistrationNumber);
        var keyReg = string.IsNullOrWhiteSpace(reg) ? "GENERAL" : reg;
        var now = run.CreatedAt;

        var entry = _cases.GetOrAdd(MakeKey(trimmedOwner, keyReg), _ => new MutableCase
        {
            CaseId = Guid.NewGuid(),
            OwnerId = trimmedOwner,
            RegistrationNumber = keyReg,
            CreatedAt = now,
            UpdatedAt = now
        });

        lock (entry)
        {
            entry.Runs.Add(run with { OwnerId = trimmedOwner, RegistrationNumber = keyReg });
            entry.UpdatedAt = now;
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
                    entry.UpdatedAt));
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
            entry.LatestVehicleJson,
            entry.LatestVerificationJson,
            entry.CreatedAt,
            entry.UpdatedAt,
            entry.Runs.ToArray());
}
