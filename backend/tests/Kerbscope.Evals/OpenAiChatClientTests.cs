using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.SpecialistAgents;

namespace Kerbscope.Evals;

/// <summary>What OpenAI gets and what we make of its replies, with a stand-in for the service.</summary>
public sealed class OpenAiChatClientTests
{
    private const string Good = """{"facts":[],"about":0,"outcome":"no_source"}""";

    [Theory]
    [InlineData("gpt-6-luna")]
    [InlineData("gpt-6.1-terra")]
    public async Task ItGetsTheSameQuestion_InAStrictForm_AndKeepsNothing(string model)
    {
        var (result, service) = await AskAsync(model, HttpStatusCode.OK, Good);

        Assert.NotNull(result.Found);
        // The first call writes the searches, and the second one chooses.
        // The searches, the choice, and a second look because it chose nothing.
        Assert.Equal(3, service.Sent.Count);
        using var sent = JsonDocument.Parse(service.Sent[1]);
        var root = sent.RootElement;
        Assert.Equal(model, root.GetProperty("model").GetString());
        Assert.Equal("low", root.GetProperty("reasoning_effort").GetString());
        Assert.False(root.GetProperty("store").GetBoolean());
        Assert.Equal(1_500, root.GetProperty("max_completion_tokens").GetInt32());
        Assert.False(root.TryGetProperty("temperature", out _));
        var form = root.GetProperty("response_format").GetProperty("json_schema");
        Assert.True(form.GetProperty("strict").GetBoolean());
        Assert.Equal(["facts", "about", "outcome"], form.GetProperty("schema").GetProperty("required").EnumerateArray().Select(name => name.GetString()));
        Assert.Contains("MOT 5.2.3", root.GetProperty("messages").GetRawText(), StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(HttpStatusCode.OK, "length")]
    [InlineData(HttpStatusCode.TooManyRequests, "stop")]
    public async Task ABadReply_IsNeverSentTwice_AndTodaysPathAnswers(HttpStatusCode status, string finish)
    {
        var (result, service) = await AskAsync("gpt-6-luna", status, Good, finish);

        Assert.Null(result.Found);
        // One call to write the searches, and one to choose.
        Assert.Equal(2, service.Sent.Count);
    }

    /// <summary>Without a stop reason the run counts a fault of the service and asks again. With one, it is the model's own result.</summary>
    [Theory]
    [InlineData("length", "content", "length")]
    [InlineData("stop", "refusal", "refusal")]
    [InlineData(null, "content", null)]
    public async Task OnlyTheModelsOwnStop_HasAStopReason(string? finish, string part, string? expected)
    {
        using var http = new HttpClient(new Service(HttpStatusCode.OK, Good, finish, part));
        using var ai = new OpenAiChatClient("made-up", "gpt-6-luna", http);

        var error = await Assert.ThrowsAsync<InvalidOperationException>(() => ai.GetResponseAsync([new(Microsoft.Extensions.AI.ChatRole.User, "hello")]));

        Assert.Equal(expected, error.Data[AnthropicChatClient.StopReasonKey]);
    }

    /// <summary>An outage would else use up the limit of the day, and stop the AI of today's path too.</summary>
    [Theory]
    [InlineData(HttpStatusCode.TooManyRequests, null, true)]
    [InlineData(HttpStatusCode.InternalServerError, null, true)]
    [InlineData(HttpStatusCode.OK, HttpRequestError.ConnectionError, true)]
    [InlineData(HttpStatusCode.OK, HttpRequestError.NameResolutionError, true)]
    [InlineData(HttpStatusCode.OK, HttpRequestError.ResponseEnded, false)]
    public async Task ACallThatNobodyAnswered_CostsNothing(HttpStatusCode status, HttpRequestError? lost, bool isFree)
    {
        using var http = new HttpClient(new Service(status, Good, "stop") { Lost = lost });
        using var ai = new OpenAiChatClient("made-up", "gpt-6-luna", http);
        var (meter, spent) = PaidRun.Metered(ai, new LlmOptions { Model = "gpt-6-luna" }, 1m);

        await Assert.ThrowsAsync<HttpRequestException>(() => meter.GetResponseAsync([new(Microsoft.Extensions.AI.ChatRole.User, "hello")]));

        Assert.Equal(isFree, await spent() == 0m);
    }

    private static async Task<(AgentRunResult Result, Service Service)> AskAsync(string model, HttpStatusCode status, string says, string finish = "stop")
    {
        var service = new Service(status, says, finish);
        using var http = new HttpClient(service);
        using var ai = new OpenAiChatClient("made-up", model, http);
        var llm = new LlmOptions { Model = model };
        var (meter, _) = PaidRun.Metered(ai, llm, 1m);
        var harness = FactRun.Harness(null, llm, data => new FactFinder(meter, data, model));
        var agent = KerbscopeAgentCatalog.MotHistoryAnalyst;
        var handoff = new AgentHandoff("test", agent.Name, agent.Id, "history", "test");
        return (await harness.RunAsync(agent, handoff, new AgentRunRequest("Does a tyre with a lump fail the MOT?")), service);
    }

    private sealed class Service(HttpStatusCode status, string says, string? finish, string part = "content") : HttpMessageHandler
    {
        public List<string> Sent { get; } = [];

        public HttpRequestError? Lost { get; init; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Sent.Add(await request.Content!.ReadAsStringAsync(cancellationToken));
            if (Lost is { } kind)
            {
                throw new HttpRequestException(kind);
            }

            string[] events =
            [
                $$$"""{"id":"1","object":"chat.completion.chunk","created":1,"model":"m","choices":[{"index":0,"delta":{"role":"assistant","{{{part}}}":{{{JsonSerializer.Serialize(says)}}}},"finish_reason":null}]}""",
                $$$"""{"id":"1","object":"chat.completion.chunk","created":1,"model":"m","choices":[{"index":0,"delta":{},"finish_reason":{{{JsonSerializer.Serialize(finish)}}}}]}""",
                """{"id":"1","object":"chat.completion.chunk","created":1,"model":"m","choices":[],"usage":{"prompt_tokens":100,"completion_tokens":20,"total_tokens":120}}""",
                "[DONE]"
            ];
            return new(status)
            {
                Content = status == HttpStatusCode.OK
                    ? new StringContent(string.Concat(events.Select(data => $"data: {data}\n\n")), Encoding.UTF8, "text/event-stream")
                    : new StringContent("{}", Encoding.UTF8, "application/json")
            };
        }
    }
}
