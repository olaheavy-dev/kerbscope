using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Kerbside.Core.Interfaces;

namespace Kerbside.Infrastructure.GovUk;

/// <summary>Sends one request to DVLA or DVSA and turns every kind of failure into a <see cref="ProviderException"/>.</summary>
internal static class GovUkRequest
{
    /// <summary>One slow provider must not hold a page for the 100 seconds that HttpClient waits by default.</summary>
    public static readonly TimeSpan Timeout = TimeSpan.FromSeconds(15);

    /// <returns>The answer, or null when the provider has no record (404).</returns>
    public static async Task<T?> ReadAsync<T>(
        string provider,
        Func<CancellationToken, Task<HttpResponseMessage>> send,
        CancellationToken ct,
        bool badRequestMeansBadPlate = true)
        where T : class
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limit.CancelAfter(Timeout);
        try
        {
            using var response = await send(limit.Token);
            if (response.StatusCode == HttpStatusCode.NotFound)
            {
                return null;
            }

            if (!response.IsSuccessStatusCode)
            {
                var failure = response.StatusCode switch
                {
                    HttpStatusCode.BadRequest when badRequestMeansBadPlate => ProviderFailure.InvalidRegistration,
                    HttpStatusCode.TooManyRequests => ProviderFailure.RateLimited,
                    _ => ProviderFailure.Unavailable
                };
                throw new ProviderException(provider, failure, response.Headers.RetryAfter?.Delta);
            }

            return await response.Content.ReadFromJsonAsync<T>(limit.Token)
                ?? throw new ProviderException(provider, ProviderFailure.Unavailable);
        }
        catch (Exception error) when (
            error is HttpRequestException or JsonException or NotSupportedException or IOException ||
            (error is OperationCanceledException && !ct.IsCancellationRequested))
        {
            // The original error is left out because its text can hold the address, and so the plate.
            throw new ProviderException(provider, ProviderFailure.Unavailable);
        }
    }
}
