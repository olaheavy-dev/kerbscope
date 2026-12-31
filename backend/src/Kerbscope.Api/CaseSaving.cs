using System.Data.Common;
using System.Security.Cryptography;
using System.Text;
using Kerbscope.Agents.Harness;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.Api;

/// <summary>Saves a car or a conversation when the person asks. A save that did not work never looks like one that did.</summary>
public static class CaseSaving
{
    /// <summary>The person waits for the save, so a database that does not answer gets only this long.</summary>
    private static readonly TimeSpan LongestWait = TimeSpan.FromSeconds(5);

    /// <summary>The words of the approved design (docs/design-review/2026-review/sign-in/direction-a.html).</summary>
    public const string Failed = "Could not save just now. Try again.";

    public const string TooOldOrChanged = "This conversation can no longer be saved. Ask your question again to save it.";

    // The codes that tell the page which of the refusals it is. They are part of the API, so they stay the same.
    public const string AnswersRefused = "answers-refused";
    public const string TooManyCars = "too-many-cars";
    public const string TooManyConversations = "too-many-conversations";
    public const string ConversationFull = "conversation-full";

    /// <summary>Saves answers whose seals are already checked. All of them are saved, or none.</summary>
    public static async Task<IResult> SaveConversationAsync(
        IVehicleCaseMemoryStore store,
        string ownerId,
        Guid conversationId,
        IReadOnlyList<SealedAnswer> answers,
        SavedLimits limits,
        ILogger logger,
        CancellationToken ct)
    {
        VehicleCaseRunRecord[] runs =
        [
            .. answers.Select(answer => new VehicleCaseRunRecord(
                OwnRunId(ownerId, answer.RunId), ownerId, answer.RegistrationNumber, answer.AgentId, answer.AgentName,
                answer.Intent, answer.ReasonCode, answer.Status, answer.Question, answer.Summary,
                answer.RequiresHumanApproval, answer.DraftLetter, answer.MadeAt.ToUniversalTime()))
        ];
        var saved = await TrySaveAsync<object>(
            async limit => await store.SaveConversationAsync(conversationId, runs, limit),
            logger,
            ct);
        return saved switch
        {
            null => NotSaved(),
            SaveConversationResult.TooManyConversations => Refused(
                $"You can keep up to {limits.Conversations} conversations. Delete some to save another.", TooManyConversations),
            SaveConversationResult.TooManyAnswers => Refused(
                $"One conversation can keep up to {limits.AnswersInAConversation} answers. Start a new one to save more.",
                ConversationFull),
            _ => Results.NoContent()
        };
    }

    /// <summary>
    /// The id of one person's copy of an answer. The same person who saves it again changes nothing. A seal names
    /// no person, so another one, such as the next to use a shared computer, gets a copy of their own and learns
    /// nothing about the first.
    /// </summary>
    private static Guid OwnRunId(string ownerId, Guid runId) =>
        // The answer's id has a fixed length, so no two pairs give the same text.
        new(SHA256.HashData(Encoding.UTF8.GetBytes($"{runId:N}{ownerId}")).AsSpan(0, 16));

    /// <summary>The seals of a conversation are old, or something in it was changed.</summary>
    public static IResult AnswersNotOurs() => Refused(TooOldOrChanged, AnswersRefused);

    public static IResult ConversationIsRequired() => Results.ValidationProblem(new Dictionary<string, string[]>
    {
        [nameof(SaveConversationRequest.ConversationId)] = ["Send the id of the conversation."]
    });

    private static IResult Refused(string words, string code) =>
        Results.Json(new SaveRefusal(words, code), statusCode: StatusCodes.Status409Conflict);

    private static IResult NotSaved() =>
        Results.Json(new { error = Failed }, statusCode: StatusCodes.Status503ServiceUnavailable);

    /// <summary>Saves our short result of the car, and replies with what is saved now.</summary>
    public static async Task<IResult> SaveAsync(
        IVehicleCaseMemoryStore store,
        string ownerId,
        CheckedCar car,
        ShortAnswer? answer,
        SavedLimits limits,
        TimeProvider clock,
        ILogger logger,
        CancellationToken ct)
    {
        var result = await TrySaveAsync(
            // An outage must not replace a fuller save that was made earlier.
            limit => store.SaveCarAsync(ownerId, ShortResult(car, answer, clock), keepSavedCheck: car.MotUnavailable, limit),
            logger,
            ct);
        if (result is null)
        {
            return NotSaved();
        }

        if (result.Car is not { } saved)
        {
            return Refused($"You can keep up to {limits.Cars} cars. Delete one to save another.", TooManyCars);
        }

        return Results.Ok(new SaveCarResponse(
            saved.RegistrationNumber, saved.Make, saved.Model, saved.MotExpiryDate, saved.CheckedOn,
            saved.Colour, saved.BodyArchetype, saved.ShortAnswer, result.KeptEarlier));
    }

    /// <summary>What a saved car keeps. The day is the day of the records, which can be from yesterday's check.</summary>
    private static SavedCar ShortResult(CheckedCar car, ShortAnswer? answer, TimeProvider clock)
    {
        var today = JevVerifiers.GetUkToday(clock);
        var vehicle = car.Vehicle;
        return new SavedCar(
            vehicle.RegistrationNumber,
            car.Provenance.VehicleSource,
            car.Provenance.MotSource,
            Recorded(vehicle.Make),
            Recorded(vehicle.Model),
            JevVerifiers.MotValidUntil(vehicle.MotStatus, vehicle.MotExpiryDate, car.MotProfile?.Tests ?? [], today),
            car.Provenance.FetchedAtUtc is { } fetched ? JevVerifiers.ToUkDate(fetched) : today,
            Recorded(vehicle.Colour),
            Recorded(vehicle.BodyArchetype),
            answer);
    }

    private static string? Recorded(string value) =>
        string.IsNullOrWhiteSpace(value) || value.Equals("Unknown", StringComparison.OrdinalIgnoreCase) ? null : value;

    public static Task<T?> TrySaveAsync<T>(Func<CancellationToken, Task<T>> save, ILogger logger, CancellationToken ct)
        where T : class =>
        // "May", because the database can finish the write after we stop waiting.
        TryAsync(
            save,
            (kind, state) => logger.LogError("Something may not have been saved ({ExceptionType} {SqlState}).", kind, state),
            ct);

    /// <summary>
    /// The call's result, or null when it did not work in time. Only the kind of error is logged, because its text
    /// can hold a number plate or a question.
    /// </summary>
    public static async Task<T?> TryAsync<T>(
        Func<CancellationToken, Task<T>> call, Action<string, string?> log, CancellationToken ct)
        where T : class
    {
        try
        {
            // A frozen database can take a minute to react to the token, so the wait has its own limit.
            return await RunAsync(call, ct).WaitAsync(LongestWait, ct);
        }
        catch (Exception error)
        {
            // After a cancel, only the cancel goes on. The call's own error can hold private text.
            ct.ThrowIfCancellationRequested();
            log(error.GetType().Name, (error as DbException)?.SqlState);
            return null;
        }
    }

    /// <summary>Can outlive the wait, so it keeps its own token until it ends.</summary>
    private static async Task<T> RunAsync<T>(Func<CancellationToken, Task<T>> save, CancellationToken ct)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limit.CancelAfter(LongestWait);
        return await save(limit.Token);
    }
}
