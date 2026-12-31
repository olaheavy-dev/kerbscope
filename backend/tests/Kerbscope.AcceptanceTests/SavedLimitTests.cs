using System.Net;
using System.Text.Json;
using Kerbscope.Core.Interfaces;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// One person keeps at most 50 cars and 200 conversations (#584). Every rule is tried on both stores, so the one
/// without a database cannot differ from the real one.
/// </summary>
public sealed class SavedLimitTests
{
    private const string SaveCar = "/v1/cases/save-car";
    private const string SaveConversation = "/v1/cases/save-conversation";
    private static readonly string[] SampleCars = ["YP17KRI", "LD21VWI", "MK15CLI"];

    private static WebApplicationFactory<Program> Server(string connectionString = "", params (string Name, string Value)[] settings) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Llm:ApiKey", string.Empty)
                .UseSetting("ConnectionStrings:kerbscope", connectionString)
                .WithRoomForManyRequests();
            foreach (var (name, value) in settings)
            {
                builder.UseSetting(name, value);
            }
        });

    private static async Task InMemoryAsync(Func<WebApplicationFactory<Program>, Task> test)
    {
        await using var server = Server();
        await test(server);
    }

    private static async Task OnADatabaseAsync(Func<WebApplicationFactory<Program>, Task> test)
    {
        await using var schema = await DatabaseStepTests.Schema.MakeAsync();
        await using var server = Server(schema.Owner);
        Assert.Equal("postgres", Store(server).StorageMode);
        await test(server);
    }

    private static IVehicleCaseMemoryStore Store(WebApplicationFactory<Program> server) =>
        server.Services.GetRequiredService<IVehicleCaseMemoryStore>();

    private static HttpClient SignedIn(WebApplicationFactory<Program> server, string driver = "alice")
    {
        var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", driver);
        return client;
    }

    private static async Task FillCarsAsync(WebApplicationFactory<Program> server, int cars)
    {
        for (var i = 0; i < cars; i++)
        {
            var saved = await Store(server).SaveCarAsync(
                "alice", new SavedCar($"AA{i:D2}AAI", "mock", "mock", "FORD", null, null, new DateOnly(2026, 12, 30)));
            Assert.NotNull(saved.Car);
        }
    }

    private static VehicleCaseRunRecord Answer(string owner = "alice", string plate = "") =>
        new(Guid.NewGuid(), owner, plate, "a", "A", "i", "r", "s", "m", "s", false, null, DateTimeOffset.UtcNow);

    private static async Task FillConversationsAsync(WebApplicationFactory<Program> server, int conversations)
    {
        for (var i = 0; i < conversations; i++)
        {
            Assert.Equal(SaveConversationResult.Saved, await Store(server).SaveConversationAsync(Guid.NewGuid(), [Answer()]));
        }
    }

    private static async Task<JsonElement> SealAsync(HttpClient client)
    {
        using var asked = await client.PostAsJsonAsync(
            "/v1/assistant/run", new { message = "Check the MOT history", registrationNumber = SampleCars[0], topic = "History" });
        return JsonElement.Parse(await asked.Content.ReadAsStringAsync()).GetProperty("saveSeal");
    }

    private static Task<HttpResponseMessage> SaveCarAsync(HttpClient client, string plate) =>
        client.PostAsJsonAsync(SaveCar, new { registrationNumber = plate });

    private static Task<HttpResponseMessage> SaveAnswersAsync(HttpClient client, Guid conversationId, params JsonElement[] answers) =>
        client.PostAsJsonAsync(SaveConversation, new { conversationId, answers });

    private static async Task AssertRefusedAsync(HttpResponseMessage response, string code, string words)
    {
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var body = JsonElement.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal((code, words), (body.GetProperty("code").GetString(), body.GetProperty("error").GetString()));
    }

    private static Task AssertTooManyCarsAsync(HttpResponseMessage response) =>
        AssertRefusedAsync(response, "too-many-cars", "You can keep up to 50 cars. Delete one to save another.");

    private static Task AssertTooManyConversationsAsync(HttpResponseMessage response) =>
        AssertRefusedAsync(response, "too-many-conversations", "You can keep up to 200 conversations. Delete some to save another.");

    [Fact]
    public Task The51stCar_IsRefused_InMemory() => InMemoryAsync(OneCarTooManyAsync);

    [DatabaseStepTests.DatabaseFact]
    public Task The51stCar_IsRefused_OnADatabase() => OnADatabaseAsync(OneCarTooManyAsync);

    private static async Task OneCarTooManyAsync(WebApplicationFactory<Program> server)
    {
        using var alice = SignedIn(server);
        using var bob = SignedIn(server, "bob");
        await FillCarsAsync(server, 49);
        // A row of a conversation is no saved car, so there is room for one more.
        using var talk = await SaveAnswersAsync(alice, Guid.NewGuid(), await SealAsync(alice));
        Assert.Equal(HttpStatusCode.NoContent, talk.StatusCode);
        using var last = await SaveCarAsync(alice, SampleCars[1]);
        Assert.Equal(HttpStatusCode.OK, last.StatusCode);

        // One car is new, and the other only has a conversation: both would be the 51st saved car.
        using var newCar = await SaveCarAsync(alice, SampleCars[2]);
        using var talkedAbout = await SaveCarAsync(alice, SampleCars[0]);
        using var again = await SaveCarAsync(alice, SampleCars[1]);
        using var his = await SaveCarAsync(bob, SampleCars[2]);

        await AssertTooManyCarsAsync(newCar);
        await AssertTooManyCarsAsync(talkedAbout);
        Assert.Equal((HttpStatusCode.OK, HttpStatusCode.OK), (again.StatusCode, his.StatusCode));
        Assert.Null(await Store(server).GetCaseAsync("alice", SampleCars[2]));
        Assert.Null((await Store(server).GetCaseAsync("alice", SampleCars[0]))!.CheckedOn);

        await Store(server).DeleteCarAsync("alice", "AA00AAI");
        using var afterDelete = await SaveCarAsync(alice, SampleCars[2]);
        Assert.Equal(HttpStatusCode.OK, afterDelete.StatusCode);
    }

    [Fact]
    public Task CarsSavedAtTheSameMoment_CannotPassTheLimit_InMemory() => InMemoryAsync(CarsAtOnceAsync);

    [DatabaseStepTests.DatabaseFact]
    public Task CarsSavedAtTheSameMoment_CannotPassTheLimit_OnADatabase() => OnADatabaseAsync(CarsAtOnceAsync);

    private static async Task CarsAtOnceAsync(WebApplicationFactory<Program> server)
    {
        using var client = SignedIn(server);
        await FillCarsAsync(server, 49);

        // Again and again, because one round can pass by luck: with no lock, this fails.
        for (var round = 0; round < 20; round++)
        {
            var replies = await Task.WhenAll(SampleCars.Select(plate => Task.Run(() => SaveCarAsync(client, plate))));

            Assert.Single(replies, reply => reply.StatusCode == HttpStatusCode.OK);
            foreach (var refused in replies.Where(reply => reply.StatusCode != HttpStatusCode.OK))
            {
                await AssertTooManyCarsAsync(refused);
            }

            Assert.Equal(50, (await Store(server).ListSavedAsync("alice")).Cars.Count);
            foreach (var plate in SampleCars)
            {
                await Store(server).DeleteCarAsync("alice", plate);
            }
        }
    }

    [Fact]
    public Task The201stConversation_IsRefused_InMemory() => InMemoryAsync(OneConversationTooManyAsync);

    [DatabaseStepTests.DatabaseFact]
    public Task The201stConversation_IsRefused_OnADatabase() => OnADatabaseAsync(OneConversationTooManyAsync);

    private static async Task OneConversationTooManyAsync(WebApplicationFactory<Program> server)
    {
        using var alice = SignedIn(server);
        using var bob = SignedIn(server, "bob");
        await FillConversationsAsync(server, 199);
        var last = Guid.NewGuid();
        var (first, second, third) = (await SealAsync(alice), await SealAsync(alice), await SealAsync(alice));

        using var withinTheLimit = await SaveAnswersAsync(alice, last, first);
        using var oneTooMany = await SaveAnswersAsync(alice, Guid.NewGuid(), third);
        // The first answer is there already, so only the second one is new.
        using var again = await SaveAnswersAsync(alice, last, first, second);
        // Nothing new, so there is nothing to refuse.
        using var underAnotherId = await SaveAnswersAsync(alice, Guid.NewGuid(), first);
        // The same id from another person is another conversation, and hers stays as it is.
        using var his = await SaveAnswersAsync(bob, last, third);

        await AssertTooManyConversationsAsync(oneTooMany);
        Assert.All([withinTheLimit, again, underAnotherId, his], reply => Assert.Equal(HttpStatusCode.NoContent, reply.StatusCode));
        Assert.Equal(2, (await Store(server).GetCaseAsync("alice", SampleCars[0]))!.RunCount);
        Assert.Equal(1, (await Store(server).GetCaseAsync("bob", SampleCars[0]))!.RunCount);
        Assert.Equal(199, (await Store(server).ListSavedAsync("alice")).AnswersWithNoCar);

        // A conversation goes when its last answer goes.
        await Store(server).DeleteCarAsync("alice", SampleCars[0]);
        using var afterDelete = await SaveAnswersAsync(alice, Guid.NewGuid(), third);
        Assert.Equal(HttpStatusCode.NoContent, afterDelete.StatusCode);
    }

    [Fact]
    public Task ConversationsSavedAtTheSameMoment_CannotPassTheLimit_InMemory() => InMemoryAsync(ConversationsAtOnceAsync);

    [DatabaseStepTests.DatabaseFact]
    public Task ConversationsSavedAtTheSameMoment_CannotPassTheLimit_OnADatabase() => OnADatabaseAsync(ConversationsAtOnceAsync);

    private static async Task ConversationsAtOnceAsync(WebApplicationFactory<Program> server)
    {
        using var client = SignedIn(server);
        await FillConversationsAsync(server, 199);
        JsonElement[] answers = [await SealAsync(client), await SealAsync(client), await SealAsync(client)];

        for (var round = 0; round < 20; round++)
        {
            var replies = await Task.WhenAll(answers.Select(answer => Task.Run(() => SaveAnswersAsync(client, Guid.NewGuid(), answer))));

            Assert.Single(replies, reply => reply.StatusCode == HttpStatusCode.NoContent);
            foreach (var refused in replies.Where(reply => reply.StatusCode != HttpStatusCode.NoContent))
            {
                await AssertTooManyConversationsAsync(refused);
            }

            Assert.Equal(1, (await Store(server).GetCaseAsync("alice", SampleCars[0]))!.RunCount);
            await Store(server).DeleteCarAsync("alice", SampleCars[0]);
        }
    }

    [Fact]
    public Task AConversationThatIsFull_TakesNoMore_InMemory() => InMemoryAsync(AFullConversationAsync);

    [DatabaseStepTests.DatabaseFact]
    public Task AConversationThatIsFull_TakesNoMore_OnADatabase() => OnADatabaseAsync(AFullConversationAsync);

    /// <summary>All of a call is saved or none, so two answers do not fit when there is room for one.</summary>
    private static async Task AFullConversationAsync(WebApplicationFactory<Program> server)
    {
        using var client = SignedIn(server);
        var id = Guid.NewGuid();
        Assert.Equal(SaveConversationResult.Saved,
            await Store(server).SaveConversationAsync(id, [.. Enumerable.Range(0, 99).Select(_ => Answer())]));
        // Another person's answers under the same id are not counted.
        await Store(server).SaveConversationAsync(id, [.. Enumerable.Range(0, 100).Select(_ => Answer("bob"))]);
        var (first, second) = (await SealAsync(client), await SealAsync(client));

        using var two = await SaveAnswersAsync(client, id, first, second);
        // The same answer twice is one answer.
        using var one = await SaveAnswersAsync(client, id, first, first);
        using var more = await SaveAnswersAsync(client, id, second);
        using var again = await SaveAnswersAsync(client, id, first);
        using var another = await SaveAnswersAsync(client, Guid.NewGuid(), second);

        foreach (var refused in (HttpResponseMessage[])[two, more])
        {
            await AssertRefusedAsync(
                refused, "conversation-full", "One conversation can keep up to 100 answers. Start a new one to save more.");
        }

        Assert.All([one, again, another], reply => Assert.Equal(HttpStatusCode.NoContent, reply.StatusCode));
        Assert.Equal(2, (await Store(server).GetCaseAsync("alice", SampleCars[0]))!.RunCount);
    }

    [Theory]
    [InlineData("")]
    [InlineData("\"conversationId\":null,")]
    [InlineData("\"conversationId\":\"\",")]
    [InlineData("\"conversationId\":\"my conversation\",")]
    [InlineData("\"conversationId\":7,")]
    [InlineData("\"conversationId\":\"00000000-0000-0000-0000-000000000000\",")]
    public async Task AConversationWithNoIdOfItsOwn_IsRefused(string id)
    {
        await using var server = Server();
        using var client = SignedIn(server);
        var body = $"{{{id}\"answers\":[{(await SealAsync(client)).GetRawText()}]}}";

        using var response = await client.PostAsync(
            SaveConversation, new StringContent(body, System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty((await Store(server).ListSavedAsync("alice")).Cars);
    }

    [Fact]
    public async Task TheLimits_AreSettings()
    {
        await using var server = Server(settings: ("SavedLimits:Cars", "2"));
        using var client = SignedIn(server);

        using var first = await SaveCarAsync(client, SampleCars[0]);
        using var second = await SaveCarAsync(client, SampleCars[1]);
        using var third = await SaveCarAsync(client, SampleCars[2]);

        Assert.Equal((HttpStatusCode.OK, HttpStatusCode.OK), (first.StatusCode, second.StatusCode));
        await AssertRefusedAsync(third, "too-many-cars", "You can keep up to 2 cars. Delete one to save another.");
    }

    /// <summary>As after a limit is made lower. Nothing is deleted, and the list still has every car.</summary>
    [DatabaseStepTests.DatabaseFact]
    public async Task APersonWithMoreThanTheLimit_CanStillSaveThoseCarsAgain()
    {
        await using var schema = await DatabaseStepTests.Schema.MakeAsync();
        await using (var before = Server(schema.Owner))
        {
            await FillCarsAsync(before, 5);
        }

        await using var server = Server(schema.Owner, ("SavedLimits:Cars", "2"));
        var car = new SavedCar("AA04AAI", "mock", "mock", "OPEL", null, null, new DateOnly(2026, 12, 31));

        Assert.Equal("OPEL", (await Store(server).SaveCarAsync("alice", car)).Car?.Make);
        Assert.Null((await Store(server).SaveCarAsync("alice", car with { RegistrationNumber = "BB04BBI" })).Car);
        Assert.Equal(5, (await Store(server).ListSavedAsync("alice")).Cars.Count);
    }

    [Theory]
    [InlineData("SavedLimits:Cars")]
    [InlineData("SavedLimits:Conversations")]
    [InlineData("SavedLimits:AnswersInAConversation")]
    public void ALimitOfNothing_StopsTheStart(string name) => AssertStops(name, "0");

    /// <summary>The list and the counts are worked out from them, so a huge one is a mistake.</summary>
    [Theory]
    [InlineData("SavedLimits:Cars", "1001")]
    [InlineData("SavedLimits:Conversations", "2147483647")]
    [InlineData("SavedLimits:AnswersInAConversation", "1001")]
    public void ALimitThatIsTooHigh_StopsTheStart(string name, string value) => AssertStops(name, value);

    private static void AssertStops(string name, string value)
    {
        using var server = Server(settings: (name, value));

        Assert.Contains("must be from 1 to 1000", Assert.Throws<InvalidOperationException>(() => server.CreateClient()).Message, StringComparison.Ordinal);
    }
}
