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
    string? Make,
    string? Model,
    DateOnly? MotExpiryDate,
    DateOnly? CheckedOn,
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
    DateTimeOffset UpdatedAt,
    string? Make,
    string? Model,
    DateOnly? MotExpiryDate,
    DateOnly? CheckedOn);

/// <summary>
/// Our short result of one check, which a saved car keeps until the person deletes it. It never holds the
/// records from DVLA or DVSA. The table has a column for our short answer too, which is empty until there is
/// a line that the server can give.
/// </summary>
/// <param name="MotExpiryDate">The MOT's last day, or null when there is none or it is not known.</param>
/// <param name="CheckedOn">The UK day of the check.</param>
public sealed record SavedCar(
    string RegistrationNumber,
    string VehicleSource,
    string MotSource,
    string? Make,
    string? Model,
    DateOnly? MotExpiryDate,
    DateOnly CheckedOn);

/// <param name="Car">What is saved now.</param>
/// <param name="KeptEarlier">True when an earlier save stayed, and this one was not written.</param>
public sealed record SaveCarResult(SavedCar Car, bool KeptEarlier);

/// <summary>
/// Durable persistence boundary for owner-scoped Kerbscope Vehicle Case Files and specialist runs.
/// Backed by PostgreSQL when <c>ConnectionStrings:kerbscope</c> is configured (including via Aspire),
/// or by an in-memory store for isolated unit/acceptance runs without a database.
/// </summary>
public interface IVehicleCaseMemoryStore
{
    string StorageMode { get; }

    /// <param name="keepSavedCheck">
    /// True after an outage: a car that was saved with DVSA stays, and one that was saved without it is
    /// replaced. The store decides this in the same step as the write, so a full save made at the same
    /// moment is never replaced.
    /// </param>
    Task<SaveCarResult> SaveCarAsync(
        string ownerId,
        SavedCar car,
        bool keepSavedCheck = false,
        CancellationToken cancellationToken = default);

    /// <summary>Saves all the runs or none. A run whose id is already saved stays as it is.</summary>
    Task AppendAgentRunsAsync(
        IReadOnlyList<VehicleCaseRunRecord> runs,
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
