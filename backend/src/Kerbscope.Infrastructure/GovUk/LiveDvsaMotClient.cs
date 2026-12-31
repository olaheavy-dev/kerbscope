using System.Net.Http.Headers;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;

using Microsoft.Extensions.Logging;

namespace Kerbscope.Infrastructure.GovUk;

/// <summary>
/// Thread-safe OAuth 2.0 Client Credentials token provider for the GOV.UK DVSA MOT History v6 API.
/// Caches the access token in memory and refreshes 60 seconds before expiry.
/// </summary>
public sealed class DvsaOAuthTokenProvider : IDisposable
{
    private static readonly TimeSpan RefreshSkew = TimeSpan.FromSeconds(60);

    /// <summary>After a failed sign-in, everyone gets the same answer for this long instead of waiting in turn.</summary>
    private static readonly TimeSpan FailurePause = TimeSpan.FromSeconds(30);

    private readonly HttpClient _httpClient;
    private readonly DvsaMotOptions _options;
    private readonly TimeProvider _timeProvider;
    private readonly SemaphoreSlim _lock = new(1, 1);

    // Requests read these without the lock, so the two values of each are saved together, in one step.
    private volatile SignIn? _signIn;
    private volatile FailedSignIn? _failure;
    private readonly ILogger? _logger;

    public DvsaOAuthTokenProvider(
        HttpClient httpClient,
        DvsaMotOptions options,
        TimeProvider? timeProvider = null,
        ILogger<DvsaOAuthTokenProvider>? logger = null)
    {
        _logger = logger;
        _httpClient = httpClient;
        _options = options;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    public async Task<string> GetAccessTokenAsync(CancellationToken ct = default)
    {
        var now = _timeProvider.GetUtcNow();
        if (_signIn is { } saved && now < saved.RefreshAtUtc)
        {
            return saved.Token;
        }

        ThrowIfFailedRecently(now);
        if (!await _lock.WaitAsync(GovUkRequest.Timeout, ct))
        {
            throw new ProviderException("DVSA", ProviderFailure.Unavailable);
        }

        try
        {
            now = _timeProvider.GetUtcNow();
            if (_signIn is { } savedMeanwhile && now < savedMeanwhile.RefreshAtUtc)
            {
                return savedMeanwhile.Token;
            }

            ThrowIfFailedRecently(now);

            if (!_options.IsConfigured)
            {
                throw new InvalidOperationException("DVSA MOT History OAuth credentials are not configured.");
            }

            using var form = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["grant_type"] = "client_credentials",
                ["client_id"] = _options.ClientId!,
                ["client_secret"] = _options.ClientSecret!,
                ["scope"] = _options.ScopeUrl!
            });

            var tokenDto = await GovUkRequest.ReadAsync<DvsaOAuthTokenResponseDto>(
                "DVSA",
                limit => _httpClient.PostAsync(_options.TokenUrl, form, limit),
                _logger,
                _timeProvider,
                ct,
                isSignIn: true);

            if (string.IsNullOrWhiteSpace(tokenDto?.AccessToken))
            {
                throw new ProviderException("DVSA", ProviderFailure.Unavailable);
            }

            var lifetimeSeconds = Math.Max(60, tokenDto.ExpiresInSeconds);
            _signIn = new SignIn(tokenDto.AccessToken, now.AddSeconds(lifetimeSeconds) - RefreshSkew);
            return tokenDto.AccessToken;
        }
        catch (ProviderException failure)
        {
            _failure = new FailedSignIn(failure, _timeProvider.GetUtcNow() + FailurePause);
            throw;
        }
        finally
        {
            _lock.Release();
        }
    }

    private void ThrowIfFailedRecently(DateTimeOffset now)
    {
        if (_failure is { } last && now < last.UntilUtc)
        {
            throw new ProviderException(last.Error.Provider, last.Error.Failure, last.Error.RetryAfter);
        }
    }

    public void Dispose() => _lock.Dispose();

    private sealed record SignIn(string Token, DateTimeOffset RefreshAtUtc)
    {
        /// <summary>The generated text would hold the token.</summary>
        public override string ToString() => nameof(SignIn);
    }

    private sealed record FailedSignIn(ProviderException Error, DateTimeOffset UntilUtc);
}

/// <summary>
/// Live HTTP client for the GOV.UK DVSA MOT History API v6.
/// </summary>
public sealed class LiveDvsaMotClient : IDvsaMotClient
{
    private readonly HttpClient _httpClient;
    private readonly DvsaOAuthTokenProvider _tokenProvider;
    private readonly ILogger? _logger;
    private readonly DvsaMotOptions _options;

    private readonly TimeProvider _clock;

    public LiveDvsaMotClient(
        HttpClient httpClient,
        DvsaOAuthTokenProvider tokenProvider,
        DvsaMotOptions options,
        ILogger<LiveDvsaMotClient>? logger = null,
        TimeProvider? clock = null)
    {
        _logger = logger;
        _clock = clock ?? TimeProvider.System;
        _httpClient = httpClient;
        _tokenProvider = tokenProvider;
        _options = options;
    }

    public async Task<IReadOnlyList<MotTestRecord>> GetMotHistoryAsync(string registrationNumber, CancellationToken ct = default)
    {
        var profile = await GetVehicleMotProfileAsync(registrationNumber, ct);
        return profile?.Tests ?? [];
    }

    public async Task<DvsaMotProfile?> GetVehicleMotProfileAsync(string registrationNumber, CancellationToken ct = default)
    {
        var normalised = JevVerifiers.NormaliseRegistration(registrationNumber);
        if (string.IsNullOrWhiteSpace(normalised))
        {
            return null;
        }

        var token = await _tokenProvider.GetAccessTokenAsync(ct);
        var path = $"/v1/trade/vehicles/registration/{Uri.EscapeDataString(normalised)}";

        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Headers.Add("x-api-key", _options.ApiKey);

        var dto = await GovUkRequest.ReadAsync<DvsaMotVehicleDto>("DVSA", limit => _httpClient.SendAsync(request, limit), _logger, _clock, ct);
        return dto?.ToDomain();
    }
}
