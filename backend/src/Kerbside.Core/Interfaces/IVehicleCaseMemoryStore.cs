namespace Kerbside.Core.Interfaces;

public sealed record VehicleCaseRunRecord(
    Guid RunId,
    string RegistrationNumber,
    string AgentId,
    string AgentName,
    string Intent,
    string ReasonCode,
    string Status,
    string UserMessage,
    string Summary,
    bool RequiresHumanApproval,
    string? DraftLetter,
    DateTimeOffset CreatedAt);

public sealed record VehicleCaseFileRecord(
    Guid CaseId,
    string RegistrationNumber,
    string? VehicleSource,
    string? MotSource,
    string? LatestVehicleJson,
    string? LatestVerificationJson,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    IReadOnlyList<VehicleCaseRunRecord> Runs);

public sealed record VehicleCaseSummaryRecord(
    Guid CaseId,
    string RegistrationNumber,
    string? VehicleSource,
    string? MotSource,
    int RunCount,
    DateTimeOffset UpdatedAt);

/// <summary>
/// Durable persistence boundary for Kerbside Vehicle Case Files and specialist agent runs.
/// Backed by PostgreSQL when <c>ConnectionStrings:kerbside</c> is configured (including via Aspire),
/// or by an in-memory store for isolated unit/acceptance runs without a database.
/// </summary>
public interface IVehicleCaseMemoryStore
{
    string StorageMode { get; }

    Task<VehicleCaseFileRecord> UpsertAuditSnapshotAsync(
        string registrationNumber,
        string vehicleSource,
        string motSource,
        string vehicleJson,
        string verificationJson,
        CancellationToken cancellationToken = default);

    Task AppendAgentRunAsync(
        VehicleCaseRunRecord run,
        CancellationToken cancellationToken = default);

    Task<VehicleCaseFileRecord?> GetCaseAsync(
        string registrationNumber,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<VehicleCaseSummaryRecord>> ListRecentCasesAsync(
        int limit = 25,
        CancellationToken cancellationToken = default);
}
