namespace Kerbscope.Infrastructure.GovUk;

internal static class GovUkKey
{
    /// <summary>False for an empty setting, and for the words that <c>.env.example</c> has in its place.</summary>
    public static bool IsReal(string? value) =>
        !string.IsNullOrWhiteSpace(value) && !value.Contains("replace-with-", StringComparison.OrdinalIgnoreCase);
}

public sealed class DvlaVesOptions
{
    public const string SectionName = "DvlaVes";

    /// <summary>
    /// Selects which DVLA VES environment to call: "production" (default) or "uat" (test).
    /// </summary>
    public string Environment { get; set; } = "production";

    public string ProductionBaseUrl { get; set; } = "https://driver-vehicle-licensing.api.gov.uk";

    public string? ProductionApiKey { get; set; }

    public string UatBaseUrl { get; set; } = "https://uat.driver-vehicle-licensing.api.gov.uk";

    public string? UatApiKey { get; set; }

    // Legacy single-environment properties kept for direct override compatibility.
    // ReSharper disable once UnusedAutoPropertyAccessor.Global (set from configuration)
    public string? BaseUrl { get; set; }

    public string? ApiKey { get; set; }

    public bool IsUat => string.Equals(Environment?.Trim(), "uat", StringComparison.OrdinalIgnoreCase);

    public string EffectiveBaseUrl =>
        !string.IsNullOrWhiteSpace(BaseUrl)
            ? BaseUrl.Trim()
            : (IsUat ? UatBaseUrl : ProductionBaseUrl);

    /// <summary>True for DVLA's test service, whichever setting names it. Its cars are not real.</summary>
    public bool UsesTestCars =>
        IsUat || EffectiveBaseUrl.Contains("://uat.", StringComparison.OrdinalIgnoreCase);

    public string? EffectiveApiKey =>
        !string.IsNullOrWhiteSpace(ApiKey)
            ? ApiKey.Trim()
            : (IsUat ? UatApiKey : ProductionApiKey)?.Trim();

    public bool IsConfigured => GovUkKey.IsReal(EffectiveApiKey);
}

public sealed class DvsaMotOptions
{
    public const string SectionName = "DvsaMot";

    // Each value is trimmed as it is set. A secret file with a Windows line ending keeps a "\r" (#273),
    // and a header cannot hold one.

    public string BaseUrl { get; set => field = value.Trim(); } = "https://history.mot.api.gov.uk";

    public string? TokenUrl { get; set => field = value?.Trim(); }

    public string? ScopeUrl { get; set => field = value?.Trim(); } = "https://tapi.dvsa.gov.uk/.default";

    public string? ClientId { get; set => field = value?.Trim(); }

    public string? ClientSecret { get; set => field = value?.Trim(); }

    public string? ApiKey { get; set => field = value?.Trim(); }

    public bool IsConfigured => MissingSetting is null;

    public string? MissingSetting
    {
        get
        {
            if (!GovUkKey.IsReal(ApiKey)) return "DvsaMot__ApiKey";
            if (!GovUkKey.IsReal(ClientId)) return "DvsaMot__ClientId";
            if (!GovUkKey.IsReal(ClientSecret)) return "DvsaMot__ClientSecret";
            if (!GovUkKey.IsReal(TokenUrl)) return "DvsaMot__TokenUrl";
            return string.IsNullOrWhiteSpace(ScopeUrl) ? "DvsaMot__ScopeUrl" : null;
        }
    }
}
