using System.Collections.Concurrent;
using System.Net;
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

namespace Kerbscope.AcceptanceTests;

/// <summary>What the person and the log get when the code itself goes wrong (#265).</summary>
public sealed class UnexpectedErrorTests
{
    private const string Secret = "the row for YP17KRI is broken";

    private sealed class BrokenDvla : IDvlaVesClient
    {
        public Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default) =>
            throw new InvalidOperationException(Secret, new FormatException(Secret));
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
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseEnvironment(environment)
            .ConfigureServices(services =>
            {
                services.RemoveAll<IDvlaVesClient>();
                services.AddSingleton<IDvlaVesClient, BrokenDvla>();
                services.AddSingleton<ILoggerProvider>(logs);
            }));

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
        Assert.DoesNotContain(logs.Lines, each => each.Contains("YP17KRI", StringComparison.OrdinalIgnoreCase));
    }
}
