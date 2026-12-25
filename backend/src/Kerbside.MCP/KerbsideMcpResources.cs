using System.Text.Json;
using ModelContextProtocol.Server;

namespace Kerbside.MCP;

/// <summary>
/// MCP resource publishing Kerbside's capabilities, OGL 3.0 grounding sources,
/// and read-only safety boundaries at kerbside://capabilities.
/// </summary>
[McpServerResourceType]
public sealed class KerbsideMcpResources(McpOptions options)
{
    private static readonly string[] Boundaries =
    [
        "read-only tools only; no external email sending or dealer contact without HITL approval",
        "no arbitrary SQL or filesystem access",
        "UK registration numbers are redacted from telemetry and HTTP logs",
        "deterministic JEV verifiers own all mileage, VAT, and CRA 2015 date math"
    ];

    [McpServerResource(
        UriTemplate = "kerbside://capabilities",
        Name = "kerbside-capabilities",
        Title = "Kerbside MCP capabilities",
        MimeType = "application/json")]
    public string GetCapabilities() => JsonSerializer.Serialize(new
    {
        service = "Kerbside",
        version = "1.0",
        transport = "Streamable HTTP",
        access = "read-only UK vehicle data, deterministic JEV verification, and OGL 3.0 knowledge retrieval",
        tools = options.AllowedTools,
        grounding = new
        {
            retrieval = "hybrid-rrf",
            licence = "Open Government Licence v3.0",
            citations = true,
            insufficientEvidenceRefusal = true
        },
        boundaries = Boundaries
    });
}
