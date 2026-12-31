using System.Net;
using Kerbscope.Core.Interfaces;
using Microsoft.Extensions.Logging;

namespace Kerbscope.Infrastructure.GovUk;

/// <summary>Sends one request to DVLA or DVSA and turns every kind of failure into a <see cref="ProviderException"/>.</summary>
internal static class GovUkRequest
{
    /// <summary>One slow provider must not hold a page for long. A retry has to fit inside this too.</summary>
    public static readonly TimeSpan Timeout = TimeSpan.FromSeconds(15);

    /// <summary>The header gives either a number of seconds or a date. A date in the past says nothing useful.</summary>
    public static TimeSpan? WaitAskedFor(HttpResponseMessage response, TimeProvider clock)
    {
        var header = response.Headers.RetryAfter;
        var wait = header?.Delta ?? header?.Date - clock.GetUtcNow();
        return wait > TimeSpan.Zero ? wait : null;
    }

    /// <returns>The answer, or null when the provider has no record (404).</returns>
    public static async Task<T?> ReadAsync<T>(
        string provider,
        Func<CancellationToken, Task<HttpResponseMessage>> send,
        ILogger? logger,
        TimeProvider clock,
        CancellationToken ct,
        bool isSignIn = false)
        where T : class
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limit.CancelAfter(Timeout);
        try
        {
            using var response = await send(limit.Token);
            if (response.StatusCode == HttpStatusCode.NotFound && !isSignIn)
            {
                return null;
            }

            if (!response.IsSuccessStatusCode)
            {
                var failure = response.StatusCode switch
                {
                    // A refused sign-in is about our credentials, never about the plate.
                    HttpStatusCode.BadRequest => isSignIn ? ProviderFailure.AccessRefused : ProviderFailure.InvalidRegistration,
                    HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => ProviderFailure.AccessRefused,
                    HttpStatusCode.TooManyRequests => ProviderFailure.RateLimited,
                    _ => ProviderFailure.Unavailable
                };
                logger?.LogWarning(
                    "{Provider} answered HTTP {StatusCode} ({Failure}).", provider, (int)response.StatusCode, failure);
                throw new ProviderException(provider, failure, WaitAskedFor(response, clock));
            }

            return await response.Content.ReadFromJsonAsync<T>(limit.Token)
                ?? throw new ProviderException(provider, ProviderFailure.Unavailable);
        }
        catch (Exception error) when (error is not ProviderException && !ct.IsCancellationRequested)
        {
            // Only the type is logged and nothing is passed on: the text can hold the address, and so the plate.
            logger?.LogWarning("{Provider} could not be read ({ExceptionType}).", provider, error.GetType().Name);
            throw new ProviderException(provider, ProviderFailure.Unavailable);
        }
    }
}
