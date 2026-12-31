using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Text.Json;
using Kerbscope.Api;
using Kerbscope.Core.Interfaces;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// A save that does not work says so (#559), and nothing else needs the database, so checking a car and asking
/// go on without it (#264).
/// </summary>
public sealed class SaveFailureTests
{
    private const string Plate = "YP17KRI";
    private const string Question = "What does the advisory on my brakes mean?";
    private const string Secret = "row for YP17KRI was refused";
    private const string SaveConversation = "/v1/cases/save-conversation";

    private sealed class BrokenStore(Func<CancellationToken, Task> fail) : IVehicleCaseMemoryStore
    {
        public string StorageMode => "broken";

        public async Task<SaveCarResult> SaveCarAsync(
            string ownerId, SavedCar car, bool keepSavedCheck = false, CancellationToken cancellationToken = default)
        {
            await fail(cancellationToken);
            throw new InvalidOperationException(Secret);
        }

        public async Task<SaveConversationResult> SaveConversationAsync(
            Guid conversationId, IReadOnlyList<VehicleCaseRunRecord> runs, CancellationToken cancellationToken = default)
        {
            await fail(cancellationToken);
            throw new InvalidOperationException(Secret);
        }

        public async Task<VehicleCaseFileRecord?> GetCaseAsync(
            string ownerId, string registrationNumber, CancellationToken cancellationToken = default)
        {
            await fail(cancellationToken);
            throw new InvalidOperationException(Secret);
        }

        public async Task<SavedCases> ListSavedAsync(string ownerId, CancellationToken cancellationToken = default)
        {
            await fail(cancellationToken);
            throw new InvalidOperationException(Secret);
        }

        public Task DeleteCarAsync(string ownerId, string registrationNumber, CancellationToken cancellationToken = default) =>
            fail(cancellationToken);

        public Task DeleteConversationAsync(string ownerId, Guid conversationId, CancellationToken cancellationToken = default) =>
            fail(cancellationToken);

        public Task DeleteAllAsync(string ownerId, CancellationToken cancellationToken = default) => fail(cancellationToken);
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
        if (path == SaveConversation)
        {
            // Only an answer with this server's own seal reaches the database.
            using var asked = await client.PostAsJsonAsync("/v1/assistant/run", request);
            var seal = JsonElement.Parse(await asked.Content.ReadAsStringAsync()).GetProperty("saveSeal");
            request = new { conversationId = Guid.NewGuid(), answers = new[] { seal } };
        }

        var response = await client.PostAsJsonAsync(path, request);
        return (response.StatusCode, await response.Content.ReadAsStringAsync(), logs);
    }

    private static void AssertLoggedWithoutPrivateData(LogLines logs)
    {
        Assert.Contains(logs.Lines, line => line.StartsWith("Error:", StringComparison.Ordinal)
            && line.Contains("may not have been saved", StringComparison.Ordinal));
        Assert.DoesNotContain(logs.Lines, line => line.Contains(Plate, StringComparison.OrdinalIgnoreCase)
            || line.Contains(Question, StringComparison.Ordinal)
            || line.Contains(Secret, StringComparison.Ordinal));
    }

    private static Task Refuse(CancellationToken _) => throw new InvalidOperationException(Secret);

    private static void AssertSaysItFailed(HttpStatusCode status, string body)
    {
        Assert.Equal(HttpStatusCode.ServiceUnavailable, status);
        Assert.Equal("Could not save just now. Try again.", JsonElement.Parse(body).GetProperty("error").GetString());
        Assert.DoesNotContain(Secret, body, StringComparison.Ordinal);
    }

    /// <summary>For a car, only the plate. For a conversation, the question that is asked first.</summary>
    private static readonly object Saved = new { message = Question, registrationNumber = Plate, topic = "History" };

    [Theory]
    [InlineData("/v1/cases/save-car")]
    [InlineData(SaveConversation)]
    public async Task ASaveThatIsRefused_SaysSo(string path)
    {
        var (status, body, logs) = await PostAsync(path, Saved, Refuse);

        AssertSaysItFailed(status, body);
        AssertLoggedWithoutPrivateData(logs);
    }

    /// <summary>A frozen database does not react to the token either, so this save does not.</summary>
    [Theory]
    [InlineData("/v1/cases/save-car")]
    [InlineData(SaveConversation)]
    public async Task ASaveThatFreezes_SaysSoInTime(string path)
    {
        var toldToStop = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var waited = new Stopwatch();
        var (status, body, logs) = await PostAsync(path, Saved, async token =>
        {
            waited.Start();
            await using var stop = token.Register(() => toldToStop.TrySetResult());
            await Task.Delay(TimeSpan.FromSeconds(40), CancellationToken.None);
        });

        Assert.InRange(waited.Elapsed, TimeSpan.FromSeconds(4), TimeSpan.FromSeconds(20));
        AssertSaysItFailed(status, body);
        AssertLoggedWithoutPrivateData(logs);
        await toldToStop.Task.WaitAsync(TimeSpan.FromSeconds(10));
    }

    /// <summary>No check or question reaches the database, so a broken one changes nothing for them.</summary>
    [Theory]
    [InlineData("/v1/vehicles/audit", "FORD")]
    [InlineData("/v1/assistant/run", "summary")]
    [InlineData("/v1/assistant/stream", "event: final-result")]
    public async Task AResult_DoesNotWaitForABrokenDatabase(string path, string expected)
    {
        var (status, body, logs) = await PostAsync(
            path, new { message = Question, registrationNumber = Plate, topic = "History" },
            _ => Task.Delay(TimeSpan.FromSeconds(40), CancellationToken.None));

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Contains(expected, body, StringComparison.Ordinal);
        Assert.DoesNotContain(logs.Lines, line => line.Contains("may not have been saved", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Save_StillStops_WhenThePersonCancels(bool failsAfterwards)
    {
        using var cancelled = new CancellationTokenSource();
        var logs = new LogLines();
        var saving = CaseSaving.TrySaveAsync<string>(
            async token =>
            {
                if (!failsAfterwards)
                {
                    await Task.Delay(TimeSpan.FromSeconds(40), CancellationToken.None);
                }

                await Task.Delay(Timeout.Infinite, token).ContinueWith(
                    _ => { }, CancellationToken.None, TaskContinuationOptions.ExecuteSynchronously, TaskScheduler.Default);
                throw new InvalidOperationException(Secret);
            },
            logs,
            cancelled.Token);

        await cancelled.CancelAsync();

        var stopped = await Assert.ThrowsAnyAsync<OperationCanceledException>(
            () => saving.WaitAsync(TimeSpan.FromSeconds(3), CancellationToken.None));
        Assert.DoesNotContain(Secret, stopped.ToString(), StringComparison.Ordinal);
        Assert.Empty(logs.Lines);
    }

    public static TheoryData<string, string, string, string> OtherCalls()
    {
        const string load = "Could not load that just now. Try again.";
        const string delete = "Could not delete just now. Try again.";
        var calls = new TheoryData<string, string, string, string>();
        foreach (var (path, words, log) in ((string, string, string)[])
                 [
                     ("/v1/cases/list", load, "Saved records could not be read"),
                     ("/v1/cases/open-car", load, "Saved records could not be read"),
                     ("/v1/cases/no-car", load, "Saved records could not be read"),
                     ("/v1/cases/delete-car", delete, "may not have been deleted"),
                     ("/v1/cases/delete-no-car", delete, "may not have been deleted"),
                     ("/v1/cases/delete-conversation", delete, "may not have been deleted"),
                     ("/v1/cases/delete-all", delete, "may not have been deleted")
                 ])
        {
            calls.Add(path, words, log, "refused");
            calls.Add(path, words, log, "frozen");
        }

        return calls;
    }

    /// <summary>A delete that did not work never looks like one that did.</summary>
    [Theory]
    [MemberData(nameof(OtherCalls))]
    public async Task ACallThatFails_SaysSo_AndLogsNothingPrivate(string path, string words, string log, string how)
    {
        var logs = new LogLines();
        var frozen = new TaskCompletionSource();
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<IVehicleCaseMemoryStore>();
                services.AddSingleton<IVehicleCaseMemoryStore>(new BrokenStore(how == "frozen" ? _ => frozen.Task : Refuse));
                services.AddSingleton<ILoggerProvider>(logs);
            }));
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", "driver-1");

        using var response = path.EndsWith("/list", StringComparison.Ordinal) || path.EndsWith("/no-car", StringComparison.Ordinal) && !path.Contains("delete", StringComparison.Ordinal)
            ? await client.GetAsync(path)
            : await client.PostAsJsonAsync(path, new { registrationNumber = Plate, conversationId = Guid.NewGuid() });
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Equal(words, JsonElement.Parse(body).GetProperty("error").GetString());
        if (words.StartsWith("Could not load", StringComparison.Ordinal))
        {
            Assert.True(response.Headers.CacheControl?.NoStore);
        }
        Assert.Contains(logs.Lines, line => line.StartsWith("Error:", StringComparison.Ordinal) && line.Contains(log, StringComparison.Ordinal));
        Assert.DoesNotContain(logs.Lines, line => line.Contains(Plate, StringComparison.OrdinalIgnoreCase)
            || line.Contains(Secret, StringComparison.Ordinal));
        frozen.TrySetResult();
    }
}
