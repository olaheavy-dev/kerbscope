namespace Kerbside.Infrastructure.GovUk;

public sealed class DvlaVesOptions
{
    public const string SectionName = "DvlaVes";

    public string BaseUrl { get; set; } = "https://driver-vehicle-licensing.api.gov.uk";

    public string? ApiKey { get; set; }

    public bool IsConfigured => !string.IsNullOrWhiteSpace(ApiKey);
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
