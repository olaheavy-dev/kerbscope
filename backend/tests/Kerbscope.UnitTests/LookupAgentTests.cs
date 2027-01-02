using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Rag;
using Kerbscope.Core.Verifiers;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Persistence;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.Infrastructure.Rag;
using Microsoft.Extensions.Logging.Abstractions;

namespace Kerbscope.UnitTests;

/// <summary>
/// The agent with tools (#674), with Anthropic's own package and the framework's own loop. Only the web is played, so these
/// tests see each request as Anthropic would get it.
/// </summary>
public sealed class LookupAgentTests
{
    private const string Lump = "There is a lump in my tyre from a pothole";
    private const string Tyres = "MOT 5.2.3";
    private const string Nothing = """{"facts":[],"about":0,"outcome":"no_source"}""";
    private const string FirstGuide = """{"facts":["guide.1"],"about":1,"outcome":"answered"}""";

    [Fact]
    public async Task ItLooksUp_Reads_AndAnswers()
    {
        var agent = new Agent(
            Turn(Thinking, Text("I will look."), Search("Does a tyre with a lump fail the MOT?")),
            Turn(Thinking, Text(FirstGuide)));

        var found = await agent.AskAsync("would it fail on that", Lump);

        Assert.Equal(Tyres, Assert.Single(found!.Guides).SectionRef);
        Assert.Equal(["Does a tyre with a lump fail the MOT?"], agent.Guides.Searched);
        Assert.Equal(2, agent.Web.Requests.Count);
        var (first, second) = (agent.Web.Requests[0], agent.Web.Requests[1]);
        Assert.Equal("low", first.GetProperty("output_config").GetProperty("effort").GetString());
        Assert.Equal("json_schema", first.GetProperty("output_config").GetProperty("format").GetProperty("type").GetString());
        // The AI service refuses a reply of its own that comes back changed.
        Assert.Contains("\"signature\":\"c2ln\"", second.GetRawText(), StringComparison.Ordinal);
        // Apart: the real AI copied the whole line when the id and the text were one.
        Assert.Contains($"\"id\":\"guide.1\",\"text\":\"{Tyres}", Plain(second), StringComparison.Ordinal);
    }

    [Fact]
    public async Task EveryCallOfTheLoop_IsMetered()
    {
        var agent = new Agent(Turn(Search("a")), Turn(Search("b")), Turn(Text(Nothing)));

        await agent.AskAsync("is it legal");

        // 100 tokens in and 20 out for each call, at $0.10 and $0.50 a million.
        Assert.Equal(3 * (100 * 0.10m + 20 * 0.50m) / 1_000_000m / new LlmOptions().DollarsPerPound, await agent.SpentAsync(), 12);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task AfterFourLookups_ItMustAnswer_WithTheSameToolsInEveryRequest(bool allAtOnce)
    {
        string[][] searches = [.. Enumerable.Range(1, 5).Select(i => Search($"Does a tyre with a lump fail the MOT? Try {i}"))];
        var agent = new Agent(allAtOnce
            ? [Turn(searches), Turn(Text(FirstGuide))]
            : [.. searches.Take(4).Select(search => Turn(search)), Turn(Text(FirstGuide))]);

        var found = await agent.AskAsync("would it fail on that", Lump);

        Assert.NotNull(found);
        Assert.Equal(4, agent.Guides.Searched.Count);
        Assert.Equal(allAtOnce, agent.Web.Requests[^1].GetRawText().Contains("limit reached", StringComparison.Ordinal));
        Assert.Single(agent.Web.Requests.Select(request => request.GetProperty("tools").GetRawText()).Distinct());
        Assert.Equal("none", agent.Web.Requests[^1].GetProperty("tool_choice").GetProperty("type").GetString());
        Assert.All(agent.Web.Requests.SkipLast(1), request => Assert.DoesNotContain("\"tool_choice\":{\"type\":\"none\"", request.GetRawText(), StringComparison.Ordinal));
    }

    /// <summary>A second try would cost money that the daily limit does not see (#709).</summary>
    [Theory]
    [InlineData(529)]
    [InlineData(500)]
    [InlineData(429)]
    [InlineData(400)]
    public async Task AnErrorOfTheService_IsNotTriedAgain_AndCostsNothing(int status)
    {
        var agent = new Agent((HttpStatusCode)status);

        Assert.Null(await agent.AskAsync("is a lump a fail"));
        Assert.Single(agent.Web.Requests);
        Assert.Equal(0m, await agent.SpentAsync());
    }

    [Theory]
    [InlineData("refusal")]
    [InlineData("max_tokens")]
    [InlineData("schema_enforcement_failed")]
    public async Task AReplyThatStoppedEarly_IsNotUsed(string reason)
    {
        var agent = new Agent(Turn(reason, Text(Nothing)));

        Assert.Null(await agent.AskAsync("is a lump a fail"));
        Assert.True(await agent.SpentAsync() > 0m);
    }

    [Fact]
    public async Task ASlowService_LeavesTheAnswerToTodaysPath()
    {
        var agent = new Agent(Turn(Text(Nothing))) { MostTime = TimeSpan.FromMilliseconds(100) };
        agent.Web.IsSlow = true;

        Assert.Null(await agent.AskAsync("is a lump a fail"));
    }

    [Fact]
    public async Task ABrokenSearch_EndsIt()
    {
        var agent = new Agent(Turn(Search("lump")), Turn(Text(Nothing)));
        agent.Guides.IsBroken = true;

        Assert.Null(await agent.AskAsync("is a lump a fail"));
        Assert.Single(agent.Web.Requests);
    }

    [Theory]
    [InlineData("P0420", true)]
    [InlineData(" p0420 ", true)]
    [InlineData("P0300", false)]
    public async Task OnlyACodeThatThePersonTyped_IsLookedUp(string asked, bool isFound)
    {
        var agent = new Agent(Turn(Use("lookup_fault_code", new { code = asked })), Turn(Text("""{"facts":["code.P0420"],"about":1,"outcome":"answered"}""")));

        var found = await agent.AskAsync("is that bad", "what is P0420");

        Assert.Equal(isFound ? "P0420" : null, found?.Earlier?.Names);
        Assert.Contains(isFound ? "\"id\":\"code.P0420\",\"text\":\"Fault code P0420" : "no_match", Plain(agent.Web.Requests[1]), StringComparison.Ordinal);
    }

    [Fact]
    public async Task ASpecialistWithoutCodes_GetsNoToolForThem()
    {
        var agent = new Agent(Turn(Text(Nothing)));

        await agent.AskAsync("is that bad", "what is P0420", mayLookUpCodes: false);

        Assert.DoesNotContain("lookup_fault_code", agent.Web.Requests[0].GetRawText(), StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task BuyerRightsLaw_ReachesTheAi_OnlyWhenItMayShow(bool mayShow)
    {
        var agent = new Agent(Turn(Search("reject a faulty car and get a refund from the dealer")), Turn(Text(Nothing)));

        await agent.AskAsync("can I give it back", mayShowRights: mayShow);

        Assert.Equal(mayShow, Plain(agent.Web.Requests[1]).Contains("\"text\":\"CRA 2015", StringComparison.Ordinal));
    }

    [Fact]
    public async Task APlateThatTheAiWrites_IsNotSearched()
    {
        var agent = new Agent(Turn(Search("does YP17 KRI fail on a lump")), Turn(Text(Nothing)));

        await agent.AskAsync("does it fail on a lump", car: "YP17 KRI");

        Assert.Equal(["does [registration] fail on a lump"], agent.Guides.Searched);
    }

    private static readonly string[] Thinking =
    [
        """{"type":"content_block_start","index":N,"content_block":{"type":"thinking","thinking":"","signature":""}}""",
        """{"type":"content_block_delta","index":N,"delta":{"type":"signature_delta","signature":"c2ln"}}"""
    ];

    private static string[] Text(string text) =>
    [
        """{"type":"content_block_start","index":N,"content_block":{"type":"text","text":""}}""",
        $$$$"""{"type":"content_block_delta","index":N,"delta":{"type":"text_delta","text":{{{{JsonSerializer.Serialize(text)}}}}}}"""
    ];

    private static string[] Search(string words) => Use("search_guides", new { words });

    private static string[] Use(string tool, object input) =>
    [
        $$$$"""{"type":"content_block_start","index":N,"content_block":{"type":"tool_use","id":"toolu_{{{{Guid.NewGuid():N}}}}","name":"{{{{tool}}}}","input":{}}}""",
        $$$$"""{"type":"content_block_delta","index":N,"delta":{"type":"input_json_delta","partial_json":{{{{JsonSerializer.Serialize(JsonSerializer.Serialize(input))}}}}}}"""
    ];

    private static string Turn(params string[][] blocks) =>
        Turn(blocks.Any(block => block[0].Contains("tool_use", StringComparison.Ordinal)) ? "tool_use" : "end_turn", blocks);

    private static string Turn(string stopReason, params string[][] blocks)
    {
        string[] events =
        [
            """{"type":"message_start","message":{"id":"msg_1","type":"message","role":"assistant","model":"claude-haiku-5-5","content":[],"stop_reason":null,"stop_sequence":null,"usage":{"input_tokens":100,"output_tokens":1}}}""",
            .. blocks.SelectMany((block, index) => block.Append("""{"type":"content_block_stop","index":N}""")
                .Select(line => line.Replace("\"index\":N", $"\"index\":{index}", StringComparison.Ordinal))),
            $$$"""{"type":"message_delta","delta":{"stop_reason":"{{{stopReason}}}","stop_sequence":null},"usage":{"output_tokens":20}}""",
            """{"type":"message_stop"}"""
        ];
        return string.Concat(events.Select(data => $"event: {JsonElement.Parse(data).GetProperty("type").GetString()}\ndata: {data}\n\n"));
    }

    /// <summary>A result of a tool is JSON inside a text: its quotes are escaped, and it has lines and spaces.</summary>
    private static string Plain(JsonElement sent) =>
        Regex.Replace(Regex.Unescape(sent.GetRawText()), "\\n *", string.Empty).Replace("\": \"", "\":\"", StringComparison.Ordinal);

    private sealed class Agent
    {
        private readonly InMemoryAiSpendStore _spent = new();

        public Agent(params string[] turns) => Web = new(HttpStatusCode.OK, turns);

        public Agent(HttpStatusCode status) => Web = new(status, []);

        public Web Web { get; }

        public Guides Guides { get; } = new();

        public TimeSpan MostTime { get; init; } = TimeSpan.FromSeconds(30);

        public async Task<FoundAnswer?> AskAsync(
            string question, string? earlier = null, string? car = null, bool mayShowRights = false, bool mayLookUpCodes = true)
        {
            var llm = new LlmOptions { ApiKey = "test" };
            var cars = new MockVehicleDataProvider(TimeProvider.System);
            var limit = new AiDailyLimit(_spent, llm, TimeProvider.System, NullLogger<AiDailyLimit>.Instance);
            using var http = new HttpClient(Web, disposeHandler: false);
            var ai = new MeteredChatClient(new AnthropicToolClient(http, llm), limit, llm, TimeProvider.System, NullLogger<MeteredChatClient>.Instance);
            var agent = new LookupAgent(ai, new(cars, cars, new DvlaVesOptions(), new DvsaMotOptions(), Guides), llm) { MostTime = MostTime };
            return await agent.FindAsync(
                new(new AgentRunRequest(question, car, History: earlier is null ? null : [new EarlierQuestion(earlier, RegistrationNumber: car)]), [], mayShowRights, mayLookUpCodes),
                CancellationToken.None, CancellationToken.None);
        }

        public async Task<decimal> SpentAsync() => (await _spent.ReadAsync(JevVerifiers.GetUkToday(TimeProvider.System))).Spent;
    }

    private sealed class Web(HttpStatusCode status, string[] turns) : HttpMessageHandler
    {
        public bool IsSlow { get; set; }

        public List<JsonElement> Requests { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add(JsonElement.Parse(await request.Content!.ReadAsStringAsync(cancellationToken)));
            if (IsSlow)
            {
                await Task.Delay(Timeout.Infinite, cancellationToken);
            }

            return status == HttpStatusCode.OK
                ? new(status) { Content = new StringContent(turns[Requests.Count - 1], Encoding.UTF8, "text/event-stream") }
                : new(status) { Content = new StringContent("""{"type":"error","error":{"type":"overloaded_error","message":"Busy"}}""", Encoding.UTF8, "application/json") };
        }
    }

    private sealed class Guides : IRagKnowledgeStore
    {
        private readonly SeedCorpusKnowledgeStore _real = new(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));

        public bool IsBroken { get; set; }

        public List<string> Searched { get; } = [];

        public int ChunkCount => _real.ChunkCount;

        public Task<IReadOnlyList<RagSearchHit>> SearchAsync(RagSearchRequest request, CancellationToken ct = default)
        {
            Searched.Add(request.Query);
            return IsBroken ? throw new InvalidOperationException("The database is down.") : _real.SearchAsync(request, ct);
        }
    }
}
