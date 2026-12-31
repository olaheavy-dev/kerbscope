using System.Collections.Concurrent;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// A conversation is saved only when a signed-in person asks (#563), and only as Kerbscope gave it: each result
/// carries a seal, and a changed or an old one is refused. The AI service is a stand-in, so nothing is paid.
/// </summary>
public sealed class SavedConversationTests
{
    private const string Plate = "YP17KRI";
    private const string Driver = "driver-conversation";
    private const string Save = "/v1/cases/save-conversation";
    private const string RecallQuestion = "Any recalls on thsi car?";
    private const string Run = "/v1/assistant/run";
    private const string Streamed = "/v1/assistant/stream";

    private sealed class StandInAi(string specialist) : HttpMessageHandler
    {
        public ConcurrentQueue<string> Sent { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Sent.Enqueue(await request.Content!.ReadAsStringAsync(cancellationToken));
            var text = JsonSerializer.Serialize(JsonSerializer.Serialize(new { specialist }));
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(
                    "data: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":900,\"output_tokens\":1}}}\n" +
                    $"data: {{\"type\":\"content_block_delta\",\"index\":0,\"delta\":{{\"type\":\"text_delta\",\"text\":{text}}}}}\n" +
                    "data: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"end_turn\"},\"usage\":{\"output_tokens\":20}}\n" +
                    "data: {\"type\":\"message_stop\"}\n",
                    Encoding.UTF8,
                    "text/event-stream")
            };
        }
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 12, 30, 12, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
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
            Lines.Enqueue($"{formatter(state, exception)} {exception}");

        public void Dispose()
        {
        }
    }

    private static WebApplicationFactory<Program> Server(
        StandInAi? ai = null, TimeProvider? clock = null, IKerbscopeAgentHarness? harness = null, LogLines? logs = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseSetting("Llm:ApiKey", ai is null ? string.Empty : "test-value")
            .UseSetting("Llm:BaseUrl", "http://localhost:1")
            .UseSetting("ConnectionStrings:kerbscope", string.Empty)
            .WithRoomForManyRequests()
            .ConfigureTestServices(services =>
            {
                if (ai is not null)
                {
                    services.AddHttpClient<AnthropicChatClient>().ConfigurePrimaryHttpMessageHandler(() => ai);
                }

                if (clock is not null)
                {
                    services.RemoveAll<TimeProvider>();
                    services.AddSingleton(clock);
                }

                if (harness is not null)
                {
                    services.AddSingleton(harness);
                }

                if (logs is not null)
                {
                    services.AddSingleton<ILoggerProvider>(logs);
                }
            }));

    private static HttpClient SignedIn(WebApplicationFactory<Program> server, string driver = Driver)
    {
        var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", driver);
        return client;
    }

    private static async Task<JsonElement> AskAsync(HttpClient client, string path, object question)
    {
        using var response = await client.PostAsJsonAsync(path, question);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        const string lastEvent = "event: final-result\ndata: ";
        if (path == Streamed)
        {
            body = body[(body.IndexOf(lastEvent, StringComparison.Ordinal) + lastEvent.Length)..];
        }

        return JsonElement.Parse(body);
    }

    private static JsonNode Seal(JsonElement reply) => JsonNode.Parse(reply.GetProperty("saveSeal").GetRawText())!;

    private static Task<HttpResponseMessage> SaveAsync(HttpClient client, params JsonNode?[] answers) =>
        client.PostAsJsonAsync(Save, new { conversationId = Guid.NewGuid(), answers });

    private static async Task<VehicleCaseFileRecord?> SavedAsync(
        WebApplicationFactory<Program> server, string plate = Plate, string driver = Driver) =>
        await server.Services.GetRequiredService<IVehicleCaseMemoryStore>().GetCaseAsync(driver, plate);

    private static async Task AssertNothingSavedAsync(WebApplicationFactory<Program> server)
    {
        var saved = await server.Services.GetRequiredService<IVehicleCaseMemoryStore>().ListSavedAsync(Driver);
        Assert.Equal((0, 0), (saved.Cars.Count, saved.AnswersWithNoCar));
    }

    private static object History(string message = "Check the MOT history", string? plate = Plate) =>
        new { message, registrationNumber = plate, topic = "History" };

    [Theory]
    [InlineData(Run)]
    [InlineData(Streamed)]
    public async Task ARecallCard_IsSavedAsANote_NotAsTheAnswerItReplaced(string path)
    {
        using var ai = new StandInAi(KerbscopeAgentCatalog.MotHistoryAnalystId);
        await using var server = Server(ai);
        using var client = SignedIn(server);

        var reply = await AskAsync(client, path, new { message = RecallQuestion, registrationNumber = Plate, recallQuestion = true });
        using var response = await SaveAsync(client, Seal(reply));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var saved = Assert.Single((await SavedAsync(server))!.Runs);
        Assert.Equal(RecallQuestion, saved.UserMessage);
        Assert.Equal("Safety recalls", saved.Summary);
        Assert.Equal("recall-card", saved.ReasonCode);
        Assert.NotEqual(reply.GetProperty("summary").GetString(), saved.Summary);
        // The page shows the card because of this, so the two cannot differ.
        Assert.True(reply.GetProperty("showsRecallCard").GetBoolean());
    }

    [Theory]
    [InlineData(Run, "Is this a good buy?", false, "Completed")]
    [InlineData(Streamed, "  Is this a good buy?  ", false, "Completed")]
    // Too many earlier messages, so the answer is a refusal, and a refusal stays.
    [InlineData(Run, RecallQuestion, true, "PolicyBlocked", 200)]
    // No record of this car: the page shows these words.
    [InlineData(Run, "Is this a good buy?", false, "EvidenceUnavailable", 0, "ZZ99ZZZ")]
    public async Task OtherAnswers_AreSavedAsTheyWereShown(
        string path, string message, bool recallQuestion, string status, int earlier = 0, string plate = Plate)
    {
        using var ai = new StandInAi(KerbscopeAgentCatalog.MotHistoryAnalystId);
        var clock = new Clock();
        await using var server = Server(ai, clock);
        using var client = SignedIn(server);
        var asked = clock.Now;

        var reply = await AskAsync(client, path, new
        {
            message,
            registrationNumber = plate,
            recallQuestion,
            history = Enumerable.Repeat(new { question = "Hello" }, earlier)
        });
        clock.Now = asked.AddHours(3);
        using var response = await SaveAsync(client, Seal(reply));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var record = (await SavedAsync(server, plate))!;
        Assert.Equal(clock.Now, record.UpdatedAt);
        var saved = Assert.Single(record.Runs);
        var handoff = reply.GetProperty("handoff");
        Assert.Equal(status, reply.GetProperty("status").GetString());
        Assert.Equal(
            (status, message.Trim(), reply.GetProperty("summary").GetString(), handoff.GetProperty("reasonCode").GetString()),
            (saved.Status, saved.UserMessage, saved.Summary, saved.ReasonCode));
        Assert.Equal(
            (handoff.GetProperty("toAgentId").GetString(), handoff.GetProperty("toAgent").GetString(), handoff.GetProperty("intent").GetString()),
            (saved.AgentId, saved.AgentName, saved.Intent));
        Assert.Equal(reply.GetProperty("requiresHumanApproval").GetBoolean(), saved.RequiresHumanApproval);
        // The day of the question, not of the save.
        Assert.Equal(asked, saved.CreatedAt);
        Assert.False(reply.GetProperty("showsRecallCard").GetBoolean());
    }

    /// <summary>The page then shows a form, or asks which car it is, so the person has no answer yet.</summary>
    [Theory]
    [InlineData(RecallQuestion, true, KerbscopeAgentCatalog.MotHistoryAnalystId, null, "recall-card")]
    [InlineData("What is the weather on Mars?", false, KerbscopeAgentCatalog.MotHistoryAnalystId, null, "which-car")]
    [InlineData("Who pays for a recall repair?", false, KerbscopeAgentCatalog.ConsumerRightsSpecialistId, Plate, "missing-cra-input")]
    [InlineData("Is my garage quote fair?", false, KerbscopeAgentCatalog.MechanicQuoteAuditorId, Plate, "missing-quote-items")]
    [InlineData("Is my garage quote fair?", false, KerbscopeAgentCatalog.MechanicQuoteAuditorId, null, "missing-quote-items")]
    public async Task WithNoAnswerOnThePage_ThereIsNoSeal(
        string message, bool recallQuestion, string specialist, string? plate, string shown)
    {
        using var ai = new StandInAi(specialist);
        await using var server = Server(ai);
        using var client = SignedIn(server);

        foreach (var path in new[] { Run, Streamed })
        {
            var reply = await AskAsync(client, path, new { message, registrationNumber = plate, recallQuestion });

            Assert.False(reply.TryGetProperty("saveSeal", out _), reply.GetRawText());
            // The same facts as the page goes by: replyFor in ChatPage.tsx.
            Assert.Equal(shown == "recall-card", reply.GetProperty("showsRecallCard").GetBoolean());
            if (shown.StartsWith("missing", StringComparison.Ordinal))
            {
                Assert.Equal(shown, reply.GetProperty("verificationReasonCode").GetString());
            }

            if (shown == "which-car")
            {
                Assert.Equal(AgentRunStatuses.EvidenceUnavailable, reply.GetProperty("status").GetString());
            }
        }

        await AssertNothingSavedAsync(server);
    }

    /// <summary>The database cannot keep this letter, so one such answer would stop a whole save.</summary>
    [Fact]
    public async Task AQuestionWithANullLetterInIt_HasNoSeal()
    {
        await using var server = Server();
        using var client = SignedIn(server);

        var reply = await AskAsync(client, Run, History("Check the MOT\u0000 history"));

        Assert.False(reply.TryGetProperty("saveSeal", out _));
    }

    /// <summary>Longer than any plate, so there is nothing to save it under. The store could not keep the longest.</summary>
    [Theory]
    [InlineData(10, true)]
    [InlineData(11, false)]
    [InlineData(9_000, false)]
    public async Task APlateThatIsTooLong_HasNoSeal(int letters, bool hasSeal)
    {
        await using var server = Server();
        using var client = SignedIn(server);

        var reply = await AskAsync(client, Run, History(plate: new string('I', letters)));

        Assert.Equal(hasSeal, reply.TryGetProperty("saveSeal", out _));
    }

    /// <summary>A sample car with far more serious MOT items than a car usually has. All of them are shown.</summary>
    private sealed class LongRecord : IDvsaMotClient
    {
        public Task<IReadOnlyList<MotTestRecord>> GetMotHistoryAsync(string registrationNumber, CancellationToken ct = default) =>
            Task.FromResult(Tests);

        public Task<DvsaMotProfile?> GetVehicleMotProfileAsync(string registrationNumber, CancellationToken ct = default) =>
            Task.FromResult<DvsaMotProfile?>(new DvsaMotProfile(registrationNumber, "FORD", "FIESTA", Tests));

        private static IReadOnlyList<MotTestRecord> Tests =>
        [
            new("1", new DateOnly(2026, 3, 1), "FAILED", 50_000,
                [.. Enumerable.Range(1, 80).Select(i => new MotDefect(
                    $"Nearside front suspension arm ball joint number {i} excessively worn (5.3.4 (a) (i))", "MAJOR", "Suspension"))])
        ];
    }

    /// <summary>Answers can be long, so ten of them need not fit in one call. The page then sends fewer (step 5).</summary>
    [Fact]
    public async Task OneLongAnswerFits_AndABodyThatIsTooLarge_Gets413AndSavesNothing()
    {
        await using var server = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseEnvironment("Testing")
            .UseSetting("Llm:ApiKey", string.Empty)
            .UseSetting("ConnectionStrings:kerbscope", string.Empty)
            .WithRoomForManyRequests()
            .ConfigureTestServices(services =>
            {
                services.RemoveAll<IDvsaMotClient>();
                services.AddSingleton<IDvsaMotClient>(new LongRecord());
            }));
        // The test server has no limit on a body.
        server.UseRealServer();
        using var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", Driver);
        client.DefaultRequestHeaders.ExpectContinue = true;
        var reply = await AskAsync(client, Run, History());
        var ten = Enumerable.Repeat(0, 10).Select(_ => Seal(reply)).ToArray();
        Assert.True(JsonSerializer.SerializeToUtf8Bytes(new { answers = ten }).Length > 64 * 1024, reply.GetRawText());

        using var tooLarge = await SaveAsync(client, ten);

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, tooLarge.StatusCode);
        await AssertNothingSavedAsync(server);
        using var one = await SaveAsync(client, Seal(reply));
        Assert.Equal(HttpStatusCode.NoContent, one.StatusCode);
    }

    /// <summary>Stands in for a visitor who has no car check left, or for one reply of our own.</summary>
    private sealed class Replies(string status, string summary = "The limit.") : IKerbscopeAgentHarness
    {
        public Task<AgentRunResult> RunAsync(
            AgentDefinition agent,
            AgentHandoff handoff,
            AgentRunRequest request,
            Func<AgentRunEvent, CancellationToken, ValueTask>? onEvent = null,
            CancellationToken cancellationToken = default) =>
            Task.FromResult(new AgentRunResult(
                Guid.NewGuid(), handoff, status, summary, [], [], [], false, null, []));
    }

    /// <summary>Nothing was checked, so there is nothing to keep.</summary>
    [Theory]
    [InlineData(AgentRunStatuses.LimitReached)]
    [InlineData(AgentRunStatuses.TopicNeeded)]
    [InlineData(AgentRunStatuses.OffTopic)]
    [InlineData(AgentRunStatuses.Greeting)]
    public async Task AReplyThatCheckedNothing_HasNoSeal(string status)
    {
        await using var server = Server(harness: new Replies(status));
        using var client = SignedIn(server);

        var reply = await AskAsync(client, Run, History());

        Assert.False(reply.TryGetProperty("saveSeal", out _));
    }

    /// <summary>The open car's card needs no new car check, so the person sees it also after the limit.</summary>
    [Fact]
    public async Task ARecallCardAfterTheLimit_IsSavedAsANoteToo()
    {
        using var ai = new StandInAi(KerbscopeAgentCatalog.MotHistoryAnalystId);
        await using var server = Server(ai, harness: new Replies(AgentRunStatuses.LimitReached));
        using var client = SignedIn(server);

        var reply = await AskAsync(client, Run, new { message = RecallQuestion, registrationNumber = Plate, recallQuestion = true });
        using var response = await SaveAsync(client, Seal(reply));

        Assert.Equal(AgentRunStatuses.LimitReached, reply.GetProperty("status").GetString());
        var saved = Assert.Single((await SavedAsync(server))!.Runs);
        Assert.Equal(("Safety recalls", AgentRunStatuses.Completed), (saved.Summary, saved.Status));
    }

    [Fact]
    public async Task ALetter_AndAQuestionWithNoCar_AreSavedTogether()
    {
        await using var server = Server();
        using var client = SignedIn(server);
        var letter = await AskAsync(client, Run, new
        {
            message = "Write the letter",
            registrationNumber = "yp17 kri",
            dealerLetter = true,
            craInput = new { purchaseDate = "2026-01-10", faultReportedDate = "2026-01-20", sellerType = "Dealer", paymentMethod = "Cash" }
        });
        var general = await AskAsync(client, Run, new { message = "What can the law do for me?", topic = "Rights", craInput = new
        {
            purchaseDate = "2026-01-10", faultReportedDate = "2026-01-20", sellerType = "Dealer", paymentMethod = "Cash"
        } });

        using var response = await SaveAsync(client, Seal(letter), Seal(general));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var draft = letter.GetProperty("draftLetter").GetString();
        Assert.False(string.IsNullOrWhiteSpace(draft));
        Assert.Equal(draft, Assert.Single((await SavedAsync(server))!.Runs).DraftLetter);
        Assert.Equal("What can the law do for me?", Assert.Single((await SavedAsync(server, "GENERAL"))!.Runs).UserMessage);
    }

    [Fact]
    public async Task ASignedInPerson_WhoDoesNotAsk_HasNothingSaved()
    {
        await using var server = Server();
        using var client = SignedIn(server);

        var reply = await AskAsync(client, Run, History());

        Assert.True(reply.TryGetProperty("saveSeal", out _));
        await AssertNothingSavedAsync(server);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public async Task WithNoSignIn_TheSaveIsRefused(string? driver)
    {
        await using var server = Server();
        using var client = server.CreateClient();
        // A question needs no sign-in, so a visitor gets a seal too, and it opens nothing by itself.
        var reply = await AskAsync(client, Run, History());
        if (driver is not null)
        {
            client.DefaultRequestHeaders.Add("X-Dev-User", driver);
        }

        var changed = Seal(reply);
        changed["summary"] = "Changed";
        using var genuine = await SaveAsync(client, Seal(reply));
        using var forged = await SaveAsync(client, changed);

        Assert.Equal(HttpStatusCode.Unauthorized, genuine.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, forged.StatusCode);
        await AssertNothingSavedAsync(server);
    }

    private static async Task AssertRefusedAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var body = JsonElement.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(
            "This conversation can no longer be saved. Ask your question again to save it.",
            body.GetProperty("error").GetString());
        Assert.Equal("answers-refused", body.GetProperty("code").GetString());
    }

    /// <summary>Every field that is sealed, so none can be changed, and one wrong answer saves none.</summary>
    [Theory]
    [InlineData("madeAt", "2026-12-30T11:00:00+00:00")]
    [InlineData("runId", "11111111-1111-1111-1111-111111111111")]
    [InlineData("registrationNumber", "LD21VWI")]
    [InlineData("question", "Something else")]
    [InlineData("agentId", "other")]
    [InlineData("agentName", "Other")]
    [InlineData("intent", "other")]
    [InlineData("reasonCode", "other")]
    [InlineData("status", "PolicyBlocked")]
    [InlineData("summary", "This car is safe.")]
    [InlineData("requiresHumanApproval", true)]
    [InlineData("draftLetter", "Dear dealer")]
    [InlineData("seal", "AAAA")]
    [InlineData("seal", "not base64!")]
    [InlineData("seal", null)]
    [InlineData("summary", null)]
    public async Task AChangedAnswer_IsRefused_AndNothingIsSaved(string field, object? value)
    {
        await using var server = Server(clock: new Clock());
        using var client = SignedIn(server);
        var good = await AskAsync(client, Run, History());
        var changed = Seal(await AskAsync(client, Run, History("Check the mileage")));
        Assert.True(changed.AsObject().ContainsKey(field));
        var before = changed[field]?.ToJsonString();
        changed[field] = JsonSerializer.SerializeToNode(value);
        Assert.NotEqual(before, changed[field]?.ToJsonString());

        using var response = await SaveAsync(client, Seal(good), changed);

        await AssertRefusedAsync(response);
        await AssertNothingSavedAsync(server);
    }

    /// <summary>The sealed text keeps the fields apart, so letters cannot move from one to the next.</summary>
    [Fact]
    public async Task LettersMovedFromOneFieldToTheNext_AreRefused()
    {
        await using var server = Server();
        using var client = SignedIn(server);
        var changed = Seal(await AskAsync(client, Run, History()));
        var id = (string)changed["agentId"]!;
        var name = (string)changed["agentName"]!;
        changed["agentId"] = id + name[..3];
        changed["agentName"] = name[3..];

        using var response = await SaveAsync(client, changed);

        await AssertRefusedAsync(response);
    }

    [Theory]
    [InlineData(24 * 60, HttpStatusCode.NoContent)]
    [InlineData((24 * 60) + 1, HttpStatusCode.Conflict)]
    public async Task ASeal_IsGoodFor24Hours(int minutes, HttpStatusCode expected)
    {
        var clock = new Clock();
        await using var server = Server(clock: clock);
        using var client = SignedIn(server);
        var reply = await AskAsync(client, Run, History());

        clock.Now = clock.Now.AddMinutes(minutes);
        using var response = await SaveAsync(client, Seal(reply));

        Assert.Equal(expected, response.StatusCode);
    }

    /// <summary>The key lives only in the memory of one run of the server.</summary>
    [Fact]
    public async Task ASealFromBeforeARestart_IsRefused()
    {
        await using var before = Server();
        await using var after = Server();
        using var first = SignedIn(before);
        using var second = SignedIn(after);
        var reply = await AskAsync(first, Run, History());

        using var response = await SaveAsync(second, Seal(reply));

        await AssertRefusedAsync(response);
        await AssertNothingSavedAsync(after);
    }

    [Fact]
    public async Task SavingAgain_ChangesNothing()
    {
        await using var server = Server();
        using var client = SignedIn(server);
        var first = await AskAsync(client, Run, History());
        var second = await AskAsync(client, Run, History("Check the mileage"));

        using var one = await SaveAsync(client, Seal(first));
        var kept = (await SavedAsync(server))!;
        using var again = await SaveAsync(client, Seal(first), Seal(first));
        Assert.Equal(kept.UpdatedAt, (await SavedAsync(server))!.UpdatedAt);
        Assert.Single((await SavedAsync(server))!.Runs);
        using var both = await SaveAsync(client, Seal(first), Seal(second));

        Assert.All([one, again, both], response => Assert.Equal(HttpStatusCode.NoContent, response.StatusCode));
        Assert.Equal(2, (await SavedAsync(server))!.Runs.Count);
    }

    /// <summary>
    /// A seal names no person, as after a sign-out on a shared computer. The second person gets a copy of
    /// their own, with an id of its own, and the reply is the same as for any save.
    /// </summary>
    [Fact]
    public async Task AnAnswerThatAnotherPersonSaved_IsSavedForEachAlone()
    {
        await using var server = Server();
        using var alice = SignedIn(server, "alice");
        using var bob = SignedIn(server, "bob");
        var reply = await AskAsync(alice, Run, History());

        using var first = await SaveAsync(alice, Seal(reply));
        using var second = await SaveAsync(bob, Seal(reply));

        Assert.Equal(HttpStatusCode.NoContent, first.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, second.StatusCode);
        Assert.Equal(await first.Content.ReadAsStringAsync(), await second.Content.ReadAsStringAsync());
        var hers = Assert.Single((await SavedAsync(server, driver: "alice"))!.Runs);
        var his = Assert.Single((await SavedAsync(server, driver: "bob"))!.Runs);
        Assert.Equal(("alice", "bob"), (hers.OwnerId, his.OwnerId));
        Assert.NotEqual(hers.RunId, his.RunId);
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("""{"answers":[]}""")]
    [InlineData("""{"answers":[null]}""")]
    [InlineData("""{"answers":null}""")]
    public async Task ACallWithNoAnswer_IsRefused(string body)
    {
        await using var server = Server();
        using var client = SignedIn(server);

        using var response = await client.PostAsync(Save, new StringContent(body, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    /// <summary>Ten answers with our draft letter fit in one call. An eleventh is one too many.</summary>
    [Fact]
    public async Task TheMostAnswersForOneCall_FitInItsBody_AndOneMoreIsRefused()
    {
        await using var server = Server();
        using var client = SignedIn(server);
        var letter = await AskAsync(client, Run, new
        {
            message = new string('a', 1_000),
            registrationNumber = Plate,
            dealerLetter = true,
            craInput = new { purchaseDate = "2026-01-10", faultReportedDate = "2026-01-20", sellerType = "Dealer", paymentMethod = "Cash" }
        });
        var answers = Enumerable.Range(0, 11).Select(_ => Seal(letter)).ToArray();
        // As the page writes it: JSON.stringify leaves letters such as "£" as they are.
        var options = new JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

        using var most = await client.PostAsJsonAsync(Save, new { conversationId = Guid.NewGuid(), answers = answers.Take(10) }, options);
        using var more = await client.PostAsJsonAsync(Save, new { conversationId = Guid.NewGuid(), answers }, options);

        Assert.True(
            JsonSerializer.SerializeToUtf8Bytes(new { answers = answers.Take(10) }, options).Length < 64 * 1024,
            "Ten answers with a letter must fit in 64 KB.");
        Assert.Equal(HttpStatusCode.NoContent, most.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, more.StatusCode);
    }

    [Fact]
    public async Task TheSeal_GoesToNoLog_AndNotToTheAi()
    {
        using var ai = new StandInAi(KerbscopeAgentCatalog.MotHistoryAnalystId);
        var logs = new LogLines();
        await using var server = Server(ai, logs: logs);
        using var client = SignedIn(server);

        var reply = await AskAsync(client, Run, new { message = "Is this a good buy?", registrationNumber = Plate });
        var seal = (string)Seal(reply)["seal"]!;
        using var saved = await SaveAsync(client, Seal(reply));
        await AskAsync(client, Run, new { message = "Is it?", registrationNumber = Plate });

        Assert.Equal(HttpStatusCode.NoContent, saved.StatusCode);
        Assert.NotEmpty(ai.Sent);
        Assert.DoesNotContain(ai.Sent, sent => sent.Contains(seal, StringComparison.Ordinal));
        Assert.DoesNotContain(logs.Lines, line => line.Contains(seal, StringComparison.Ordinal));
    }
}
