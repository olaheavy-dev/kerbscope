using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;

using Microsoft.Extensions.Logging;

namespace Kerbscope.Infrastructure.GovUk;

/// <summary>
/// Live HTTP client for the GOV.UK DVLA Vehicle Enquiry Service (VES) v1 API.
/// Registration numbers are always transmitted in the POST JSON body (never in URLs).
/// </summary>
public sealed class LiveDvlaVesClient : IDvlaVesClient
{
    private readonly HttpClient _httpClient;
    private readonly DvlaVesOptions _options;

    private readonly ILogger? _logger;

    private readonly TimeProvider _clock;

    public LiveDvlaVesClient(
        HttpClient httpClient,
        DvlaVesOptions options,
        ILogger<LiveDvlaVesClient>? logger = null,
        TimeProvider? clock = null)
    {
        _logger = logger;
        _clock = clock ?? TimeProvider.System;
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

        var dto = await GovUkRequest.ReadAsync<DvlaVesResponseDto>("DVLA", token => _httpClient.SendAsync(request, token), _logger, _clock, ct);
        return dto?.ToDomain();
    }
}
