using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Core.Interfaces;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>A signed-in person lists, opens and deletes what they saved (#565).</summary>
public sealed class SavedListTests
{
    private const string Plate = "YP17KRI";
    private const string Other = "LD21VWI";
    private const string List = "/v1/cases/list";
    private const string OpenCar = "/v1/cases/open-car";
    private const string NoCar = "/v1/cases/no-car";
    private const string DeleteCar = "/v1/cases/delete-car";
    private const string DeleteNoCar = "/v1/cases/delete-no-car";
    private const string DeleteAll = "/v1/cases/delete-all";
    private const string DeleteConversation = "/v1/cases/delete-conversation";

    private static WebApplicationFactory<Program> Server() =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseSetting("Llm:ApiKey", string.Empty)
            .UseSetting("ConnectionStrings:kerbscope", string.Empty)
            .WithRoomForManyRequests());

    private static HttpClient SignedIn(WebApplicationFactory<Program> server, string driver = "alice")
    {
        var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", driver);
        return client;
    }

    private static IVehicleCaseMemoryStore Store(WebApplicationFactory<Program> server) =>
        server.Services.GetRequiredService<IVehicleCaseMemoryStore>();

    private static async Task<JsonElement> ReadAsync(HttpClient client, string path, object? body = null)
    {
        using var response = body is null ? await client.GetAsync(path) : await client.PostAsJsonAsync(path, body);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return JsonElement.Parse(await response.Content.ReadAsStringAsync());
    }

    private static async Task SendAsync(HttpClient client, string path, object? body = null)
    {
        using var response = await client.PostAsJsonAsync(path, body ?? new { });
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private static Task<object> CarAsync(string plate) => Task.FromResult<object>(new { registrationNumber = plate });

    private static async Task SaveCarAsync(HttpClient client, string plate = Plate)
    {
        using var response = await client.PostAsJsonAsync("/v1/cases/save-car", await CarAsync(plate));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private static async Task<JsonElement> AskAsync(HttpClient client, string message, string? plate = Plate)
    {
        var reply = await ReadAsync(client, "/v1/assistant/run", new { message, registrationNumber = plate, topic = "History" });
        if (plate is null)
        {
            reply = await ReadAsync(client, "/v1/assistant/run", new
            {
                message,
                topic = "Rights",
                craInput = new { purchaseDate = "2026-01-10", faultReportedDate = "2026-01-20", sellerType = "Dealer", paymentMethod = "Cash" }
            });
        }

        return reply.GetProperty("saveSeal");
    }

    private static Task SaveAnswersAsync(HttpClient client, params JsonElement[] seals) =>
        SendAsync(client, "/v1/cases/save-conversation", new { conversationId = Guid.NewGuid(), answers = seals });

    private static string[] Names(JsonElement element) =>
        [.. element.EnumerateObject().Select(property => property.Name).Order(StringComparer.Ordinal)];

    private static string[] Plates(JsonElement list) =>
        [.. list.GetProperty("cars").EnumerateArray().Select(car => car.GetProperty("registrationNumber").GetString()!)];

    /// <summary>How many rows of cars and of answers this person has, of the general ones too.</summary>
    private static async Task<(int Cars, int Answers)> LeftAsync(WebApplicationFactory<Program> server, string driver = "alice")
    {
        var store = Store(server);
        var saved = await store.ListSavedAsync(driver);
        var general = await store.GetCaseAsync(driver, "GENERAL");
        return (saved.Cars.Count + (general is null ? 0 : 1), saved.Cars.Sum(car => car.RunCount) + saved.AnswersWithNoCar);
    }

    [Fact]
    public async Task TheList_HasOurShortResult_NewestFirst_AndNothingElse()
    {
        await using var server = Server();
        using var client = SignedIn(server);
        var empty = await ReadAsync(client, List);
        await SaveCarAsync(client, Other);
        await SaveCarAsync(client);
        await SaveAnswersAsync(client, await AskAsync(client, "Check the MOT history"), await AskAsync(client, "Check the mileage"));

        var list = await ReadAsync(client, List);

        Assert.Equal("""{"cars":[],"hasMore":false,"answersWithNoCar":0}""", empty.GetRawText());
        Assert.Equal(["answersWithNoCar", "cars", "hasMore"], Names(list));
        Assert.Equal([Plate, Other], Plates(list));
        var first = list.GetProperty("cars")[0];
        Assert.Equal(["bodyArchetype", "checkedOn", "colour", "make", "model", "motExpiryDate", "registrationNumber", "savedAnswers", "shortAnswer"], Names(first));
        Assert.Equal(("FORD", 2), (first.GetProperty("make").GetString(), first.GetProperty("savedAnswers").GetInt32()));
        Assert.Equal(0, list.GetProperty("cars")[1].GetProperty("savedAnswers").GetInt32());
        Assert.DoesNotContain("alice", list.GetRawText(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task OpeningACar_GivesItsShortResult_AndItsSavedAnswers()
    {
        await using var server = Server();
        using var client = SignedIn(server);
        await SaveCarAsync(client);
        var seal = await AskAsync(client, "Check the MOT history");
        await SaveAnswersAsync(client, seal);

        var opened = await ReadAsync(client, OpenCar, new { registrationNumber = "yp17 kri" });

        Assert.Equal(["answers", "car", "hasMore"], Names(opened));
        Assert.Equal((Plate, 1), (
            opened.GetProperty("car").GetProperty("registrationNumber").GetString(),
            opened.GetProperty("car").GetProperty("savedAnswers").GetInt32()));
        var answer = Assert.Single(opened.GetProperty("answers").EnumerateArray());
        Assert.Equal(
            ["agentName", "answer", "askedAt", "conversationId", "draftLetter", "question", "reasonCode", "requiresHumanApproval", "status"],
            Names(answer));
        Assert.Equal(
            ("Check the MOT history", seal.GetProperty("summary").GetString(), seal.GetProperty("madeAt").GetDateTimeOffset()),
            (answer.GetProperty("question").GetString(), answer.GetProperty("answer").GetString(), answer.GetProperty("askedAt").GetDateTimeOffset()));
        Assert.DoesNotContain("alice", opened.GetRawText(), StringComparison.Ordinal);
    }

    /// <summary>Such a row is in the list with no day of a check, so it can be opened and deleted like a car.</summary>
    [Fact]
    public async Task ACarWithOnlyAConversation_IsInTheList_AndCanBeDeleted()
    {
        await using var server = Server();
        using var client = SignedIn(server);
        await SaveAnswersAsync(client, await AskAsync(client, "Check the MOT history"));

        var car = Assert.Single((await ReadAsync(client, List)).GetProperty("cars").EnumerateArray());
        var opened = await ReadAsync(client, OpenCar, new { registrationNumber = Plate });
        await SendAsync(client, DeleteCar, new { registrationNumber = Plate });

        Assert.Equal(JsonValueKind.Null, car.GetProperty("checkedOn").ValueKind);
        Assert.Equal(1, car.GetProperty("savedAnswers").GetInt32());
        Assert.Single(opened.GetProperty("answers").EnumerateArray());
        Assert.Equal((0, 0), await LeftAsync(server));
    }

    [Fact]
    public async Task AnswersWithNoCar_AreCounted_OpenedAndDeleted_AndAreNoCar()
    {
        await using var server = Server();
        using var client = SignedIn(server);
        var none = await ReadAsync(client, NoCar);
        await SaveCarAsync(client);
        await SaveAnswersAsync(client, await AskAsync(client, "What can the law do for me?", plate: null));

        var list = await ReadAsync(client, List);
        var opened = await ReadAsync(client, NoCar);
        foreach (var word in (string[])["GENERAL", "general"])
        {
            using var asCar = await client.PostAsJsonAsync(OpenCar, new { registrationNumber = word });
            Assert.Equal(HttpStatusCode.NotFound, asCar.StatusCode);
            await SendAsync(client, DeleteCar, new { registrationNumber = word });
        }

        Assert.Equal("""{"answers":[],"savedAnswers":0,"hasMore":false}""", none.GetRawText());
        Assert.Equal([Plate], Plates(list));
        Assert.Equal(1, list.GetProperty("answersWithNoCar").GetInt32());
        Assert.DoesNotContain("GENERAL", list.GetRawText() + opened.GetRawText(), StringComparison.Ordinal);
        Assert.Equal("What can the law do for me?", Assert.Single(opened.GetProperty("answers").EnumerateArray()).GetProperty("question").GetString());
        Assert.Equal((2, 1), await LeftAsync(server));
        await SendAsync(client, DeleteNoCar);
        Assert.Equal((1, 0), await LeftAsync(server));
    }

    /// <summary>50 cars and 200 conversations, each about a car of its own, fit. Only then is a conversation left out.</summary>
    [Fact]
    public async Task TheList_HasEverySavedCar_AndSaysWhenOlderConversationsAreLeftOut()
    {
        await using var server = Server();
        using var client = SignedIn(server);
        for (var i = 0; i < 50; i++)
        {
            await Store(server).SaveCarAsync(
                "alice", new SavedCar($"YP{i:D2}KRI", "mock", "mock", "FORD", null, null, new DateOnly(2026, 12, 30)));
        }

        // Later than every car, and one more than the list has room for.
        for (var i = 0; i < 201; i += 3)
        {
            await Store(server).SaveConversationAsync(Guid.NewGuid(),
                [.. Enumerable.Range(i, 3).Select(car => Answer($"LD{car % 100:D2}VI{(char)('A' + (car / 100))}", $"{car}", DateTimeOffset.UtcNow))]);
        }

        var list = await ReadAsync(client, List);
        await SendAsync(client, DeleteCar, new { registrationNumber = "LD00VIC" });
        var after = await ReadAsync(client, List);

        Assert.Equal((250, true), (Plates(list).Length, list.GetProperty("hasMore").GetBoolean()));
        Assert.Equal(50, Plates(list).Count(plate => plate.EndsWith("KRI", StringComparison.Ordinal)));
        // The newest first still holds, so the saved cars are the last ones here.
        Assert.Equal("YP00KRI", Plates(list)[^1]);
        Assert.StartsWith("LD", Plates(list)[0], StringComparison.Ordinal);
        Assert.Equal((250, false), (Plates(after).Length, after.GetProperty("hasMore").GetBoolean()));
        Assert.Empty(((string[])["LD00VIA", "LD01VIA", "LD02VIA"]).Except(Plates(after)));
    }

    private static VehicleCaseRunRecord Answer(string plate, string question, DateTimeOffset askedAt) =>
        new(Guid.NewGuid(), "alice", plate, "a", "A", "i", "r", "s", question, "s", false, null, askedAt);

    [Fact]
    public async Task DeletingACar_TakesItsAnswers_AndNothingElse_AndTheySaveAgain()
    {
        await using var server = Server();
        using var client = SignedIn(server);
        await SaveCarAsync(client);
        await SaveCarAsync(client, Other);
        var seal = await AskAsync(client, "Check the MOT history");
        await SaveAnswersAsync(client, seal, await AskAsync(client, "What can the law do for me?", plate: null));

        await SendAsync(client, DeleteCar, new { registrationNumber = "yp17 kri" });

        Assert.Equal((2, 1), await LeftAsync(server));
        Assert.Equal([Other], Plates(await ReadAsync(client, List)));
        await SaveAnswersAsync(client, seal);
        Assert.Equal((3, 2), await LeftAsync(server));
    }

    [Fact]
    public async Task DeletingEverything_LeavesNoRow_AndOnlyOfThatPerson()
    {
        await using var server = Server();
        using var alice = SignedIn(server);
        using var bob = SignedIn(server, "bob");
        foreach (var person in (HttpClient[])[alice, bob])
        {
            await SaveCarAsync(person);
            await SaveAnswersAsync(person, await AskAsync(person, "Check the MOT history"),
                await AskAsync(person, "What can the law do for me?", plate: null));
        }

        await SendAsync(alice, DeleteAll);
        await SendAsync(alice, DeleteAll);

        Assert.Equal((0, 0), await LeftAsync(server));
        Assert.Equal((2, 2), await LeftAsync(server, "bob"));
    }

    [Fact]
    public async Task APersonCannotSeeOrDelete_WhatAnotherSaved()
    {
        await using var server = Server();
        using var alice = SignedIn(server);
        using var bob = SignedIn(server, "bob");
        await SaveCarAsync(alice);
        await SaveAnswersAsync(alice, await AskAsync(alice, "Check the MOT history"),
            await AskAsync(alice, "What can the law do for me?", plate: null));

        using var hers = await bob.PostAsJsonAsync(OpenCar, new { registrationNumber = Plate });
        using var missing = await bob.PostAsJsonAsync(OpenCar, new { registrationNumber = Other });
        var list = await ReadAsync(bob, List);
        var general = await ReadAsync(bob, NoCar);
        using var deleted = await bob.PostAsJsonAsync(DeleteCar, new { registrationNumber = Plate });
        using var nothing = await bob.PostAsJsonAsync(DeleteCar, new { registrationNumber = Other });
        await SendAsync(bob, DeleteNoCar);
        await SendAsync(bob, DeleteAll);

        Assert.Equal((HttpStatusCode.NotFound, HttpStatusCode.NotFound), (hers.StatusCode, missing.StatusCode));
        Assert.Equal(await missing.Content.ReadAsStringAsync(), await hers.Content.ReadAsStringAsync());
        Assert.Empty(Plates(list));
        Assert.Equal(0, list.GetProperty("answersWithNoCar").GetInt32());
        Assert.Empty(general.GetProperty("answers").EnumerateArray());
        Assert.Equal((deleted.StatusCode, HttpStatusCode.NoContent), (nothing.StatusCode, deleted.StatusCode));
        Assert.Equal((2, 2), await LeftAsync(server));
    }

    [Theory]
    [InlineData("GET", List)]
    [InlineData("POST", OpenCar)]
    [InlineData("GET", NoCar)]
    [InlineData("POST", DeleteCar)]
    [InlineData("POST", DeleteNoCar)]
    [InlineData("POST", DeleteAll)]
    [InlineData("POST", DeleteConversation)]
    public async Task WithNoSignIn_EveryCallIsRefused_AndNothingIsDeleted(string method, string path)
    {
        await using var server = Server();
        using var alice = SignedIn(server);
        await SaveCarAsync(alice);
        using var visitor = server.CreateClient();
        visitor.DefaultRequestHeaders.Add("X-Dev-User", " ");

        using var request = new HttpRequestMessage(new HttpMethod(method), path);
        if (method == "POST")
        {
            request.Content = new StringContent($$"""{"registrationNumber":"{{Plate}}"}""", Encoding.UTF8, "application/json");
        }

        using var response = await visitor.SendAsync(request);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal((1, 0), await LeftAsync(server));
    }

    [Theory]
    [InlineData(OpenCar)]
    [InlineData(DeleteCar)]
    public async Task WithNoPlate_TheCallIsRefused(string path)
    {
        await using var server = Server();
        using var client = SignedIn(server);

        using var response = await client.PostAsJsonAsync(path, new { registrationNumber = " " });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    /// <summary>The list counts every answer, and so does the call that opens them. It gives the newest 200.</summary>
    [Theory]
    [InlineData(Plate, 250)]
    [InlineData("GENERAL", 250)]
    [InlineData(Plate, 200)]
    public async Task Opening_GivesTheTrueCount_AndSaysWhenThereAreMore(string key, int answers)
    {
        await using var server = Server();
        using var client = SignedIn(server);
        var start = new DateTimeOffset(2026, 12, 1, 0, 0, 0, TimeSpan.Zero);
        // One conversation holds at most 100 answers.
        foreach (var part in Enumerable.Range(0, answers).Chunk(100))
        {
            await Store(server).SaveConversationAsync(
                Guid.NewGuid(), [.. part.Select(i => Answer(key, $"{i}", start.AddSeconds(i)))]);
        }

        var opened = key == "GENERAL" ? await ReadAsync(client, NoCar) : await ReadAsync(client, OpenCar, new { registrationNumber = key });

        var count = key == "GENERAL" ? opened : opened.GetProperty("car");
        Assert.Equal(answers, count.GetProperty("savedAnswers").GetInt32());
        Assert.Equal(answers > 200, opened.GetProperty("hasMore").GetBoolean());
        Assert.Equal(
            Enumerable.Range(answers - 200, 200).Select(i => $"{i}"),
            opened.GetProperty("answers").EnumerateArray().Select(answer => answer.GetProperty("question").GetString()));
    }

    /// <summary>A browser on a shared computer must not keep what a person saved.</summary>
    [Theory]
    [InlineData("GET", List, "alice", null, HttpStatusCode.OK)]
    [InlineData("GET", List, null, null, HttpStatusCode.Unauthorized)]
    [InlineData("GET", NoCar, "alice", null, HttpStatusCode.OK)]
    [InlineData("GET", NoCar, null, null, HttpStatusCode.Unauthorized)]
    [InlineData("POST", OpenCar, "alice", """{"registrationNumber":"YP17KRI"}""", HttpStatusCode.OK)]
    [InlineData("POST", OpenCar, "alice", """{"registrationNumber":"LD21VWI"}""", HttpStatusCode.NotFound)]
    [InlineData("POST", OpenCar, "alice", """{"registrationNumber":" "}""", HttpStatusCode.BadRequest)]
    [InlineData("POST", OpenCar, "alice", "{", HttpStatusCode.BadRequest)]
    [InlineData("POST", OpenCar, null, """{"registrationNumber":"YP17KRI"}""", HttpStatusCode.Unauthorized)]
    public async Task WhatIsRead_IsNotToBeKept(string method, string path, string? driver, string? body, HttpStatusCode expected)
    {
        await using var server = Server();
        using var alice = SignedIn(server);
        await SaveCarAsync(alice);
        using var client = driver is null ? server.CreateClient() : SignedIn(server, driver);
        using var request = new HttpRequestMessage(new HttpMethod(method), path);
        if (body is not null)
        {
            request.Content = new StringContent(body, Encoding.UTF8, "application/json");
        }

        using var response = await client.SendAsync(request);

        Assert.Equal(expected, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.NoStore, response.Headers.ToString());
    }

    /// <summary>
    /// A form on another site can send these, with the person's sign-in. It cannot send JSON, so nothing is deleted.
    /// </summary>
    [Theory]
    [InlineData(DeleteCar, "text/plain")]
    [InlineData(DeleteCar, "application/x-www-form-urlencoded")]
    [InlineData(DeleteNoCar, "text/plain")]
    [InlineData(DeleteNoCar, "application/x-www-form-urlencoded")]
    [InlineData(DeleteConversation, "text/plain")]
    [InlineData(DeleteConversation, "application/x-www-form-urlencoded")]
    [InlineData(DeleteAll, "text/plain")]
    [InlineData(DeleteAll, "application/x-www-form-urlencoded")]
    public async Task ADeleteThatIsNotJson_IsRefused_AndDeletesNothing(string path, string type)
    {
        await using var server = Server();
        using var client = SignedIn(server);
        await SaveCarAsync(client);
        await SaveAnswersAsync(client, await AskAsync(client, "Check the MOT history"),
            await AskAsync(client, "What can the law do for me?", plate: null));
        var body = type == "text/plain" ? $$"""{"registrationNumber":"{{Plate}}"}""" : $"registrationNumber={Plate}";

        using var response = await client.PostAsync(path, new StringContent(body, Encoding.UTF8, type));

        Assert.Equal(HttpStatusCode.UnsupportedMediaType, response.StatusCode);
        Assert.Equal((2, 2), await LeftAsync(server));
    }

    /// <summary>The two calls that these replace are gone.</summary>
    [Theory]
    [InlineData("/v1/cases/status")]
    [InlineData("/v1/cases/lookup")]
    public async Task TheEarlierCalls_AreGone(string path)
    {
        await using var server = Server();
        using var client = SignedIn(server);

        using var response = await client.PostAsJsonAsync(path, new { registrationNumber = Plate });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
