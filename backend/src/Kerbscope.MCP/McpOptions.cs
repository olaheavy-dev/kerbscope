using Microsoft.Extensions.Configuration;

namespace Kerbscope.MCP;

/// <summary>
/// Configuration and allowlist for the Kerbscope Model Context Protocol (MCP) Streamable HTTP server.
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
        "verify_cra_eligibility",
        "verify_pcp_deal"
    ];

    public bool Enabled { get; set; } = true;
    public string ServerUrl { get; set; } = "http://127.0.0.1:8000/mcp";
    public int ConnectionTimeoutSeconds { get; set; } = 15;
    public string[] AllowedTools { get; set; } = DefaultAllowedTools;

    /// <summary>
    /// Reads <see cref="McpOptions"/> from configuration so an explicit <c>Mcp:AllowedTools</c>
    /// subset replaces <see cref="DefaultAllowedTools"/> instead of appending to it.
    /// </summary>
    public static McpOptions BindFrom(IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        var section = configuration.GetSection(SectionName);
        var options = new McpOptions();

        if (bool.TryParse(section[nameof(Enabled)], out var enabled))
        {
            options.Enabled = enabled;
        }

        if (!string.IsNullOrWhiteSpace(section[nameof(ServerUrl)]))
        {
            options.ServerUrl = section[nameof(ServerUrl)]!;
        }

        if (int.TryParse(section[nameof(ConnectionTimeoutSeconds)], out var timeout))
        {
            options.ConnectionTimeoutSeconds = timeout;
        }

        var allowedSection = section.GetSection(nameof(AllowedTools));
        if (allowedSection.Exists())
        {
            options.AllowedTools = allowedSection.GetChildren()
                .Select(c => c.Value ?? string.Empty)
                .ToArray();
        }

        return options;
    }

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
