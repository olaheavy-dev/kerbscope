using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Agents.Llm;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>The whole server at the owner's daily AI limit (#280). The AI service is a stand-in, so nothing is paid.</summary>
public sealed class AiDailyLimitApiTests
{
    private const string Reply = """
        data: {"type":"message_start","message":{"usage":{"input_tokens":900,"output_tokens":1}}}
        data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"{\"specialist\":\"mot-history-analyst\"}"}}
        data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":20}}
        data: {"type":"message_stop"}
        """;

    private sealed class StandInAi : HttpMessageHandler
    {
        public int Calls { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls++;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(Reply, Encoding.UTF8, "text/event-stream")
            });
        }
    }

    private static WebApplicationFactory<Program> Server(StandInAi ai, string limitPounds) =>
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
    public async Task BelowTheLimit_TheAiIsAsked()
    {
        using var ai = new StandInAi();
        await using var server = Server(ai, "1.00");
        using var client = server.CreateClient();

        await AskAsync(client, new { message = "Is this car safe?", registrationNumber = "YP17 KRI" });

        Assert.Equal(2, ai.Calls);
    }

    [Fact]
    public async Task AtTheLimit_ThePersonChoosesATopic_AndGetsEveryCheckedFact()
    {
        using var ai = new StandInAi();
        await using var server = Server(ai, "0");
        using var client = server.CreateClient();

        var typed = await AskAsync(client, new { message = "Is this car safe?", registrationNumber = "YP17 KRI" });
        var chosen = await AskAsync(client, new { message = "Is this car safe?", registrationNumber = "YP17 KRI", topic = "History" });

        Assert.Equal("TopicNeeded", typed.GetProperty("status").GetString());
        Assert.Equal("Completed", chosen.GetProperty("status").GetString());
        Assert.NotEmpty(chosen.GetProperty("summary").GetString()!);
        Assert.Equal(0, ai.Calls);
    }

    [Theory]
    [InlineData("/v1/assistant/run")]
    [InlineData("/v1/assistant/stream")]
    public async Task AQuestionOverAThousandCharacters_IsRefusedBeforeTheAi(string path)
    {
        using var ai = new StandInAi();
        await using var server = Server(ai, "1.00");
        using var client = server.CreateClient();

        using var tooLong = await client.PostAsJsonAsync(path, new { message = new string('a', 1_001), topic = "History" });
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
        Assert.Contains("1,000 characters", await tooLong.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal(0, ai.Calls);

        using var longest = await client.PostAsJsonAsync(path, new { message = new string('a', 1_000), topic = "History" });
        Assert.Equal(HttpStatusCode.OK, longest.StatusCode);
    }

    [Fact]
    public async Task ALiveServerWithAnAiKeyAndNoDatabase_DoesNotStart()
    {
        await using var server = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => MadeUpCarsTests.AsLive(builder)
            .UseSetting("Llm:ApiKey", "test-value")
            .UseSetting("ConnectionStrings:kerbscope", string.Empty));

        var error = Assert.Throws<InvalidOperationException>(() => server.CreateClient());

        Assert.Contains("ConnectionStrings__kerbscope", error.Message, StringComparison.Ordinal);
    }
}
