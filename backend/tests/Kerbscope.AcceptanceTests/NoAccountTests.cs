using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using Kerbscope.Agents.Harness;
using Kerbscope.Core.Interfaces;
using Kerbscope.Infrastructure.Providers;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Kerbscope.AcceptanceTests;

/// <summary>What a visitor without an account can do on the live website, and what is kept about them (#271).</summary>
public sealed class NoAccountTests
{
    private const string Plate = "YP17KRI";
    private const string Question = "Check the MOT history and mileage";

    /// <summary>Notes every call, so a test can prove that nothing was saved or read for a visitor.</summary>
    private sealed class RecordingStore : IVehicleCaseMemoryStore
    {
        public ConcurrentQueue<string> Calls { get; } = [];
        public string StorageMode => "recording";

        public Task<SaveCarResult> SaveCarAsync(
            string ownerId, SavedCar car, bool keepSavedCheck = false, CancellationToken cancellationToken = default)
        {
            Calls.Enqueue(nameof(SaveCarAsync));
            return Task.FromResult(new SaveCarResult(car, KeptEarlier: false));
        }

        public Task<SaveConversationResult> SaveConversationAsync(
            Guid conversationId, IReadOnlyList<VehicleCaseRunRecord> runs, CancellationToken cancellationToken = default)
        {
            Calls.Enqueue(nameof(SaveConversationAsync));
            return Task.FromResult(SaveConversationResult.Saved);
        }

        public Task<VehicleCaseFileRecord?> GetCaseAsync(
            string ownerId, string registrationNumber, CancellationToken cancellationToken = default)
        {
            Calls.Enqueue(nameof(GetCaseAsync));
            return Task.FromResult<VehicleCaseFileRecord?>(null);
        }

        public Task<SavedCases> ListSavedAsync(string ownerId, CancellationToken cancellationToken = default)
        {
            Calls.Enqueue(nameof(ListSavedAsync));
            return Task.FromResult(new SavedCases([], false, 0));
        }

        public Task DeleteCarAsync(string ownerId, string registrationNumber, CancellationToken cancellationToken = default)
        {
            Calls.Enqueue(nameof(DeleteCarAsync));
            return Task.CompletedTask;
        }

        public Task DeleteConversationAsync(string ownerId, Guid conversationId, CancellationToken cancellationToken = default)
        {
            Calls.Enqueue(nameof(DeleteConversationAsync));
            return Task.CompletedTask;
        }

        public Task DeleteAllAsync(string ownerId, CancellationToken cancellationToken = default)
        {
            Calls.Enqueue(nameof(DeleteAllAsync));
            return Task.CompletedTask;
        }
    }

    /// <summary>The live website, with stand-ins for DVLA and DVSA, so no real service is called.</summary>
    private static WebApplicationFactory<Program> Live(RecordingStore store) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder => MadeUpCarsTests.AsLive(builder)
            // The keys and database of this computer must not change the answer.
            .UseSetting("Llm:ApiKey", string.Empty)
            .UseSetting("ConnectionStrings:kerbscope", string.Empty)
            .ConfigureServices(services =>
            {
                services.RemoveAll<IDvlaVesClient>();
                services.RemoveAll<IDvsaMotClient>();
                services.RemoveAll<IVehicleCaseMemoryStore>();
                services.AddSingleton<IDvlaVesClient>(sp => sp.GetRequiredService<MockVehicleDataProvider>());
                services.AddSingleton<IDvsaMotClient>(sp => sp.GetRequiredService<MockVehicleDataProvider>());
                services.AddSingleton<IVehicleCaseMemoryStore>(store);
            }));

    /// <param name="testUser">The header that only our own testing trusts. A visitor can send it too.</param>
    private static HttpClient Visitor(WebApplicationFactory<Program> server, string? testUser)
    {
        var client = server.CreateClient();
        if (testUser is not null)
        {
            client.DefaultRequestHeaders.Add("X-Dev-User", testUser);
        }

        return client;
    }

    private static void AssertIsAnswer(string json)
    {
        // A refused question also gives 200, so only a completed answer proves that a visitor can ask.
        Assert.Equal(AgentRunStatuses.Completed, JsonElement.Parse(json).GetProperty("status").GetString());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("anyone")]
    public async Task AVisitor_ChecksACarAsksAndChecksAQuote_AndNothingIsSaved(string? testUser)
    {
        var store = new RecordingStore();
        await using var server = Live(store);
        using var client = Visitor(server, testUser);

        using var car = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = Plate });
        Assert.Equal(HttpStatusCode.OK, car.StatusCode);
        var found = JsonElement.Parse(await car.Content.ReadAsStringAsync());
        Assert.True(found.GetProperty("motHistoryRead").GetBoolean());

        var question = new { message = Question, registrationNumber = Plate, topic = "History" };
        using var answer = await client.PostAsJsonAsync("/v1/assistant/run", question);
        Assert.Equal(HttpStatusCode.OK, answer.StatusCode);
        AssertIsAnswer(await answer.Content.ReadAsStringAsync());

        using var stream = await client.PostAsJsonAsync("/v1/assistant/stream", question);
        Assert.Equal(HttpStatusCode.OK, stream.StatusCode);
        const string lastEvent = "event: final-result\ndata: ";
        var events = await stream.Content.ReadAsStringAsync();
        var start = events.IndexOf(lastEvent, StringComparison.Ordinal);
        Assert.True(start >= 0, events);
        AssertIsAnswer(events[(start + lastEvent.Length)..].Trim());

        using var quote = await client.PostAsJsonAsync("/v1/verifiers/quote-check", new
        {
            lines = new[] { new { description = "Front brake pads", amountGbp = 180m, noVat = false } },
            vatMode = "Added",
        });
        Assert.Equal(HttpStatusCode.OK, quote.StatusCode);
        // £180 for the pads and £36 VAT.
        var sums = JsonElement.Parse(await quote.Content.ReadAsStringAsync());
        Assert.Equal(216m, sums.GetProperty("totalGbp").GetDecimal());

        Assert.Empty(store.Calls);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("anyone")]
    public async Task SavedCars_RefuseAVisitor_AndAreNotRead(string? testUser)
    {
        var store = new RecordingStore();
        await using var server = Live(store);
        using var client = Visitor(server, testUser);

        using var list = await client.GetAsync("/v1/cases/list");
        using var open = await client.PostAsJsonAsync("/v1/cases/open-car", new { registrationNumber = Plate });
        using var delete = await client.PostAsJsonAsync("/v1/cases/delete-all", new { });
        using var save = await client.PostAsJsonAsync("/v1/cases/save-car", new { registrationNumber = Plate });

        using var conversation = await client.PostAsJsonAsync("/v1/cases/save-conversation", new { answers = Array.Empty<object>() });

        using var deleteOne = await client.PostAsJsonAsync("/v1/cases/delete-conversation", new { conversationId = Guid.NewGuid() });

        Assert.Equal(HttpStatusCode.Unauthorized, deleteOne.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, conversation.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, save.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, list.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, open.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, delete.StatusCode);
        Assert.Empty(store.Calls);
    }

    [Fact]
    public async Task AVisitorsUnknownPlate_IsNotFound_AndNothingIsSaved()
    {
        var store = new RecordingStore();
        await using var server = Live(store);
        using var client = Visitor(server, testUser: null);

        using var response = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "ZZ99ZZZ" });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Empty(store.Calls);
    }

    [Theory]
    [InlineData("/v1/assistant/run")]
    [InlineData("/v1/assistant/stream")]
    public async Task AVisitorsEmptyQuestion_IsRefused_AndNothingIsSaved(string path)
    {
        var store = new RecordingStore();
        await using var server = Live(store);
        using var client = Visitor(server, testUser: null);

        using var response = await client.PostAsJsonAsync(path, new { message = " ", registrationNumber = Plate });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(store.Calls);
    }
}
