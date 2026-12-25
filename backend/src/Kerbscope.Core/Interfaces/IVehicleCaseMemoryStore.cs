namespace Kerbscope.Core.Interfaces;

public sealed record VehicleCaseRunRecord(
    Guid RunId,
    string OwnerId,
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
    string OwnerId,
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
    string OwnerId,
    string RegistrationNumber,
    string? VehicleSource,
    string? MotSource,
    int RunCount,
    DateTimeOffset UpdatedAt);

/// <summary>
/// Durable persistence boundary for owner-scoped Kerbscope Vehicle Case Files and specialist runs.
/// Backed by PostgreSQL when <c>ConnectionStrings:kerbscope</c> is configured (including via Aspire),
/// or by an in-memory store for isolated unit/acceptance runs without a database.
/// </summary>
public interface IVehicleCaseMemoryStore
{
    string StorageMode { get; }

    /// <param name="keepSavedCheck">
    /// True after an outage: a check that is already saved stays. The store decides this in the same
    /// step as the write, so a full check saved at the same moment is never replaced.
    /// </param>
    Task<VehicleCaseFileRecord> UpsertAuditSnapshotAsync(
        string ownerId,
        string registrationNumber,
        string vehicleSource,
        string motSource,
        string vehicleJson,
        string verificationJson,
        bool keepSavedCheck = false,
        CancellationToken cancellationToken = default);

    Task AppendAgentRunAsync(
        VehicleCaseRunRecord run,
        CancellationToken cancellationToken = default);

    Task<VehicleCaseFileRecord?> GetCaseAsync(
        string ownerId,
        string registrationNumber,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<VehicleCaseSummaryRecord>> ListRecentCasesAsync(
        string ownerId,
        int limit = 25,
        CancellationToken cancellationToken = default);
}
