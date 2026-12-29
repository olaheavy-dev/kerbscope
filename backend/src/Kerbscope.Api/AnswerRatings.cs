using System.Data.Common;
using System.Text.Json.Serialization;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Verifiers;
using Kerbscope.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;

namespace Kerbscope.Api;

/// <summary>
/// One "Was this helpful?". The id is in the body, never in the address, because a server log keeps each
/// address with its exact time. Any other field is refused, so no question or number plate can come along.
/// </summary>
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record AnswerRatingRequest(
    [property: JsonRequired] Guid Id,
    [property: JsonRequired] string Topic,
    [property: JsonRequired] IReadOnlyList<string> FactIds,
    [property: JsonRequired] bool IsHelpful,
    [property: JsonRequired] IReadOnlyList<RatingReason> Reasons);

/// <summary>Takes ratings (#281) and deletes the old ones.</summary>
internal static class AnswerRatings
{
    /// <summary>For everybody together. Each visitor has a limit too (VisitorLimits.cs).</summary>
    private const int MostNewInADay = 2_000;

    /// <summary>The privacy page promises this, so a setting can only make it shorter.</summary>
    private const int MostDaysKept = 90;

    /// <summary>The longest rating we take is about 500 bytes.</summary>
    private const int MostBodyBytes = 4_096;

    private static readonly TimeSpan LongestWait = TimeSpan.FromSeconds(5);

    /// <summary>A live server with no database gets no store, and answers 503.</summary>
    public static void AddAnswerRatings(this WebApplicationBuilder builder, string? connectionString, bool isOurTesting)
    {
        var keepDays = builder.Configuration.GetValue("Ratings:KeepDays", MostDaysKept);
        if (keepDays is < 1 or > MostDaysKept)
        {
            throw new InvalidOperationException(
                $"Ratings:KeepDays must be from 1 to {MostDaysKept}, because the privacy page says that a rating is deleted after {MostDaysKept} days.");
        }

        if (!string.IsNullOrWhiteSpace(connectionString))
        {
            builder.Services.AddSingleton<IAnswerRatingStore>(_ => new PostgresAnswerRatingStore(connectionString));
        }
        else if (isOurTesting)
        {
            builder.Services.AddSingleton<IAnswerRatingStore, InMemoryAnswerRatingStore>();
        }
        else
        {
            return;
        }

        builder.Services.AddHostedService(services => new OldRatingCleanup(
            services.GetRequiredService<IAnswerRatingStore>(),
            services.GetRequiredService<TimeProvider>(),
            keepDays,
            services.GetRequiredService<ILogger<OldRatingCleanup>>()));
    }

    public static void MapAnswerRatings(this WebApplication app) =>
        app.MapPost("/v1/assistant/ratings", async (
            AnswerRatingRequest req,
            [FromServices] IAnswerRatingStore? store,
            TimeProvider clock,
            CancellationToken ct) =>
        {
            if (!IsGood(req))
            {
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["rating"] = ["That rating is not one we can save."] });
            }

            if (store is null)
            {
                return NotSaved(StatusCodes.Status503ServiceUnavailable);
            }

            var rating = new AnswerRating(
                req.Id,
                req.Topic,
                req.FactIds,
                req.IsHelpful,
                [.. req.Reasons.Distinct()],
                JevVerifiers.GetUkToday(clock));
            try
            {
                // A frozen database can take a minute to react to the token, so the wait has its own limit.
                return await SaveAsync(store, rating, ct).WaitAsync(LongestWait, ct)
                    ? Results.NoContent()
                    : NotSaved(StatusCodes.Status429TooManyRequests);
            }
            catch (Exception error)
            {
                ct.ThrowIfCancellationRequested();
                // Only the kind of error, because its text can hold the rating's id.
                app.Logger.LogError(
                    "A rating may not have been saved ({ExceptionType} {SqlState}).",
                    error.GetType().Name,
                    (error as DbException)?.SqlState);
                return NotSaved(StatusCodes.Status503ServiceUnavailable);
            }
        })
        .WithName("RateAnswer")
        .WithMetadata(new VisitorLimit(VisitorAction.Rating))
        .WithMetadata(new RequestSizeLimitAttribute(MostBodyBytes))
        .Produces(StatusCodes.Status204NoContent)
        .ProducesValidationProblem()
        .Produces(StatusCodes.Status429TooManyRequests)
        .Produces(StatusCodes.Status503ServiceUnavailable);

    /// <summary>
    /// Can outlive the wait, so it keeps its own token until it ends. A save that we gave up on is then still
    /// cancelled, and an old "Yes" cannot land after a newer "No".
    /// </summary>
    private static async Task<bool> SaveAsync(IAnswerRatingStore store, AnswerRating rating, CancellationToken ct)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limit.CancelAfter(LongestWait);
        return await store.TrySaveAsync(rating, MostNewInADay, limit.Token);
    }

    private static IResult NotSaved(int status) =>
        Results.Json(new { error = "We could not save that." }, statusCode: status);

    private static bool IsGood(AnswerRatingRequest req) =>
        req.Id != Guid.Empty &&
        KerbscopeAgentCatalog.All.Any(agent => agent.Id == req.Topic) &&
        req.FactIds is { } facts && facts.Count <= AnswerFacts.AllIds.Count && facts.All(AnswerFacts.AllIds.Contains) &&
        req.Reasons is { } reasons && reasons.Count <= Enum.GetValues<RatingReason>().Length && reasons.All(Enum.IsDefined) &&
        // Reasons say what was wrong, so "Yes" has none.
        !(req.IsHelpful && reasons.Count > 0);
}

/// <summary>Deletes old ratings when the server starts, and then once a day.</summary>
internal sealed class OldRatingCleanup(IAnswerRatingStore store, TimeProvider clock, int keepDays, ILogger<OldRatingCleanup> logger)
    : BackgroundService
{
    private static readonly TimeSpan Daily = TimeSpan.FromHours(24);
    private static readonly TimeSpan AfterFailure = TimeSpan.FromMinutes(30);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            var wait = Daily;
            try
            {
                await store.DeleteUpToAsync(JevVerifiers.GetUkToday(clock).AddDays(-keepDays), stoppingToken);
            }
            catch (Exception error)
            {
                // A database that closes as the server stops is no fault, and must not end the host with one.
                if (stoppingToken.IsCancellationRequested)
                {
                    return;
                }

                wait = AfterFailure;
                logger.LogError("Old ratings were not deleted ({ExceptionType}).", error.GetType().Name);
            }

            await Task.Delay(wait, clock, stoppingToken);
        }
    }
}
