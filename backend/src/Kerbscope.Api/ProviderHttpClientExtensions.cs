using System.Net;
using Kerbscope.Infrastructure.GovUk;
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

    /// <summary>
    /// Keeps every request to this provider, retries included, inside its limit. Call it after
    /// <see cref="UseProviderRetry"/>, because a handler that is added later sits closer to the network.
    /// </summary>
    public static IHttpClientBuilder UseProviderTurns(this IHttpClientBuilder client, string provider, int perSecond)
    {
        // The factory replaces its handlers every few minutes, so the turns have to live outside them.
        client.Services.AddKeyedSingleton(provider, (services, _) => new ProviderTurns(
            provider,
            perSecond,
            services.GetRequiredService<TimeProvider>(),
            services.GetRequiredService<ILogger<ProviderTurns>>()));
        return client.AddHttpMessageHandler(services =>
            new ProviderTurnsHandler(services.GetRequiredKeyedService<ProviderTurns>(provider)));
    }
}
