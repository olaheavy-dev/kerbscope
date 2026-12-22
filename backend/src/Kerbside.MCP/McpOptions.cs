namespace Kerbside.MCP;

/// <summary>
/// Configuration and allowlist for the Kerbside Model Context Protocol (MCP) Streamable HTTP server.
/// </summary>
public sealed class McpOptions
{
    public const string SectionName = "Mcp";

    public static readonly string[] DefaultAllowedTools =
    [
        "dvla_ves_lookup",
        "dvsa_mot_history",
        "lookup_obd_code",
        "search_uk_knowledge",
        "verify_mileage_and_ulez",
        "verify_quote_math",
        "verify_cra_eligibility"
    ];

    public bool Enabled { get; init; } = true;
    public string ServerUrl { get; init; } = "http://127.0.0.1:8000/mcp";
    public int ConnectionTimeoutSeconds { get; init; } = 15;
    public string[] AllowedTools { get; init; } = DefaultAllowedTools;

    public void Validate()
    {
        if (!Enabled)
        {
            return;
        }

        if (!Uri.TryCreate(ServerUrl, UriKind.Absolute, out var uri) ||
            uri.Scheme is not ("http" or "https"))
        {
            throw new InvalidOperationException("Mcp:ServerUrl must be an absolute HTTP or HTTPS URL.");
        }

        if (ConnectionTimeoutSeconds is < 1 or > 120)
        {
            throw new InvalidOperationException("Mcp:ConnectionTimeoutSeconds must be between 1 and 120.");
        }

        if (AllowedTools.Length == 0 || AllowedTools.Any(string.IsNullOrWhiteSpace))
        {
            throw new InvalidOperationException("Mcp:AllowedTools must contain at least one valid tool name.");
        }

        if (AllowedTools.Distinct(StringComparer.Ordinal).Count() != AllowedTools.Length)
        {
            throw new InvalidOperationException("Mcp:AllowedTools cannot contain duplicate tool names.");
        }

        var known = new HashSet<string>(DefaultAllowedTools, StringComparer.Ordinal);
        var unknown = AllowedTools.FirstOrDefault(t => !known.Contains(t));
        if (unknown is not null)
        {
            throw new InvalidOperationException($"Mcp:AllowedTools contains unrecognized tool '{unknown}'.");
        }
    }
}
