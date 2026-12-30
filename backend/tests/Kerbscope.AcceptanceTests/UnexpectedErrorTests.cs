using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using Kerbscope.Agents.Harness;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using ModelContextProtocol;
using ModelContextProtocol.Client;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;

namespace Kerbscope.AcceptanceTests;

/// <summary>What the person and the log get when the code itself goes wrong (#265).</summary>
public sealed class UnexpectedErrorTests
{
    private const string Secret = "the row for YP17KRI is broken";

    private sealed class BrokenDvla : IDvlaVesClient
    {
        public Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default) =>
            throw new InvalidOperationException(Secret, Inner());

        private static FormatException Inner()
        {
            try
            {
                ThrowInside();
            }
            catch (FormatException error)
            {
                return error;
            }

            throw new UnreachableException();
        }

        private static void ThrowInside() => throw new FormatException(Secret);
    }

    private sealed class LogLines : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Lines { get; } = [];
        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter) =>
            Lines.Enqueue($"{logLevel}: {formatter(state, exception)} {exception}");

        public void Dispose()
        {
        }
    }

    private static WebApplicationFactory<Program> Broken(LogLines logs, string environment) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder => MadeUpCarsTests.AsLive(builder, environment)
            .ConfigureServices(services =>
            {
                services.RemoveAll<IDvlaVesClient>();
                services.AddSingleton<IDvlaVesClient, BrokenDvla>();
                services.AddSingleton<ILoggerProvider>(logs);
            }));

    /// <summary>Breaks as soon as the person has left.</summary>
    private sealed class BreaksWhenThePersonLeaves(Exception error, int fromEvent = 1) : IDvlaVesClient, IAgentRunObserver
    {
        private int _events;

        public TaskCompletionSource Reached { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public async Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default)
        {
            await WaitAsync(ct);
            throw error;
        }

        public async ValueTask OnEventAsync(AgentRunEvent runEvent, CancellationToken cancellationToken = default)
        {
            if (Interlocked.Increment(ref _events) >= fromEvent)
            {
                await WaitAsync(cancellationToken);
                throw error;
            }
        }

        private async Task WaitAsync(CancellationToken ct)
        {
            Reached.TrySetResult();
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(20), ct);
            }
            catch (OperationCanceledException)
            {
                // The person has left.
            }
        }
    }

    /// <summary>
    /// Sends a request over a real connection and drops it when the code is about to break. The test server
    /// has no connection to drop. Stopping the app waits for the request, so every log line is there.
    /// </summary>
    private static async Task<string[]> LogAfterThePersonLeftAsync(
        string environment, string path, string json, BreaksWhenThePersonLeaves breaking)
    {
        var logs = new LogLines();
        await using (var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => MadeUpCarsTests.AsLive(builder, environment)
            .ConfigureServices(services =>
            {
                services.RemoveAll<IDvlaVesClient>();
                services.AddSingleton<IDvlaVesClient>(breaking);
                services.AddSingleton<IAgentRunObserver>(breaking);
                services.AddSingleton<ILoggerProvider>(logs);
            })))
        {
            factory.UseRealServer();
            using var address = factory.CreateClient();
            using var person = new TcpClient();
            await person.ConnectAsync(IPAddress.Loopback, address.BaseAddress!.Port);
            var request = $"POST {path} HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: {json.Length}\r\n\r\n{json}";
            await person.GetStream().WriteAsync(Encoding.ASCII.GetBytes(request));
            await breaking.Reached.Task.WaitAsync(TimeSpan.FromSeconds(10));

            person.LingerState = new LingerOption(true, 0);
            person.Close();
        }

        return [.. logs.Lines];
    }

    private const string Check = """{"registrationNumber":"YP17KRI"}""";
    private const string Ask = """{"message":"Is this car safe?","registrationNumber":"YP17KRI","topic":"History"}""";

    [Theory]
    [InlineData("Production", "/v1/vehicles/audit", Check, 99)]
    [InlineData("Development", "/v1/vehicles/audit", Check, 99)]
    [InlineData("Production", "/v1/assistant/stream", Ask, 1)]
    [InlineData("Production", "/v1/assistant/stream", Ask, 2)]
    [InlineData("Development", "/v1/assistant/stream", Ask, 2)]
    public async Task ErrorAfterThePersonLeft_IsLoggedOnce_WithNothingPrivate(
        string environment, string path, string json, int fromEvent)
    {
        var lines = await LogAfterThePersonLeftAsync(
            environment, path, json, new BreaksWhenThePersonLeaves(new InvalidOperationException(Secret), fromEvent));

        var line = Assert.Single(lines, line => line.StartsWith("Error:", StringComparison.Ordinal));
        Assert.Contains("InvalidOperationException", line, StringComparison.Ordinal);
        Assert.DoesNotContain(lines, each => each.Contains("YP17KRI", StringComparison.OrdinalIgnoreCase));
    }

    [Theory]
    [InlineData("/v1/vehicles/audit", Check, 99)]
    [InlineData("/v1/assistant/stream", Ask, 2)]
    public async Task ThePersonLeaving_IsNoError(string path, string json, int fromEvent)
    {
        var lines = await LogAfterThePersonLeftAsync(
            "Production", path, json, new BreaksWhenThePersonLeaves(new OperationCanceledException(Secret), fromEvent));

        Assert.DoesNotContain(lines, line => line.StartsWith("Error:", StringComparison.Ordinal));
        Assert.DoesNotContain(lines, each => each.Contains("YP17KRI", StringComparison.OrdinalIgnoreCase));
    }

    private const string BrokenAddress = "kerbscope://broken";

    /// <summary>Calls the app as ChatGPT or Claude would, with a tool and a resource that both throw this error.</summary>
    private static async Task WithMcpAsync(Exception error, Func<McpClient, LogLines, Task> check)
    {
        var logs = new LogLines();
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseEnvironment("Development")
            .ConfigureServices(services =>
            {
                services.RemoveAll<IDvlaVesClient>();
                services.AddSingleton<IDvlaVesClient>(new Throws(error));
                services.AddSingleton(McpServerResource.Create(
                    string () => throw error, new McpServerResourceCreateOptions { UriTemplate = BrokenAddress, Name = "broken" }));
                services.AddSingleton<ILoggerProvider>(logs);
            }));
        using var http = factory.CreateClient();
        await using var mcp = await McpClient.CreateAsync(new HttpClientTransport(
            new HttpClientTransportOptions { Endpoint = new Uri(http.BaseAddress!, "/mcp") }, http));

        await check(mcp, logs);

        Assert.DoesNotContain(logs.Lines, each => each.Contains("YP17KRI", StringComparison.OrdinalIgnoreCase));
    }

    private sealed class Throws(Exception error) : IDvlaVesClient
    {
        public Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default) =>
            throw error;
    }

    private static void AssertReferenceIsLogged(string words, string place, LogLines logs)
    {
        Assert.Contains("Kerbscope could not do that.", words, StringComparison.Ordinal);
        var line = Assert.Single(logs.Lines, line => line.StartsWith("Error:", StringComparison.Ordinal));
        Assert.Contains(words.Split("Reference: ")[1], line, StringComparison.Ordinal);
        Assert.Contains(place, line, StringComparison.Ordinal);
    }

    /// <summary>A timeout is an error too, when the caller is still waiting.</summary>
    public static TheoryData<Exception> McpErrors => [new InvalidOperationException(Secret), new TaskCanceledException(Secret)];

    [Theory]
    [MemberData(nameof(McpErrors), DisableDiscoveryEnumeration = true)]
    public Task McpTool_ThatBreaks_GivesAReference_AndNothingPrivateIsLogged(Exception error) =>
        WithMcpAsync(error, async (mcp, logs) =>
        {
            var result = await mcp.CallToolAsync(
                "dvla_ves_lookup", new Dictionary<string, object?> { ["registrationNumber"] = "YP17 KRI" });
            await Assert.ThrowsAnyAsync<McpException>(async () => await mcp.CallToolAsync("YP17KRI"));

            Assert.True(result.IsError);
            var words = Assert.IsType<TextContentBlock>(Assert.Single(result.Content)).Text;
            AssertReferenceIsLogged(words, "MCP tool dvla_ves_lookup", logs);
        });

    [Theory]
    [MemberData(nameof(McpErrors), DisableDiscoveryEnumeration = true)]
    public Task McpResource_ThatBreaks_GivesAReference_AndNothingPrivateIsLogged(Exception error) =>
        WithMcpAsync(error, async (mcp, logs) =>
        {
            var refused = await Assert.ThrowsAnyAsync<McpException>(
                async () => await mcp.ReadResourceAsync(BrokenAddress));

            AssertReferenceIsLogged(refused.Message, "MCP resource", logs);
        });

    [Theory]
    [InlineData("Development", "application/json")]
    [InlineData("Production", "application/json")]
    [InlineData("Production", "text/event-stream")]
    [InlineData("Production", "text/html")]
    public async Task Person_GetsAReference_ThatIsInTheLog_AndNothingPrivate(string environment, string accept)
    {
        var logs = new LogLines();
        await using var factory = Broken(logs, environment);
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/v1/vehicles/audit");
        request.Content = JsonContent.Create(new { registrationNumber = "YP17KRI" });
        request.Headers.Accept.ParseAdd(accept);

        var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.True(response.Headers.CacheControl?.NoStore);
        var body = await response.Content.ReadAsStringAsync();
        using var problem = JsonDocument.Parse(body);
        Assert.Equal(500, problem.RootElement.GetProperty("status").GetInt32());
        var reference = problem.RootElement.GetProperty("traceId").GetString();
        Assert.False(string.IsNullOrWhiteSpace(reference));
        foreach (var inside in new[] { "YP17KRI", Secret, "Exception", "BrokenDvla" })
        {
            Assert.DoesNotContain(inside, body, StringComparison.OrdinalIgnoreCase);
        }

        var line = Assert.Single(logs.Lines, line => line.StartsWith("Error:", StringComparison.Ordinal));
        Assert.Contains(reference, line, StringComparison.Ordinal);
        Assert.Contains("InvalidOperationException", line, StringComparison.Ordinal);
        Assert.Contains("FormatException", line, StringComparison.Ordinal);
        Assert.Contains("ThrowInside", line, StringComparison.Ordinal);
        Assert.Contains("/v1/vehicles/audit", line, StringComparison.Ordinal);
        Assert.Contains(nameof(BrokenDvla), line, StringComparison.Ordinal);
        Assert.DoesNotContain(logs.Lines, each => each.Contains("YP17KRI", StringComparison.OrdinalIgnoreCase));
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task UnreadableRequest_StaysA400_AndIsNoError(string environment)
    {
        var logs = new LogLines();
        await using var factory = Broken(logs, environment);
        using var client = factory.CreateClient();
        using var broken = new StringContent("{ not json", Encoding.UTF8, "application/json");

        var response = await client.PostAsync("/v1/vehicles/audit", broken);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(await response.Content.ReadAsStringAsync());
        Assert.DoesNotContain(logs.Lines, line => line.StartsWith("Error:", StringComparison.Ordinal));
    }

    /// <summary>Works for the first event, so the stream has started, and then breaks.</summary>
    private sealed class BreaksLater : IAgentRunObserver
    {
        private int _events;

        public ValueTask OnEventAsync(AgentRunEvent runEvent, CancellationToken cancellationToken = default) =>
            Interlocked.Increment(ref _events) > 1 ? throw new InvalidOperationException(Secret) : ValueTask.CompletedTask;
    }

    [Fact]
    public async Task StreamThatBreaksHalfway_EndsWithoutAResult_AndIsLoggedWithNothingPrivate()
    {
        var logs = new LogLines();
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.ConfigureServices(services =>
            {
                services.AddSingleton<IAgentRunObserver, BreaksLater>();
                services.AddSingleton<ILoggerProvider>(logs);
            }));
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync(
            "/v1/assistant/stream",
            new { message = "Is this car safe?", registrationNumber = "YP17KRI", topic = "History" });

        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains("event: ", body, StringComparison.Ordinal);
        Assert.DoesNotContain("event: final-result", body, StringComparison.Ordinal);
        Assert.DoesNotContain(Secret, body, StringComparison.Ordinal);
        var line = Assert.Single(logs.Lines, line => line.StartsWith("Error:", StringComparison.Ordinal));
        Assert.Contains("InvalidOperationException", line, StringComparison.Ordinal);
        Assert.Contains("/v1/assistant/stream", line, StringComparison.Ordinal);

        // The last event has the reference and nothing else, so the person can quote it (#355).
        var last = body.TrimEnd().Split("\n\n")[^1].Split("\ndata: ");
        Assert.Equal("event: error", last[0]);
        using var sent = JsonDocument.Parse(last[1]);
        var only = Assert.Single(sent.RootElement.EnumerateObject());
        Assert.Equal("traceId", only.Name);
        Assert.Contains($"Unexpected error {only.Value.GetString()} at ", line, StringComparison.Ordinal);
        Assert.DoesNotContain(logs.Lines, each => each.Contains("YP17KRI", StringComparison.OrdinalIgnoreCase));
    }
}
