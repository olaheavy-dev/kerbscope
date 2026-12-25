using System.Net;
using Microsoft.Extensions.Http.Resilience;
using Polly;

namespace Kerbscope.Api;

internal static class ProviderHttpClientExtensions
{
    /// <summary>
    /// Replaces the shared retry rules for DVLA and DVSA with one quick retry. The shared rules send
    /// up to four requests even when told to slow down, and can wait longer than our own time limit.
    /// </summary>
    public static IHttpClientBuilder UseProviderRetry(this IHttpClientBuilder client)
    {
#pragma warning disable EXTEXP0001 // The documented way to replace the defaults for one client is still marked experimental.
        client.RemoveAllResilienceHandlers();
#pragma warning restore EXTEXP0001
        client.AddResilienceHandler("provider", pipeline => pipeline.AddRetry(new HttpRetryStrategyOptions
        {
            MaxRetryAttempts = 1,
            Delay = TimeSpan.FromMilliseconds(500),
            ShouldRetryAfterHeader = false,
            ShouldHandle = attempt => ValueTask.FromResult(
                attempt.Outcome.Exception is HttpRequestException ||
                attempt.Outcome.Result?.StatusCode >= HttpStatusCode.InternalServerError)
        }));
        return client;
    }
}
