namespace Kerbscope.Api;

/// <summary>Where the secret files are (#273). The web server has the same rule, in secrets.ts.</summary>
public static class SecretsFolder
{
    /// <summary>An empty setting counts as no setting.</summary>
    public static string From(string? setting) => string.IsNullOrEmpty(setting) ? "/run/secrets" : setting;
}
