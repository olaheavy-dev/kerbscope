using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.Api;

/// <summary>
/// Lists, opens and deletes what a person saved (#565). The caller has checked the sign-in. Nothing here says
/// whether another person has a car, and no reply names the owner.
/// </summary>
public static class SavedRecords
{
    public const string NotLoaded = "Could not load that just now. Try again.";
    public const string NotDeleted = "Could not delete just now. Try again.";
    public const string NoSuchCar = "There is no saved car with that number plate.";

    private static Action<string, string?> ReadFailure(ILogger logger) => (kind, state) =>
        logger.LogError("Saved records could not be read ({ExceptionType} {SqlState}).", kind, state);

    public static async Task<IResult> ListAsync(IVehicleCaseMemoryStore store, string ownerId, ILogger logger, CancellationToken ct)
    {
        var saved = await CaseSaving.TryAsync(limit => store.ListSavedAsync(ownerId, limit), ReadFailure(logger), ct);
        return saved is null
            ? Failed(NotLoaded)
            : Results.Ok(new SavedCarsResponse(
                [
                    .. saved.Cars.Select(car => new SavedCarItem(
                        car.RegistrationNumber, car.Make, car.Model, car.MotExpiryDate, car.CheckedOn,
                        car.Colour, car.BodyArchetype, car.ShortAnswer, car.RunCount))
                ],
                saved.HasMore,
                saved.AnswersWithNoCar));
    }

    public static async Task<IResult> OpenCarAsync(
        IVehicleCaseMemoryStore store, string ownerId, string? plate, ILogger logger, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(plate))
        {
            return PlateIsRequired();
        }

        if (Car(plate) is not { } reg)
        {
            return NotFound();
        }

        var read = await ReadAsync(store, ownerId, reg, logger, ct);
        if (read is null)
        {
            return Failed(NotLoaded);
        }

        return read.File is { } file
            ? Results.Ok(new OpenCarResponse(
                new SavedCarItem(
                    file.RegistrationNumber, file.Make, file.Model, file.MotExpiryDate, file.CheckedOn,
                    file.Colour, file.BodyArchetype, file.ShortAnswer, file.RunCount),
                Answers(file),
                HasMore(file)))
            : NotFound();
    }

    public static async Task<IResult> OpenNoCarAsync(IVehicleCaseMemoryStore store, string ownerId, ILogger logger, CancellationToken ct)
    {
        var read = await ReadAsync(store, ownerId, SavedCases.NoCar, logger, ct);
        return read is null
            ? Failed(NotLoaded)
            : Results.Ok(new SavedAnswersResponse(Answers(read.File), read.File?.RunCount ?? 0, HasMore(read.File)));
    }

    /// <summary>The same reply whether there was such a car or not.</summary>
    public static Task<IResult> DeleteCarAsync(
        IVehicleCaseMemoryStore store, string ownerId, string? plate, ILogger logger, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(plate))
        {
            return Task.FromResult(PlateIsRequired());
        }

        return Car(plate) is { } reg
            ? DeleteAsync(limit => store.DeleteCarAsync(ownerId, reg, limit), logger, ct)
            : Task.FromResult(Results.NoContent());
    }

    public static Task<IResult> DeleteNoCarAsync(IVehicleCaseMemoryStore store, string ownerId, ILogger logger, CancellationToken ct) =>
        DeleteAsync(limit => store.DeleteCarAsync(ownerId, SavedCases.NoCar, limit), logger, ct);

    /// <summary>The same reply whether the person has such a conversation or not.</summary>
    public static Task<IResult> DeleteConversationAsync(
        IVehicleCaseMemoryStore store, string ownerId, Guid? conversationId, ILogger logger, CancellationToken ct) =>
        conversationId is { } id && id != Guid.Empty
            ? DeleteAsync(limit => store.DeleteConversationAsync(ownerId, id, limit), logger, ct)
            : Task.FromResult(CaseSaving.ConversationIsRequired());

    public static Task<IResult> DeleteAllAsync(IVehicleCaseMemoryStore store, string ownerId, ILogger logger, CancellationToken ct) =>
        DeleteAsync(limit => store.DeleteAllAsync(ownerId, limit), logger, ct);

    private static async Task<IResult> DeleteAsync(Func<CancellationToken, Task> delete, ILogger logger, CancellationToken ct)
    {
        var done = await CaseSaving.TryAsync<object>(
            async limit =>
            {
                await delete(limit);
                return true;
            },
            (kind, state) => logger.LogError("Something may not have been deleted ({ExceptionType} {SqlState}).", kind, state),
            ct);
        return done is null ? Failed(NotDeleted) : Results.NoContent();
    }

    /// <summary>What was read. The file is null when nothing is saved under the key.</summary>
    private sealed record Read(VehicleCaseFileRecord? File);

    /// <summary>Null when the read did not work.</summary>
    private static Task<Read?> ReadAsync(
        IVehicleCaseMemoryStore store, string ownerId, string key, ILogger logger, CancellationToken ct) =>
        CaseSaving.TryAsync(
            async limit => new Read(await store.GetCaseAsync(ownerId, key, limit)), ReadFailure(logger), ct);

    /// <summary>The plate as it is saved, or null when the words cannot name a car.</summary>
    private static string? Car(string plate)
    {
        var reg = JevVerifiers.NormaliseRegistration(plate);
        return reg.Length is 0 or > SaveSeals.LongestPlate || reg == SavedCases.NoCar ? null : reg;
    }

    private static bool HasMore(VehicleCaseFileRecord? file) => file is not null && file.RunCount > file.Runs.Count;

    private static IReadOnlyList<SavedAnswerItem> Answers(VehicleCaseFileRecord? file) =>
    [
        .. (file?.Runs ?? []).Select(run => new SavedAnswerItem(
            run.ConversationId, run.UserMessage, run.Summary, run.AgentName, run.ReasonCode, run.Status, run.RequiresHumanApproval,
            run.DraftLetter, run.CreatedAt))
    ];

    private static IResult PlateIsRequired() => Results.ValidationProblem(new Dictionary<string, string[]>
    {
        [nameof(VehicleAuditRequest.RegistrationNumber)] = ["A UK vehicle registration number is required."]
    });

    private static IResult NotFound() => Results.NotFound(new { error = NoSuchCar });

    private static IResult Failed(string words) =>
        Results.Json(new { error = words }, statusCode: StatusCodes.Status503ServiceUnavailable);
}
