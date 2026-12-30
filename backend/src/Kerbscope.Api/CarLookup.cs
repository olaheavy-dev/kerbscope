using System.Globalization;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;
using Kerbscope.Infrastructure.GovUk;

namespace Kerbscope.Api;

/// <summary>One car as DVLA and DVSA give it, with our own checks of it.</summary>
public sealed record CheckedCar(
    DvlaVehicleRecord Vehicle,
    DvsaMotProfile? MotProfile,
    bool MotUnavailable,
    MileageAndUlezReport Verification,
    AuditProvenance Provenance);

/// <summary>The car check that the audit shows and that a save keeps, so both give the same result.</summary>
public static class CarLookup
{
    /// <returns>The car, or the reply that says why there is none. Exactly one of the two is null.</returns>
    public static async Task<(CheckedCar? Car, IResult? Refusal)> CheckAsync(
        HttpContext httpContext,
        VehicleAuditRequest req,
        IDvlaVesClient dvla,
        IDvsaMotClient dvsa,
        DvlaVesOptions dvlaOpts,
        DvsaMotOptions dvsaOpts,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.RegistrationNumber))
        {
            return (null, Results.ValidationProblem(new Dictionary<string, string[]>
            {
                [nameof(req.RegistrationNumber)] = ["A UK vehicle registration number is required."]
            }));
        }

        DvlaVehicleRecord? vehicle;
        try
        {
            vehicle = await dvla.LookupVehicleAsync(req.RegistrationNumber, ct);
        }
        catch (ProviderException error) when (error.Failure == ProviderFailure.InvalidRegistration)
        {
            return (null, Results.BadRequest(new { error = error.Message }));
        }
        catch (ProviderException error)
        {
            return (null, Unavailable(httpContext, error));
        }

        if (vehicle is null)
        {
            // Without a DVLA key nobody asked DVLA, so the plate itself may be right.
            // The sample cars are there only when neither service has a key.
            return (null, Results.NotFound(new
            {
                error = dvlaOpts.IsConfigured
                    ? "We could not find that number plate. Check it and try again."
                    : dvsaOpts.IsConfigured
                        ? "This copy of Kerbscope is not connected to DVLA, so it cannot look up any car."
                        : "This copy of Kerbscope has only a few sample cars, and that number plate is not one of them."
            }));
        }

        // The car still shows without DVSA, and the page says that its MOT history was not checked.
        DvsaMotProfile? motProfile = null;
        var motUnavailable = false;
        try
        {
            motProfile = await dvsa.GetVehicleMotProfileAsync(req.RegistrationNumber, ct);
        }
        // The visitor's own limit is not an outage of DVSA.
        catch (ProviderException error) when (error.Failure == ProviderFailure.DailyLimit)
        {
            return (null, Unavailable(httpContext, error));
        }
        catch (ProviderException)
        {
            motUnavailable = true;
        }

        if (string.Equals(vehicle.Model, "Unknown", StringComparison.OrdinalIgnoreCase) &&
            !string.IsNullOrWhiteSpace(motProfile?.Model))
        {
            vehicle = vehicle with { Model = motProfile.Model };
        }

        if (string.Equals(vehicle.BodyArchetype, "unknown", StringComparison.OrdinalIgnoreCase))
        {
            var classifiedArchetype = VehicleArchetypeClassifier.Classify(vehicle.Make, vehicle.Model);
            if (!string.Equals(classifiedArchetype, "unknown", StringComparison.OrdinalIgnoreCase))
            {
                vehicle = vehicle with { BodyArchetype = classifiedArchetype };
            }
        }

        var verification = JevVerifiers.VerifyMileageAndUlez(motProfile?.Tests ?? [], vehicle);
        var anyLive = dvlaOpts.IsConfigured || dvsaOpts.IsConfigured;
        var vehicleSource = dvlaOpts.IsConfigured ? (dvlaOpts.UsesTestCars ? "live-uat" : "live-production") : (anyLive ? "unconfigured" : "mock");
        var motSource = motUnavailable ? "unavailable" : dvsaOpts.IsConfigured ? "live" : (anyLive ? "unconfigured" : "mock");
        var fetchedAtUtc = DvsaMotProfile.OlderFetch(vehicle, motProfile);
        var provenance = new AuditProvenance(vehicleSource, motSource, fetchedAtUtc);
        return (new CheckedCar(vehicle, motProfile, motUnavailable, verification, provenance), null);
    }

    /// <summary>The visitor's own limit answers as the limiter does, and every other failure as an outage.</summary>
    private static IResult Unavailable(HttpContext httpContext, ProviderException error)
    {
        // The day's limit has no wait to give: its words say "after midnight".
        if (error.Failure != ProviderFailure.DailyLimit)
        {
            var wait = error.RetryAfter ?? TimeSpan.FromMinutes(1);
            httpContext.Response.Headers.RetryAfter = Math.Ceiling(wait.TotalSeconds).ToString(CultureInfo.InvariantCulture);
        }

        return Results.Json(
            new { error = error.Message, title = error.Title, line = error.Line },
            statusCode: error.Failure == ProviderFailure.DailyLimit
                ? StatusCodes.Status429TooManyRequests
                : StatusCodes.Status503ServiceUnavailable);
    }
}
