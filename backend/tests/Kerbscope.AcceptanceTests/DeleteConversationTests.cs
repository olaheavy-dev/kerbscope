using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Core.Interfaces;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>A person deletes one saved conversation (#587), on both stores.</summary>
public sealed class DeleteConversationTests
{
    private const string Delete = "/v1/cases/delete-conversation";
    private const string Plate = "YP17KRI";
    private const string Other = "LD21VWI";
    private const string Third = "MK15CLI";
    private const string NoCar = "GENERAL";

    private static WebApplicationFactory<Program> Server(string connectionString = "") =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseSetting("Llm:ApiKey", string.Empty)
            .UseSetting("ConnectionStrings:kerbscope", connectionString)
            .UseSetting("SavedLimits:Conversations", "3")
            .WithRoomForManyRequests());

    private static IVehicleCaseMemoryStore Store(WebApplicationFactory<Program> server) =>
        server.Services.GetRequiredService<IVehicleCaseMemoryStore>();

    private static HttpClient SignedIn(WebApplicationFactory<Program> server, string driver = "alice")
    {
        var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", driver);
        return client;
    }

    private static async Task<SaveConversationResult> SaveAsync(
        WebApplicationFactory<Program> server, Guid conversation, string owner, params string[] plates) =>
        await Store(server).SaveConversationAsync(conversation,
        [
            .. plates.Select(plate => new VehicleCaseRunRecord(
                Guid.NewGuid(), owner, plate, "a", "A", "i", "r", "s", "m", "s", false, null, DateTimeOffset.UtcNow))
        ]);

    private static async Task DeleteAsync(HttpClient client, Guid conversationId)
    {
        using var response = await client.PostAsJsonAsync(Delete, new { conversationId });
        Assert.Equal((HttpStatusCode.NoContent, ""), (response.StatusCode, await response.Content.ReadAsStringAsync()));
    }

    /// <summary>How many answers each row still holds. A row that is gone is not there.</summary>
    private static async Task<string> RowsAsync(WebApplicationFactory<Program> server, string owner = "alice")
    {
        var rows = new List<string>();
        foreach (var key in (string[])[Plate, Other, NoCar])
        {
            if (await Store(server).GetCaseAsync(owner, key) is { } row)
            {
                rows.Add($"{key} {row.RunCount}");
            }
        }

        return string.Join(", ", rows);
    }

    [Fact]
    public async Task OneConversation_GoesFromEveryCar_AndNothingElse_InMemory()
    {
        await using var server = Server();
        await OneConversationAsync(server);
    }

    [DatabaseStepTests.DatabaseFact]
    public async Task OneConversation_GoesFromEveryCar_AndNothingElse_OnADatabase()
    {
        await using var schema = await DatabaseStepTests.Schema.MakeAsync();
        await using var server = Server(schema.Owner);
        Assert.Equal("postgres", Store(server).StorageMode);
        await OneConversationAsync(server);
        // Every row of the person, so none is left that no call can show.
        Assert.Equal("1|1", await schema.ReadAsync(
            "SELECT (SELECT count(*) FROM vehicle_case_files WHERE owner_id = 'alice') || '|' || " +
            "(SELECT count(*) FROM vehicle_case_runs WHERE owner_id = 'alice')"));
    }

    private static async Task OneConversationAsync(WebApplicationFactory<Program> server)
    {
        using var alice = SignedIn(server);
        using var bob = SignedIn(server, "bob");
        var (first, second, third) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        await SaveAsync(server, first, "alice", Plate, Plate, Other, "");
        await SaveAsync(server, second, "alice", Other);
        await SaveAsync(server, third, "alice", Plate);
        // The same id is another conversation when it is another person's.
        await SaveAsync(server, first, "bob", Plate);
        Assert.Equal(SaveConversationResult.TooManyConversations, await SaveAsync(server, Guid.NewGuid(), "alice", Plate));

        await DeleteAsync(bob, second);
        Assert.Equal($"{Plate} 3, {Other} 2, {NoCar} 1", await RowsAsync(server));

        await DeleteAsync(alice, first);
        await DeleteAsync(alice, first);
        Assert.Equal($"{Plate} 1, {Other} 1", await RowsAsync(server));
        Assert.Equal($"{Plate} 1", await RowsAsync(server, "bob"));

        // Its place is free again.
        Assert.Equal(SaveConversationResult.Saved, await SaveAsync(server, Guid.NewGuid(), "alice", ""));
        Assert.Equal(SaveConversationResult.TooManyConversations, await SaveAsync(server, Guid.NewGuid(), "alice", Plate));

        // A saved car stays when its last conversation goes, and one that was never saved goes.
        await Store(server).SaveCarAsync(
            "alice", new SavedCar(Other, "mock", "mock", "FORD", null, null, new DateOnly(2026, 12, 31)));
        await DeleteAsync(alice, second);
        await DeleteAsync(alice, third);
        Assert.Equal($"{Other} 0, {NoCar} 1", await RowsAsync(server));
        await Store(server).DeleteCarAsync("alice", Other);
        await SaveAsync(server, second, "alice", Other);
        await Store(server).DeleteCarAsync("alice", NoCar);
    }

    /// <summary>
    /// A car that was saved before #562 has the full records and no day of a check, so it can look like an empty row.
    /// The memory store cannot hold one: it starts empty, and all that it keeps was saved by today's code.
    /// </summary>
    [DatabaseStepTests.DatabaseFact]
    public async Task OldRows_Stay_OnADatabase()
    {
        await using var schema = await DatabaseStepTests.Schema.MakeAsync();
        await using var server = Server(schema.Owner);
        using var alice = SignedIn(server);
        var conversation = Guid.NewGuid();
        await SaveAsync(server, conversation, "alice", Plate, Third, "");
        await schema.RunAsync($"""
            UPDATE vehicle_case_files SET latest_vehicle_json = '{"{}"}' WHERE registration_number = '{Third}';
            INSERT INTO vehicle_case_files (case_id, owner_id, registration_number, latest_vehicle_json, created_at, updated_at)
            VALUES (gen_random_uuid(), 'alice', '{Other}', '{"{}"}', now(), now()),
                   (gen_random_uuid(), 'alice', 'OLD', NULL, now(), now()),
                   (gen_random_uuid(), 'bob', '{Plate}', NULL, now(), now());
            INSERT INTO vehicle_case_runs VALUES (
                gen_random_uuid(), 'alice', '{NoCar}', 'a', 'A', 'i', 'r', 's', 'm', 's', false, NULL, now());
            """);

        await DeleteAsync(alice, conversation);

        // Only YP17 KRI goes. The answer with no car that stays is from before conversations had an id.
        Assert.Equal($"alice {NoCar}, alice {Other}, alice {Third}, alice OLD, bob {Plate}", await schema.ReadAsync(
            "SELECT string_agg(owner_id || ' ' || registration_number, ', ' ORDER BY owner_id, registration_number COLLATE \"C\") FROM vehicle_case_files"));
        Assert.Equal($"{NoCar} ", await schema.ReadAsync(
            "SELECT string_agg(registration_number || ' ' || coalesce(conversation_id::text, ''), ', ') FROM vehicle_case_runs"));
    }

    /// <summary>My cars needs it to show and to delete one.</summary>
    [Fact]
    public async Task EachAnswer_SaysItsConversation()
    {
        await using var server = Server();
        using var client = SignedIn(server);
        var id = Guid.NewGuid();
        await SaveAsync(server, id, "alice", Plate, "");

        using var car = await client.PostAsJsonAsync("/v1/cases/open-car", new { registrationNumber = Plate });
        using var noCar = await client.GetAsync("/v1/cases/no-car");

        foreach (var opened in (HttpResponseMessage[])[car, noCar])
        {
            var answer = Assert.Single(
                JsonElement.Parse(await opened.Content.ReadAsStringAsync()).GetProperty("answers").EnumerateArray());
            Assert.Equal(id, answer.GetProperty("conversationId").GetGuid());
        }
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("""{"conversationId":null}""")]
    [InlineData("""{"conversationId":"all"}""")]
    [InlineData("""{"conversationId":"00000000-0000-0000-0000-000000000000"}""")]
    public async Task WithNoId_TheCallIsRefused_AndDeletesNothing(string body)
    {
        await using var server = Server();
        using var client = SignedIn(server);
        await SaveAsync(server, Guid.NewGuid(), "alice", Plate);

        using var response = await client.PostAsync(Delete, new StringContent(body, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal($"{Plate} 1", await RowsAsync(server));
    }
}
