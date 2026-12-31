using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Agents.Llm;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// A chat that goes on, through the whole server (#63). The AI service is a stand-in, so nothing is paid. The browser
/// journeys run with no AI, so this is where a follow-up is answered from end to end.
/// </summary>
public sealed class ChatMemoryApiTests
{
    /// <summary>Links every question to the newest earlier one, when the request lets it.</summary>
    private sealed class StandInAi : HttpMessageHandler
    {
        public List<string> Sent { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var body = JsonElement.Parse(await request.Content!.ReadAsStringAsync(cancellationToken));
            var text = string.Join('\n', Texts(body));
            Sent.Add(text);
            var reply = text.Contains("\nFacts:", StringComparison.Ordinal)
                ? """{"facts":["mot.defects"]}"""
                : text.Contains("<earlier>", StringComparison.Ordinal)
                    ? """{"follows":"1","specialist":"mot-history-analyst"}"""
                    : """{"specialist":"mot-history-analyst"}""";
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(
                    "data: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":900,\"output_tokens\":1}}}\n" +
                    $"data: {{\"type\":\"content_block_delta\",\"index\":0,\"delta\":{{\"type\":\"text_delta\",\"text\":{JsonSerializer.Serialize(reply)}}}}}\n" +
                    "data: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"end_turn\"},\"usage\":{\"output_tokens\":20}}\n" +
                    "data: {\"type\":\"message_stop\"}\n",
                    Encoding.UTF8,
                    "text/event-stream")
            };
        }

        /// <summary>Every string in the request.</summary>
        private static IEnumerable<string> Texts(JsonElement json) => json.ValueKind switch
        {
            JsonValueKind.String => [json.GetString()!],
            JsonValueKind.Array => json.EnumerateArray().SelectMany(Texts),
            JsonValueKind.Object => json.EnumerateObject().SelectMany(p => Texts(p.Value)),
            _ => []
        };
    }

    private static WebApplicationFactory<Program> Server(StandInAi ai, string limitPounds = "1.00") =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseSetting("Llm:ApiKey", "test-value")
            .UseSetting("Llm:BaseUrl", "http://localhost:1")
            .UseSetting("Llm:DailyLimitPounds", limitPounds)
            .UseSetting("ConnectionStrings:kerbscope", string.Empty)
            .ConfigureServices(services => services
                .AddHttpClient<AnthropicChatClient>()
                .ConfigurePrimaryHttpMessageHandler(() => ai)));

    private static async Task<JsonElement> AskAsync(HttpClient client, object question)
    {
        using var response = await client.PostAsJsonAsync("/v1/assistant/run", question);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    [Fact]
    public async Task AFollowUpIsUnderstood_AndASecondCarGetsOnlyItsOwnFacts()
    {
        using var ai = new StandInAi();
        await using var server = Server(ai);
        using var client = server.CreateClient();

        var first = await AskAsync(client, new { message = "Any faults on YP17 KRI?", registrationNumber = "YP17 KRI" });
        object[] history =
        [
            new { question = "Any faults on YP17 KRI?", topic = "History", factIds = first.GetProperty("factIds"), registrationNumber = "YP17 KRI" }
        ];
        ai.Sent.Clear();
        var followUp = await AskAsync(client, new { message = "is that dangerous?", registrationNumber = "YP17KRI", history });

        Assert.Equal("Completed", followUp.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, first.GetProperty("goesOnFrom").ValueKind);
        // "Any faults" names no fault code and no rule, so the next question starts again.
        Assert.Equal(JsonValueKind.Null, followUp.GetProperty("goesOnFrom").ValueKind);
        Assert.Contains("front brake disc worn", followUp.GetProperty("summary").GetString(), StringComparison.Ordinal);
        Assert.Equal(2, ai.Sent.Count);
        Assert.Contains("1. Any faults on [registration]? (topic: history; showed: mot.defects)", ai.Sent[0], StringComparison.Ordinal);
        Assert.Contains("Earlier question: Any faults on [registration]? (topic: history; showed: mot.defects)", ai.Sent[1], StringComparison.Ordinal);

        ai.Sent.Clear();
        var second = await AskAsync(client, new { message = "is that dangerous?", registrationNumber = "MK15 CLI", history });

        Assert.All(ai.Sent, sent => Assert.DoesNotContain("Any faults", sent, StringComparison.Ordinal));
        Assert.Contains("sill corroded", second.GetProperty("summary").GetString(), StringComparison.Ordinal);
        Assert.DoesNotContain("front brake disc", second.GetRawText(), StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("YP17", second.GetRawText(), StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>What the page gets for a code and then "is that dangerous?" (#590), and what a save of it keeps.</summary>
    [Theory]
    [InlineData(null)]
    [InlineData("YP17 KRI")]
    public async Task TheEarlierFactIsInAPartOfItsOwn_AndIsSavedWithoutThePersonsWords(string? car)
    {
        using var ai = new StandInAi();
        await using var server = Server(ai);
        using var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", $"driver-earlier-{car is null}");

        var answer = await AskAsync(client, new
        {
            message = "is that dangerous?",
            registrationNumber = car,
            history = new[] { new { question = "my reader says P0420", topic = "History" } }
        });

        Assert.Equal("Completed", answer.GetProperty("status").GetString());
        var earlier = answer.GetProperty("earlier");
        Assert.Equal(1, earlier.GetProperty("number").GetInt32());
        Assert.True(earlier.GetProperty("comesFirst").GetBoolean());
        Assert.True(earlier.GetProperty("saysNoAnswer").GetBoolean());
        Assert.Equal("Fault code P0420", earlier.GetProperty("code").GetProperty("title").GetString());
        Assert.Equal("Catalyst System Efficiency Below Threshold (Bank 1).", earlier.GetProperty("code").GetProperty("text").GetString());
        Assert.Equal(JsonValueKind.Null, earlier.GetProperty("guide").ValueKind);
        Assert.Empty(answer.GetProperty("citations").EnumerateArray());
        Assert.DoesNotContain("my reader", answer.GetRawText(), StringComparison.Ordinal);

        var seal = answer.GetProperty("saveSeal");
        var kept = seal.GetProperty("summary").GetString()!;
        Assert.Contains("About your earlier question\nOBD P0420", kept, StringComparison.Ordinal);
        Assert.Contains("\nKerbscope could not find a checked answer to your new question.", kept, StringComparison.Ordinal);
        using var save = await client.PostAsJsonAsync("/v1/cases/save-conversation", new { conversationId = Guid.NewGuid(), answers = new[] { seal } });
        Assert.Equal(HttpStatusCode.NoContent, save.StatusCode);
    }

    /// <summary>The stand-in links question 1 of the list. Its mark is missing or forged, and that changes no more than the subject.</summary>
    [Theory]
    [InlineData("2147483647")]
    [InlineData("-5")]
    [InlineData("null")]
    public async Task AForgedMarkIsNoMark(string mark)
    {
        using var ai = new StandInAi();
        await using var server = Server(ai);
        using var client = server.CreateClient();

        var answer = await AskAsync(client, new
        {
            message = "is that bad?",
            registrationNumber = "YP17 KRI",
            history = new object[] { new { question = "is it ok?", goesOnFrom = JsonElement.Parse(mark) }, new { question = "What does P0420 mean?" } }
        });

        // Question 1 names nothing, so the answer goes on from nothing.
        Assert.Equal(JsonValueKind.Null, answer.GetProperty("goesOnFrom").ValueKind);
        Assert.DoesNotContain("P0420", answer.GetProperty("summary").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task AtTheDailyLimit_AFollowUpGetsTheTopics()
    {
        using var ai = new StandInAi();
        await using var server = Server(ai, limitPounds: "0");
        using var client = server.CreateClient();

        var reply = await AskAsync(client, new
        {
            message = "is that dangerous?",
            registrationNumber = "YP17 KRI",
            history = new[] { new { question = "Any faults?", topic = "History" } }
        });

        Assert.Equal("TopicNeeded", reply.GetProperty("status").GetString());
        Assert.Empty(ai.Sent);
    }

    [Theory]
    [InlineData("/v1/assistant/run")]
    [InlineData("/v1/assistant/stream")]
    public async Task TooLongOrEmptyEarlierQuestions_AreRefusedBeforeTheAi(string path)
    {
        using var ai = new StandInAi();
        await using var server = Server(ai);
        using var client = server.CreateClient();
        var good = new { question = new string('a', 1_000) };
        foreach (var history in (object?[][])
        [
            [new { question = new string('a', 1_001) }],
            [new { question = " " }],
            [new { topic = "History" }],
            [null]
        ])
        {
            using var response = await client.PostAsJsonAsync(path, new { message = "is it?", history });
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        }

        // The limit on how many is the harness's own, and it says why.
        using var tooMany = await client.PostAsJsonAsync(path, new { message = "is it?", history = new[] { good, good, good, good } });
        Assert.Contains("the limit is 3 messages", await tooMany.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Empty(ai.Sent);
        using var most = await client.PostAsJsonAsync(path, new { message = "is it?", history = new[] { good, good, good } });
        Assert.Equal(HttpStatusCode.OK, most.StatusCode);
    }

    [Fact]
    public async Task NoEarlierQuestionIsSavedWithTheAnswer()
    {
        using var ai = new StandInAi();
        await using var server = Server(ai);
        using var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", "driver-memory");

        using var answer = await client.PostAsJsonAsync("/v1/assistant/run", new
        {
            message = "is that dangerous?",
            registrationNumber = "YP17 KRI",
            history = new[] { new { question = "zzearlier words", topic = "History" } }
        });
        var seal = JsonElement.Parse(await answer.Content.ReadAsStringAsync()).GetProperty("saveSeal");
        using var save = await client.PostAsJsonAsync("/v1/cases/save-conversation", new { conversationId = Guid.NewGuid(), answers = new[] { seal } });
        Assert.Equal(HttpStatusCode.NoContent, save.StatusCode);
        using var saved = await client.PostAsJsonAsync("/v1/cases/open-car", new { registrationNumber = "YP17 KRI" });

        var body = await saved.Content.ReadAsStringAsync();
        Assert.Contains("is that dangerous?", body, StringComparison.Ordinal);
        Assert.DoesNotContain("zzearlier", body, StringComparison.Ordinal);
    }
}
