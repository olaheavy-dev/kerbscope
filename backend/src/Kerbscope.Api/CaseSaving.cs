using System.Data.Common;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.Api;

/// <summary>Saves a car when the person asks. A save that did not work never looks like one that did.</summary>
public static class CaseSaving
{
    /// <summary>The person waits for the save, so a database that does not answer gets only this long.</summary>
    private static readonly TimeSpan LongestWait = TimeSpan.FromSeconds(5);

    /// <summary>The words of the approved design (docs/design-review/2026-review/sign-in/direction-a.html).</summary>
    public const string Failed = "Could not save just now. Try again.";

    /// <summary>Saves our short result of the car, and replies with what is saved now.</summary>
    public static async Task<IResult> SaveAsync(
        IVehicleCaseMemoryStore store,
        string ownerId,
        CheckedCar car,
        TimeProvider clock,
        ILogger logger,
        CancellationToken ct)
    {
        var result = await TrySaveAsync(
            // An outage must not replace a fuller save that was made earlier.
            limit => store.SaveCarAsync(ownerId, ShortResult(car, clock), keepSavedCheck: car.MotUnavailable, limit),
            logger,
            ct);
        if (result is null)
        {
            return Results.Json(new { error = Failed }, statusCode: StatusCodes.Status503ServiceUnavailable);
        }

        var saved = result.Car;
        return Results.Ok(new SaveCarResponse(
            saved.RegistrationNumber, saved.Make, saved.Model, saved.MotExpiryDate, saved.CheckedOn, result.KeptEarlier));
    }

    /// <summary>What a saved car keeps. The day is the day of the records, which can be from yesterday's check.</summary>
    private static SavedCar ShortResult(CheckedCar car, TimeProvider clock)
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
            car.Provenance.FetchedAtUtc is { } fetched ? JevVerifiers.ToUkDate(fetched) : today);
    }

    private static string? Recorded(string value) =>
        string.IsNullOrWhiteSpace(value) || value.Equals("Unknown", StringComparison.OrdinalIgnoreCase) ? null : value;

    /// <summary>
    /// The save's result, or null when it did not work in time. Only the kind of error is logged, because its text
    /// can hold a number plate or a question.
    /// </summary>
    public static async Task<T?> TrySaveAsync<T>(Func<CancellationToken, Task<T>> save, ILogger logger, CancellationToken ct)
        where T : class
    {
        try
        {
            // A frozen database can take a minute to react to the token, so the wait has its own limit.
            return await RunAsync(save, ct).WaitAsync(LongestWait, ct);
        }
        catch (Exception error)
        {
            // After a cancel, only the cancel goes on. The save's own error can hold private text.
            ct.ThrowIfCancellationRequested();
            // "May", because the database can finish the write after we stop waiting.
            logger.LogError(
                "A car may not have been saved ({ExceptionType} {SqlState}).",
                error.GetType().Name,
                (error as DbException)?.SqlState);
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
