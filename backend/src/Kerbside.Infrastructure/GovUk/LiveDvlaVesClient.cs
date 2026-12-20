using System.Net;
using System.Net.Http.Json;
using Kerbside.Core.Interfaces;
using Kerbside.Core.Models;
using Kerbside.Core.Verifiers;

namespace Kerbside.Infrastructure.GovUk;

/// <summary>
/// Live HTTP client for the GOV.UK DVLA Vehicle Enquiry Service (VES) v1 API.
/// Registration numbers are always transmitted in the POST JSON body (never in URLs).
/// </summary>
public sealed class LiveDvlaVesClient : IDvlaVesClient
{
    private readonly HttpClient _httpClient;
    private readonly DvlaVesOptions _options;

    public LiveDvlaVesClient(HttpClient httpClient, DvlaVesOptions options)
    {
        _httpClient = httpClient;
        _options = options;
    }

    public async Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default)
    {
        var normalised = JevVerifiers.NormaliseRegistration(registrationNumber);
        if (string.IsNullOrWhiteSpace(normalised))
        {
            return null;
        }

        if (!_options.IsConfigured)
        {
            throw new InvalidOperationException("DVLA VES API key is not configured.");
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, "/vehicle-enquiry/v1/vehicles")
        {
            Content = JsonContent.Create(new DvlaVesRequestDto(normalised))
        };
        request.Headers.Add("x-api-key", _options.EffectiveApiKey);

        using var response = await _httpClient.SendAsync(request, ct);
        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }

        response.EnsureSuccessStatusCode();
        var dto = await response.Content.ReadFromJsonAsync<DvlaVesResponseDto>(cancellationToken: ct);
        return dto?.ToDomain();
    }
}
