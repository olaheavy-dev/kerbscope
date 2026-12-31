using Kerbscope.Core.Models;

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
    DateTimeOffset CreatedAt)
{
    /// <summary>
    /// The conversation that a saved run is in, set by the store. Null in one from before conversations had an id.
    /// </summary>
    public Guid? ConversationId { get; init; }
}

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
    string? Colour,
    string? BodyArchetype,
    ShortAnswer? ShortAnswer,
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
    DateOnly? CheckedOn,
    string? Colour,
    string? BodyArchetype,
    ShortAnswer? ShortAnswer);

/// <param name="Cars">
/// The newest first. One with no <c>CheckedOn</c> holds only a saved conversation. Of those there are at most
/// <see cref="SavedLimits.Conversations"/>, the newest. Every saved car is here, also when the limit is lower now.
/// </param>
/// <param name="HasMore">True when some are left out.</param>
public sealed record SavedCases(IReadOnlyList<VehicleCaseSummaryRecord> Cars, bool HasMore, int AnswersWithNoCar)
{
    /// <summary>Stands in place of a number plate for the answers about no car.</summary>
    public const string NoCar = "GENERAL";

    /// <summary>The list of both stores: every saved car, and the newest of those that only have a conversation.</summary>
    public static SavedCases Of(IReadOnlyList<VehicleCaseSummaryRecord> cars, SavedLimits limits, int answersWithNoCar)
    {
        var onlyTalkedAbout = cars.Where(car => car.CheckedOn is null).OrderByDescending(car => car.UpdatedAt).ToArray();
        return new SavedCases(
            [
                .. cars.Where(car => car.CheckedOn is not null)
                    .Concat(onlyTalkedAbout.Take(limits.Conversations))
                    .OrderByDescending(car => car.UpdatedAt)
            ],
            onlyTalkedAbout.Length > limits.Conversations,
            answersWithNoCar);
    }

    /// <summary>The one person whose runs these are, or null when there is no run. Both stores check a save with it.</summary>
    public static string? OwnerOf(Guid conversationId, IReadOnlyList<VehicleCaseRunRecord> runs)
    {
        ArgumentNullException.ThrowIfNull(runs);
        if (conversationId == Guid.Empty)
        {
            throw new ArgumentException("A conversation needs an id of its own.", nameof(conversationId));
        }

        foreach (var run in runs)
        {
            ArgumentException.ThrowIfNullOrWhiteSpace(run.OwnerId);
        }

        var owners = runs.Select(run => run.OwnerId.Trim()).Distinct(StringComparer.Ordinal).ToArray();
        return owners.Length > 1
            ? throw new ArgumentException("One conversation belongs to one person.", nameof(runs))
            : owners.SingleOrDefault();
    }
}

/// <summary>
/// Our short result of one check, which a saved car keeps until the person deletes it. It never holds the
/// records from DVLA or DVSA.
/// </summary>
/// <param name="MotExpiryDate">The MOT's last day, or null when there is none or it is not known.</param>
/// <param name="CheckedOn">The UK day of the check.</param>
/// <param name="Colour">As DVLA records it, or null when it is not known.</param>
/// <param name="BodyArchetype">Our word for the shape, such as "hatchback", or null when it is not known.</param>
/// <param name="ShortAnswer">Null when the save came without one.</param>
public sealed record SavedCar(
    string RegistrationNumber,
    string VehicleSource,
    string MotSource,
    string? Make,
    string? Model,
    DateOnly? MotExpiryDate,
    DateOnly CheckedOn,
    string? Colour = null,
    string? BodyArchetype = null,
    ShortAnswer? ShortAnswer = null);

/// <param name="Car">What is saved now. Null when the person has the most cars already, so nothing was written.</param>
/// <param name="KeptEarlier">True when an earlier save stayed, and this one was not written.</param>
public sealed record SaveCarResult(SavedCar? Car, bool KeptEarlier);

public enum SaveConversationResult
{
    /// <summary>Every answer is saved now. Those that were saved before stay as they were.</summary>
    Saved,
    /// <summary>It would be one conversation more than a person may keep. Nothing was written.</summary>
    TooManyConversations,
    /// <summary>It would be more answers than one conversation may hold. Nothing was written.</summary>
    TooManyAnswers
}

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
    /// <remarks>A car that is saved already can always be saved again. One more than the limit is refused.</remarks>
    Task<SaveCarResult> SaveCarAsync(
        string ownerId,
        SavedCar car,
        bool keepSavedCheck = false,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Saves all the runs or none, for the one person who owns them. A run whose id is already saved stays as it
    /// is, also in its own conversation, and does not count again.
    /// </summary>
    /// <param name="conversationId">
    /// Made by the browser, so it means something only together with the person. Another person's conversation
    /// with the same id is another conversation.
    /// </param>
    Task<SaveConversationResult> SaveConversationAsync(
        Guid conversationId,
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

    /// <summary>
    /// Deletes the person's answers of one conversation, under every car. A car of it that then has nothing saved goes
    /// too. A saved car stays, and so does every row that the conversation was never in. Nothing happens when the person has no such conversation.
    /// </summary>
    Task DeleteConversationAsync(string ownerId, Guid conversationId, CancellationToken cancellationToken = default);

    Task DeleteAllAsync(string ownerId, CancellationToken cancellationToken = default);
}
