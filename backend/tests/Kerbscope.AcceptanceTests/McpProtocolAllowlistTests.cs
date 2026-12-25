using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using ModelContextProtocol;
using ModelContextProtocol.Client;

namespace Kerbscope.AcceptanceTests;

public sealed class McpProtocolAllowlistTests
{
    [Fact]
    public async Task SubsetAllowedTools_RestrictsListedToolsAndRejectsExcludedToolCallsOverMcpProtocol()
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Mcp:AllowedTools:0", "lookup_obd_code");
        });

        using var httpClient = factory.CreateClient();

        // Confirm /v1/mcp/status reports only the configured subset.
        var statusResponse = await httpClient.GetAsync("/v1/mcp/status");
        statusResponse.EnsureSuccessStatusCode();
        using var statusDoc = JsonDocument.Parse(await statusResponse.Content.ReadAsStringAsync());
        var advertisedTools = statusDoc.RootElement
            .GetProperty("allowedTools")
            .EnumerateArray()
            .Select(e => e.GetString() ?? string.Empty)
            .ToArray();
        Assert.Equal(["lookup_obd_code"], advertisedTools);

        // Connect an official MCP Streamable HTTP client to /mcp.
        var transport = new HttpClientTransport(
            new HttpClientTransportOptions
            {
                Endpoint = new Uri(httpClient.BaseAddress!, "/mcp")
            },
            httpClient);

        await using var mcpClient = await McpClient.CreateAsync(transport);

        // Protocol-level tools/list must expose only lookup_obd_code.
        var tools = await mcpClient.ListToolsAsync();
        Assert.Single(tools);
        Assert.Equal("lookup_obd_code", tools[0].Name);

        // Calling the allowlisted tool succeeds and returns grounded provenance.
        var allowedCall = await mcpClient.CallToolAsync(
            "lookup_obd_code",
            new Dictionary<string, object?> { ["code"] = "P2002" });
        Assert.NotEqual(true, allowedCall.IsError);

        // Calling an excluded tool (dvla_ves_lookup) is rejected at the MCP protocol layer.
        await Assert.ThrowsAnyAsync<McpException>(async () =>
        {
            await mcpClient.CallToolAsync(
                "dvla_ves_lookup",
                new Dictionary<string, object?> { ["registrationNumber"] = "YP17 KRI" });
        });
    }
}
