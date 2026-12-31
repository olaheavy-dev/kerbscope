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
    IReadOnlyList<VehicleCaseRunRecord> Runs)
{
    /// <summary>The most runs that a read of one car gives: the newest.</summary>
    public const int MostRuns = 200;

    /// <summary>All the saved runs, which can be more than <see cref="Runs"/>.</summary>
    public int RunCount { get; init; }
}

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

/// <param name="Cars">The newest first. One with no <c>CheckedOn</c> holds only a saved conversation.</param>
/// <param name="HasMore">True when older cars are saved too.</param>
public sealed record SavedCases(IReadOnlyList<VehicleCaseSummaryRecord> Cars, bool HasMore, int AnswersWithNoCar)
{
    public const int MostCars = 50;

    /// <summary>Stands in place of a number plate for the answers about no car.</summary>
    public const string NoCar = "GENERAL";
}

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

    /// <summary>The newest saved cars, and how many answers with no car there are.</summary>
    Task<SavedCases> ListSavedAsync(string ownerId, CancellationToken cancellationToken = default);

    /// <summary>
    /// Deletes one car with its answers. <see cref="SavedCases.NoCar"/> deletes the answers with no car. Nothing
    /// happens when the person has no such car.
    /// </summary>
    Task DeleteCarAsync(string ownerId, string registrationNumber, CancellationToken cancellationToken = default);

    Task DeleteAllAsync(string ownerId, CancellationToken cancellationToken = default);
}
