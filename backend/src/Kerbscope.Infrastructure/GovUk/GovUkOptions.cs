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

    public string BaseUrl { get; set; } = "https://history.mot.api.gov.uk";

    public string? TokenUrl { get; set; }

    public string? ScopeUrl { get; set; } = "https://tapi.dvsa.gov.uk/.default";

    public string? ClientId { get; set; }

    public string? ClientSecret { get; set; }

    public string? ApiKey { get; set; }

    public bool IsConfigured =>
        GovUkKey.IsReal(ApiKey) &&
        GovUkKey.IsReal(ClientId) &&
        GovUkKey.IsReal(ClientSecret) &&
        GovUkKey.IsReal(TokenUrl) &&
        !string.IsNullOrWhiteSpace(ScopeUrl);
}
