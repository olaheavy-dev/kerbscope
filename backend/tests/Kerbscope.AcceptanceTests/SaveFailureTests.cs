using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using Kerbscope.Core.Interfaces;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;

namespace Kerbscope.AcceptanceTests;

/// <summary>A signed-in person still gets the result when the database does not work (#264).</summary>
public sealed class SaveFailureTests
{
    private const string Plate = "YP17KRI";
    private const string Question = "What does the advisory on my brakes mean?";
    private const string Secret = "row for YP17KRI was refused";

    private sealed class BrokenStore(Func<CancellationToken, Task> fail) : IVehicleCaseMemoryStore
    {
        public string StorageMode => "broken";

        public async Task<VehicleCaseFileRecord> UpsertAuditSnapshotAsync(
            string ownerId, string registrationNumber, string vehicleSource, string motSource, string vehicleJson,
            string verificationJson, bool keepSavedCheck = false, CancellationToken cancellationToken = default)
        {
            await fail(cancellationToken);
            throw new InvalidOperationException(Secret);
        }

        public Task AppendAgentRunAsync(VehicleCaseRunRecord run, CancellationToken cancellationToken = default) =>
            fail(cancellationToken);

        public Task<VehicleCaseFileRecord?> GetCaseAsync(
            string ownerId, string registrationNumber, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<IReadOnlyList<VehicleCaseSummaryRecord>> ListRecentCasesAsync(
            string ownerId, int limit = 25, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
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

    private static async Task<(HttpStatusCode Status, string Body, LogLines Logs)> PostAsync(
        string path, object request, Func<CancellationToken, Task> fail)
    {
        var logs = new LogLines();
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<IVehicleCaseMemoryStore>();
                services.AddSingleton<IVehicleCaseMemoryStore>(new BrokenStore(fail));
                services.AddSingleton<ILoggerProvider>(logs);
            }));
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", "driver-1");
        var response = await client.PostAsJsonAsync(path, request);
        return (response.StatusCode, await response.Content.ReadAsStringAsync(), logs);
    }

    private static void AssertLoggedWithoutPrivateData(LogLines logs)
    {
        Assert.Contains(logs.Lines, line => line.StartsWith("Error:", StringComparison.Ordinal)
            && line.Contains("could not be saved", StringComparison.Ordinal));
        Assert.DoesNotContain(logs.Lines, line => line.Contains(Plate, StringComparison.OrdinalIgnoreCase)
            || line.Contains(Question, StringComparison.Ordinal)
            || line.Contains(Secret, StringComparison.Ordinal));
    }

    private static Task Refuse(CancellationToken _) => throw new InvalidOperationException(Secret);

    /// <summary>A database that never answers.</summary>
    private static Task Hang(CancellationToken ct) => Task.Delay(Timeout.Infinite, ct);

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task CarCheck_IsShown_WhenItCannotBeSaved(bool hangs)
    {
        var (status, body, logs) = await PostAsync(
            "/v1/vehicles/audit", new { registrationNumber = Plate }, hangs ? Hang : Refuse);

        Assert.Equal(HttpStatusCode.OK, status);
        using var json = JsonDocument.Parse(body);
        Assert.Equal("FORD", json.RootElement.GetProperty("vehicle").GetProperty("make").GetString());
        AssertLoggedWithoutPrivateData(logs);
    }

    [Fact]
    public async Task Answer_IsShown_WhenItCannotBeSaved()
    {
        var (status, body, logs) = await PostAsync(
            "/v1/assistant/run", new { message = Question, registrationNumber = Plate, topic = "History" }, Refuse);

        Assert.Equal(HttpStatusCode.OK, status);
        using var json = JsonDocument.Parse(body);
        Assert.False(string.IsNullOrWhiteSpace(json.RootElement.GetProperty("summary").GetString()));
        AssertLoggedWithoutPrivateData(logs);
    }

    [Fact]
    public async Task StreamedAnswer_IsFinished_WhenItCannotBeSaved()
    {
        var (status, body, logs) = await PostAsync(
            "/v1/assistant/stream", new { message = Question, registrationNumber = Plate, topic = "History" }, Refuse);

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Contains("event: final-result", body, StringComparison.Ordinal);
        AssertLoggedWithoutPrivateData(logs);
    }

    [Fact]
    public async Task Save_StillStops_WhenThePersonCancels()
    {
        using var cancelled = new CancellationTokenSource();
        var logs = new LogLines();
        var saving = Kerbscope.Api.CaseSaving.TrySaveAsync(Hang, logs, cancelled.Token);

        await cancelled.CancelAsync();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => saving);
        Assert.Empty(logs.Lines);
    }
}
