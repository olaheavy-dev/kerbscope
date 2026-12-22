using System.Collections.Concurrent;
using Kerbside.Core.Interfaces;
using Kerbside.Core.Verifiers;

namespace Kerbside.Infrastructure.Persistence;

/// <summary>
/// Thread-safe in-memory implementation of <see cref="IVehicleCaseMemoryStore"/> used when no
/// PostgreSQL connection string is configured.
/// </summary>
public sealed class InMemoryVehicleCaseMemoryStore : IVehicleCaseMemoryStore
{
    private sealed class MutableCase
    {
        public Guid CaseId { get; init; }
        public required string RegistrationNumber { get; init; }
        public string? VehicleSource { get; set; }
        public string? MotSource { get; set; }
        public string? LatestVehicleJson { get; set; }
        public string? LatestVerificationJson { get; set; }
        public DateTimeOffset CreatedAt { get; init; }
        public DateTimeOffset UpdatedAt { get; set; }
        public List<VehicleCaseRunRecord> Runs { get; } = [];
    }

    private readonly ConcurrentDictionary<string, MutableCase> _cases = new(StringComparer.OrdinalIgnoreCase);

    public string StorageMode => "in-memory";

    public Task<VehicleCaseFileRecord> UpsertAuditSnapshotAsync(
        string registrationNumber,
        string vehicleSource,
        string motSource,
        string vehicleJson,
        string verificationJson,
        CancellationToken cancellationToken = default)
    {
        var reg = JevVerifiers.NormaliseRegistration(registrationNumber);
        var now = DateTimeOffset.UtcNow;

        var entry = _cases.GetOrAdd(reg, key => new MutableCase
        {
            CaseId = Guid.NewGuid(),
            RegistrationNumber = key,
            CreatedAt = now,
            UpdatedAt = now
        });

        lock (entry)
        {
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
        var reg = JevVerifiers.NormaliseRegistration(run.RegistrationNumber);
        var key = string.IsNullOrWhiteSpace(reg) ? "GENERAL" : reg;
        var now = run.CreatedAt;

        var entry = _cases.GetOrAdd(key, k => new MutableCase
        {
            CaseId = Guid.NewGuid(),
            RegistrationNumber = k,
            CreatedAt = now,
            UpdatedAt = now
        });

        lock (entry)
        {
            entry.Runs.Add(run with { RegistrationNumber = key });
            entry.UpdatedAt = now;
        }

        return Task.CompletedTask;
    }

    public Task<VehicleCaseFileRecord?> GetCaseAsync(
        string registrationNumber,
        CancellationToken cancellationToken = default)
    {
        var reg = JevVerifiers.NormaliseRegistration(registrationNumber);
        if (string.IsNullOrWhiteSpace(reg) || !_cases.TryGetValue(reg, out var entry))
        {
            return Task.FromResult<VehicleCaseFileRecord?>(null);
        }

        lock (entry)
        {
            return Task.FromResult<VehicleCaseFileRecord?>(ToRecord(entry));
        }
    }

    public Task<IReadOnlyList<VehicleCaseSummaryRecord>> ListRecentCasesAsync(
        int limit = 25,
        CancellationToken cancellationToken = default)
    {
        var bounded = Math.Clamp(limit, 1, 50);
        var summaries = new List<VehicleCaseSummaryRecord>();

        foreach (var entry in _cases.Values)
        {
            lock (entry)
            {
                summaries.Add(new VehicleCaseSummaryRecord(
                    entry.CaseId,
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
            entry.RegistrationNumber,
            entry.VehicleSource,
            entry.MotSource,
            entry.LatestVehicleJson,
            entry.LatestVerificationJson,
            entry.CreatedAt,
            entry.UpdatedAt,
            entry.Runs.ToArray());
}
