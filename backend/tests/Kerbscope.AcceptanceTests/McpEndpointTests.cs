using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Kerbscope.AcceptanceTests;

/// <summary>The tools for other assistants are for our own testing until somebody can sign in (#272).</summary>
public sealed class McpEndpointTests
{
    private static WebApplicationFactory<Program> Server(string environment, string? enabled = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            MadeUpCarsTests.AsLive(builder, environment);
            if (enabled is not null)
            {
                builder.UseSetting("Mcp:EndpointEnabled", enabled);
            }
        });

    /// <summary>The first message that an MCP client sends.</summary>
    private static HttpRequestMessage Call(HttpMethod method)
    {
        var request = new HttpRequestMessage(method, "/mcp");
        request.Headers.Add("Accept", ["application/json", "text/event-stream"]);
        if (method == HttpMethod.Post)
        {
            request.Content = new StringContent(
                """{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}""",
                Encoding.UTF8,
                "application/json");
        }
        return request;
    }

    private static async Task<bool> SaysItIsOnAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<JsonElement>("/v1/mcp/status")).GetProperty("enabled").GetBoolean();

    [Theory]
    [InlineData("Production", null)]
    [InlineData("Production", "false")]
    [InlineData("Production", "")]
    [InlineData("Staging", null)]
    [InlineData("Demo", null)]
    public async Task OutsideOurOwnTesting_ItIsOff(string environment, string? enabled)
    {
        await using var factory = Server(environment, enabled);
        using var client = factory.CreateClient();

        foreach (var method in (HttpMethod[])[HttpMethod.Get, HttpMethod.Post, HttpMethod.Delete])
        {
            Assert.Equal(HttpStatusCode.NotFound, (await client.SendAsync(Call(method))).StatusCode);
        }
        Assert.False(await SaysItIsOnAsync(client));
    }

    [Fact]
    public async Task OutsideOurOwnTesting_TheSettingForTheToolsDoesNotOpenIt()
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            MadeUpCarsTests.AsLive(builder).UseSetting("Mcp:Enabled", "true"));
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.NotFound, (await client.SendAsync(Call(HttpMethod.Post))).StatusCode);
    }

    [Theory]
    [InlineData("Development", "Mcp:EndpointEnabled")]
    [InlineData("Testing", "Mcp:EndpointEnabled")]
    [InlineData("Testing", "Mcp:Enabled")]
    public async Task InOurOwnTesting_ASettingTurnsItOff(string environment, string setting)
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.UseEnvironment(environment).UseSetting(setting, "false"));
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.NotFound, (await client.SendAsync(Call(HttpMethod.Post))).StatusCode);
    }

    /// <summary>Our own assistant runs the same tools inside the server, so the endpoint's setting leaves them.</summary>
    [Theory]
    [InlineData(null)]
    [InlineData("false")]
    [InlineData("true")]
    public async Task WhateverTheEndpointSettingSays_OurOwnAssistantKeepsItsTools(string? enabled)
    {
        await using var factory = Server("Production", enabled);
        using var client = factory.CreateClient();

        var body = await client.GetFromJsonAsync<JsonElement>("/v1/assistant/agents");

        Assert.All(body.GetProperty("specialists").EnumerateArray(),
            specialist => Assert.NotEqual(0, specialist.GetProperty("effectiveTools").GetArrayLength()));
    }

    /// <summary>No sign-in exists yet, so every call is refused.</summary>
    [Theory]
    [InlineData("Production")]
    [InlineData("Staging")]
    public async Task TurnedOnOutsideOurOwnTesting_ItRefusesACallWithoutSignIn(string environment)
    {
        await using var factory = Server(environment, "true");
        using var client = factory.CreateClient();

        var request = Call(HttpMethod.Post);
        request.Headers.Add("X-Dev-User", "anyone");
        request.Headers.Add("Authorization", "Bearer made-up");

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.SendAsync(request)).StatusCode);
        // The server takes no other method here, so nothing runs for one.
        foreach (var method in (HttpMethod[])[HttpMethod.Get, HttpMethod.Delete])
        {
            Assert.Equal(HttpStatusCode.MethodNotAllowed, (await client.SendAsync(Call(method))).StatusCode);
        }
        Assert.True(await SaysItIsOnAsync(client));
        // The rest of the API asks for no sign-in, as before.
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/v1/vehicles/sample-cars")).StatusCode);
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Testing")]
    public async Task InOurOwnTesting_ItIsOnWithoutSignIn(string environment)
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder.UseEnvironment(environment));
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Call(HttpMethod.Post))).StatusCode);
    }
}
