namespace Kerbscope.Infrastructure.GovUk;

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

    public bool IsConfigured => !string.IsNullOrWhiteSpace(EffectiveApiKey);
}

public sealed class DvsaMotOptions
{
    public const string SectionName = "DvsaMot";

    public string BaseUrl { get; set; } = "https://history.mot.api.gov.uk";

    public string? TokenUrl { get; set; }

    public string? ScopeUrl { get; set; } = "https://tapi.dvsa.gov.uk/.default";

    public string? ClientId { get; set; }

    public string? ClientSecret { get; set; }

    public string? ApiKey { get; set; }

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(ApiKey) &&
        !string.IsNullOrWhiteSpace(ClientId) &&
        !string.IsNullOrWhiteSpace(ClientSecret) &&
        !string.IsNullOrWhiteSpace(TokenUrl) &&
        !string.IsNullOrWhiteSpace(ScopeUrl);
}
