using System.Collections.Concurrent;
using System.Net;
using System.Reflection;
using System.Text;
using System.Text.Json;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.MCP;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using ModelContextProtocol.Server;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// The day's car checks count every new car that DVLA or DVSA is asked about for a visitor, whatever asked
/// (#62). The app's own clients and cache are used, and only the network is a stand-in.
/// </summary>
public sealed class VisitorCarCheckTests
{
    private const string Words = "You have reached today's limit for car checks. You can check more cars after midnight.";
    private const string AiChoosesHistory = "ai:mot-history-analyst";
    private const string AiChoosesLetter = "ai:advocate-letter-drafter";
    private const string DealerLetter = "dealer-letter";

    /// <summary>The ways that need no car's records, so they never ask for them.</summary>
    private static readonly string[] NeverLookUp = [nameof(HelpTopic.Quote), nameof(HelpTopic.Rights)];

    /// <summary>Every endpoint that can reach DVLA or DVSA. A new endpoint fails the test below until it is placed.</summary>
    private static readonly string[] CanLookUp =
        ["/v1/vehicles/audit", "/v1/assistant/run", "/v1/assistant/stream", "/mcp", "/v1/cases/save-car"];

    private static readonly string[] CannotLookUp =
    [
        "/health", "/alive", "/openapi", "/health/live", "/v1/vehicles/sample-cars", "/v1/verifiers/quote-math",
        "/v1/verifiers/quote-check", "/v1/verifiers/cra-window", "/v1/knowledge/search", "/v1/mcp/status",
        "/v1/assistant/harness", "/v1/assistant/agents", "/v1/assistant/ratings", "/v1/cases/list",
        "/v1/cases/open-car", "/v1/cases/no-car", "/v1/cases/delete-car", "/v1/cases/delete-no-car", "/v1/cases/delete-all",
        "/v1/cases/delete-conversation", "/v1/cases/save-conversation", "/v1/finance/check"
    ];

    /// <summary>The tools of /mcp that take a number plate.</summary>
    private static IEnumerable<string> PlateTools() =>
        new[] { typeof(UkVehicleDataMcpTools), typeof(CarVerifierMcpTools) }
            .SelectMany(type => type.GetMethods())
            .Where(method => method.GetParameters().Any(parameter => parameter.Name == "registrationNumber"))
            .Select(method => method.GetCustomAttribute<McpServerToolAttribute>()!.Name!);

    public static TheoryData<string, string> Ways()
    {
        var ways = new TheoryData<string, string> { { "/v1/vehicles/audit", "check" }, { "/v1/cases/save-car", "save" } };
        foreach (var path in (string[])["/v1/assistant/run", "/v1/assistant/stream"])
        {
            foreach (var way in Enum.GetNames<HelpTopic>().Append(DealerLetter).Append(AiChoosesHistory).Append(AiChoosesLetter))
            {
                ways.Add(path, way);
            }
        }

        foreach (var tool in PlateTools())
        {
            ways.Add("/mcp", tool);
        }

        return ways;
    }

    private sealed class Stub(Func<HttpRequestMessage, HttpResponseMessage> answer) : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            if (request.Content is not null)
            {
                await request.Content.LoadIntoBufferAsync(cancellationToken);
            }

            return answer(request);
        }
    }

    /// <summary>Stand-ins for DVLA and DVSA that note every car they are asked about.</summary>
    private sealed class Records
    {
        public ConcurrentQueue<string> Dvla { get; } = [];
        public ConcurrentQueue<string> Dvsa { get; } = [];
        public bool IsDvsaDown { get; set; }

        /// <summary>The cars that either of them was asked about.</summary>
        public IEnumerable<string> Cars => Dvla.Concat(Dvsa).Distinct().Order(StringComparer.Ordinal);
        public int Requests => Dvla.Count + Dvsa.Count;

        public HttpResponseMessage AnswerDvla(HttpRequestMessage request)
        {
            using var body = JsonDocument.Parse(request.Content!.ReadAsStringAsync().Result);
            var plate = body.RootElement.GetProperty("registrationNumber").GetString()!;
            Dvla.Enqueue(plate);
            return new(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(new { registrationNumber = plate, make = "FORD", fuelType = "PETROL" })
            };
        }

        public HttpResponseMessage AnswerDvsa(HttpRequestMessage request)
        {
            Dvsa.Enqueue(request.RequestUri!.Segments[^1]);
            return IsDvsaDown
                ? new(HttpStatusCode.InternalServerError)
                : new(HttpStatusCode.NotFound);
        }
    }

    private static HttpResponseMessage Json(object body) => new(HttpStatusCode.OK) { Content = JsonContent.Create(body) };

    private static HttpResponseMessage AiSays(string specialist)
    {
        var text = JsonSerializer.Serialize(JsonSerializer.Serialize(new { specialist }));
        return new(HttpStatusCode.OK)
        {
            Content = new StringContent(string.Join('\n',
                """data: {"type":"message_start","message":{"usage":{"input_tokens":9,"output_tokens":1}}}""",
                """data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":TEXT}}""".Replace("TEXT", text, StringComparison.Ordinal),
                """data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":2}}""",
                """data: {"type":"message_stop"}""") + "\n", Encoding.UTF8, "text/event-stream")
        };
    }

    private static WebApplicationFactory<Program> Server(Records records, int carChecks, string way = "") =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            var isAi = way.StartsWith("ai:", StringComparison.Ordinal);
            builder.UseSetting("VisitorLimits:CarChecksPerDay", $"{carChecks}")
                .UseSetting("Llm:ApiKey", isAi ? "test-value" : string.Empty)
                .UseSetting("Llm:BaseUrl", "http://localhost:1")
                .UseSetting("ConnectionStrings:kerbscope", string.Empty)
                .UseSetting("DvlaVes:ProductionApiKey", "test-key")
                .UseSetting("DvsaMot:ApiKey", "test-key")
                .UseSetting("DvsaMot:ClientId", "test-client")
                .UseSetting("DvsaMot:ClientSecret", "test-value")
                .UseSetting("DvsaMot:TokenUrl", "https://login.example.test/token");
            builder.ConfigureServices(services =>
            {
                services.AddHttpClient<LiveDvlaVesClient>()
                    .ConfigurePrimaryHttpMessageHandler(() => new Stub(records.AnswerDvla));
                services.AddHttpClient<LiveDvsaMotClient>()
                    .ConfigurePrimaryHttpMessageHandler(() => new Stub(records.AnswerDvsa));
                services.AddHttpClient(nameof(DvsaOAuthTokenProvider)).ConfigurePrimaryHttpMessageHandler(() =>
                    new Stub(_ => Json(new { access_token = "t", expires_in = 3600 })));
                services.AddHttpClient(nameof(DvsaRecallFile)).ConfigurePrimaryHttpMessageHandler(() =>
                    new Stub(_ => new HttpResponseMessage(HttpStatusCode.NotFound)));
                if (isAi)
                {
                    services.AddHttpClient<AnthropicChatClient>()
                        .ConfigurePrimaryHttpMessageHandler(() => new Stub(_ => AiSays(way[3..])));
                }
            });
        });

    private static object Body(string path, string way, string plate) => (path, way) switch
    {
        ("/mcp", _) => new
        {
            jsonrpc = "2.0",
            id = 1,
            method = "tools/call",
            @params = new { name = way, arguments = new { registrationNumber = plate } }
        },
        ("/v1/vehicles/audit" or "/v1/cases/save-car", _) => new { registrationNumber = plate },
        (_, DealerLetter) => new
        {
            message = "Write the letter",
            registrationNumber = plate,
            dealerLetter = true,
            craInput = new { purchaseDate = "2026-01-10", faultReportedDate = "2026-01-20", sellerType = "Dealer", paymentMethod = "Cash" }
        },
        _ when way.StartsWith("ai:", StringComparison.Ordinal) => new { message = "Tell me about it", registrationNumber = plate },
        _ => new { message = "Tell me about it", registrationNumber = plate, topic = way }
    };

    /// <returns>The whole reply, as text.</returns>
    private static async Task<string> AskAsync(HttpClient client, string path, string way, string plate)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, path) { Content = JsonContent.Create(Body(path, way, plate)) };
        request.Headers.Add("X-Kerbscope-Visitor", new string('a', 64));
        request.Headers.Add("Accept", ["application/json", "text/event-stream"]);
        if (path == "/v1/cases/save-car")
        {
            request.Headers.Add("X-Dev-User", "driver-limits");
        }

        using var response = await client.SendAsync(request);
        var text = await response.Content.ReadAsStringAsync();
        Assert.True(response.StatusCode is HttpStatusCode.OK or HttpStatusCode.TooManyRequests, $"{response.StatusCode}: {text}");
        // JSON can write an apostrophe as a code.
        return text.Replace("\\u0027", "'", StringComparison.Ordinal);
    }

    [Theory]
    [MemberData(nameof(Ways))]
    public async Task EveryNewCarCountsOnce_AndIsRefusedAfterTheLimit(string path, string way)
    {
        var records = new Records();
        await using var server = Server(records, carChecks: 2, way);
        using var client = server.CreateClient();

        // Two new cars fit, so neither counts twice.
        Assert.DoesNotContain(Words, await AskAsync(client, path, way, "AA11AAA"), StringComparison.Ordinal);
        Assert.DoesNotContain(Words, await AskAsync(client, path, way, "BB22BBB"), StringComparison.Ordinal);
        var third = await AskAsync(client, path, way, "CC33CCC");

        if (NeverLookUp.Contains(way))
        {
            Assert.DoesNotContain(Words, third, StringComparison.Ordinal);
            Assert.Empty(records.Dvla);
            Assert.Empty(records.Dvsa);
            return;
        }

        Assert.Contains(Words, third, StringComparison.Ordinal);
        Assert.Equal(["AA11AAA", "BB22BBB"], records.Cars);
        // It is not an answer, so the page offers no rating and no second try, and no case keeps it.
        if (path.StartsWith("/v1/assistant/", StringComparison.Ordinal))
        {
            Assert.Contains("\"status\":\"LimitReached\"", third, StringComparison.Ordinal);
        }
        // A car already checked stays free, except as another check of the car itself.
        if (path != "/v1/vehicles/audit")
        {
            var asked = records.Requests;
            Assert.DoesNotContain(Words, await AskAsync(client, path, way, "aa11 aaa"), StringComparison.Ordinal);
            Assert.Equal(asked, records.Requests);
        }
    }

    [Theory]
    [InlineData(nameof(HelpTopic.History))]
    [InlineData(nameof(HelpTopic.Letter))]
    public async Task ACheckAndAQuestionAboutThatCar_AreOneCarCheck(string topic)
    {
        var records = new Records();
        await using var server = Server(records, carChecks: 1);
        using var client = server.CreateClient();

        await AskAsync(client, "/v1/vehicles/audit", "check", "AA11AAA");

        Assert.DoesNotContain(Words, await AskAsync(client, "/v1/assistant/run", topic, "AA11AAA"), StringComparison.Ordinal);
        Assert.Contains(Words, await AskAsync(client, "/v1/assistant/run", topic, "BB22BBB"), StringComparison.Ordinal);
        Assert.Equal(["AA11AAA"], records.Dvla);
    }

    [Fact]
    public async Task SavingACarJustChecked_IsNoNewCarCheck()
    {
        var records = new Records();
        await using var server = Server(records, carChecks: 1);
        using var client = server.CreateClient();

        await AskAsync(client, "/v1/vehicles/audit", "check", "AA11AAA");
        var asked = records.Requests;

        Assert.DoesNotContain(Words, await AskAsync(client, "/v1/cases/save-car", "save", "AA11AAA"), StringComparison.Ordinal);
        Assert.DoesNotContain(Words, await AskAsync(client, "/v1/cases/save-car", "save", "AA11AAA"), StringComparison.Ordinal);
        Assert.Equal(asked, records.Requests);
        Assert.Contains(Words, await AskAsync(client, "/v1/cases/save-car", "save", "BB22BBB"), StringComparison.Ordinal);
    }

    /// <summary>Our web server checks the car before each save, and says that the check is for one (#586).</summary>
    [Fact]
    public async Task OurOwnCheckBeforeASave_CountsOnlyWhenItLooksTheCarUp()
    {
        var records = new Records();
        await using var server = Server(records, carChecks: 2);
        using var client = server.CreateClient();
        using var saving = server.CreateClient();
        saving.DefaultRequestHeaders.Add("X-Kerbscope-For-Save", "1");
        async Task<string> SaveAsync(string plate)
        {
            var audit = await AskAsync(saving, "/v1/vehicles/audit", "check", plate);
            return audit.Contains(Words, StringComparison.Ordinal) ? audit : await AskAsync(client, "/v1/cases/save-car", "save", plate);
        }

        await AskAsync(client, "/v1/vehicles/audit", "check", "AA11AAA");
        // Held in memory: free, however often.
        Assert.DoesNotContain(Words, await SaveAsync("AA11AAA"), StringComparison.Ordinal);
        Assert.DoesNotContain(Words, await SaveAsync("AA11AAA"), StringComparison.Ordinal);
        // Not in memory: one car check for the whole save, and it was the last.
        Assert.DoesNotContain(Words, await SaveAsync("BB22BBB"), StringComparison.Ordinal);
        Assert.Contains(Words, await SaveAsync("CC33CCC"), StringComparison.Ordinal);
        Assert.Contains(Words, await AskAsync(client, "/v1/vehicles/audit", "check", "LD21VWI"), StringComparison.Ordinal);
        Assert.Equal(["AA11AAA", "BB22BBB"], records.Cars);
        // And a car that we hold can still be saved.
        Assert.DoesNotContain(Words, await SaveAsync("BB22BBB"), StringComparison.Ordinal);
    }

    /// <summary>The car is in memory and DVSA's answer is not, so the limit, and not an outage, is the reason.</summary>
    [Fact]
    public async Task ASaveThatWouldAskDvsaAgain_AfterTheLimit_SavesNothing()
    {
        var records = new Records { IsDvsaDown = true };
        await using var server = Server(records, carChecks: 1);
        using var client = server.CreateClient();
        await AskAsync(client, "/v1/vehicles/audit", "check", "AA11AAA");
        records.IsDvsaDown = false;

        Assert.Contains(Words, await AskAsync(client, "/v1/cases/save-car", "save", "AA11AAA"), StringComparison.Ordinal);

        client.DefaultRequestHeaders.Add("X-Dev-User", "driver-limits");
        using var lookup = await client.PostAsJsonAsync("/v1/cases/open-car", new { registrationNumber = "AA11AAA" });
        Assert.Equal(HttpStatusCode.NotFound, lookup.StatusCode);
    }

    /// <summary>DVSA did not answer, so nothing of its is kept, and a question would ask it again.</summary>
    [Fact]
    public async Task AQuestionThatWouldAskDvsaAgain_IsALookup()
    {
        var records = new Records { IsDvsaDown = true };
        await using var server = Server(records, carChecks: 1);
        using var client = server.CreateClient();

        await AskAsync(client, "/v1/vehicles/audit", "check", "AA11AAA");
        var asked = records.Dvsa.Count;
        records.IsDvsaDown = false;

        Assert.Contains(Words, await AskAsync(client, "/v1/assistant/run", "History", "AA11AAA"), StringComparison.Ordinal);
        Assert.Equal(asked, records.Dvsa.Count);
    }

    [Fact]
    public async Task ManyQuestionsAtTheSameMoment_NeverPassTheDaysCarChecks()
    {
        var records = new Records();
        await using var server = Server(records, carChecks: 3).WithWebHostBuilder(builder => builder
            .UseSetting("VisitorLimits:Burst", "1000").UseSetting("VisitorLimits:AtOnce", "1000"));
        using var client = server.CreateClient();

        var replies = await Task.WhenAll(Enumerable.Range(10, 30).Select(number =>
            Task.Run(() => AskAsync(client, "/v1/assistant/run", "Letter", $"AA{number}AAA"))));

        Assert.Equal(27, replies.Count(reply => reply.Contains(Words, StringComparison.Ordinal)));
        Assert.Equal(3, records.Dvla.Count);
    }

    [Fact]
    public async Task EveryEndpoint_IsKnownToLookUpCarsOrNot()
    {
        await using var server = new WebApplicationFactory<Program>();

        var routes = server.Services.GetServices<EndpointDataSource>()
            .SelectMany(source => source.Endpoints)
            .OfType<RouteEndpoint>()
            .Select(endpoint => "/" + endpoint.RoutePattern.RawText!.Trim('/'))
            .Distinct();

        Assert.All(routes, route => Assert.Contains(
            CanLookUp.Concat(CannotLookUp), known => route == known || route.StartsWith(known + "/", StringComparison.Ordinal)));
    }
}
