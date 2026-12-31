using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Agents.Llm;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// Questions that are not about used cars, and greetings, through the whole server (#288). The AI service is a
/// stand-in that gives the choice, so nothing is paid.
/// </summary>
public sealed class ScopeApiTests
{
    private const string OffTopicWords =
        "We can only help with used cars. You can ask about a car's MOT, a garage quote, a finance offer, your rights or a letter.";
    private const string GreetingWords = "Enter a number plate, or ask a question about a used car.";

    private sealed class StandInAi(string choice) : HttpMessageHandler
    {
        public int Calls { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls++;
            var text = JsonSerializer.Serialize(JsonSerializer.Serialize(new { specialist = choice }));
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(
                    "data: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":900,\"output_tokens\":1}}}\n" +
                    $"data: {{\"type\":\"content_block_delta\",\"index\":0,\"delta\":{{\"type\":\"text_delta\",\"text\":{text}}}}}\n" +
                    "data: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"end_turn\"},\"usage\":{\"output_tokens\":20}}\n" +
                    "data: {\"type\":\"message_stop\"}\n",
                    Encoding.UTF8,
                    "text/event-stream")
            });
        }
    }

    private static WebApplicationFactory<Program> Server(StandInAi ai) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseSetting("Llm:ApiKey", "test-value")
            .UseSetting("Llm:BaseUrl", "http://localhost:1")
            .UseSetting("ConnectionStrings:kerbscope", string.Empty)
            .ConfigureServices(services => services
                .AddHttpClient<AnthropicChatClient>()
                .ConfigurePrimaryHttpMessageHandler(() => ai)));

    [Theory]
    [InlineData("/v1/assistant/run", "off-topic", "OffTopic", OffTopicWords)]
    [InlineData("/v1/assistant/stream", "off-topic", "OffTopic", OffTopicWords)]
    [InlineData("/v1/assistant/run", "greeting", "Greeting", GreetingWords)]
    [InlineData("/v1/assistant/stream", "greeting", "Greeting", GreetingWords)]
    public async Task TheReplyIsOurs_HasNoFacts_AndIsNotSaved(string path, string choice, string status, string words)
    {
        using var ai = new StandInAi(choice);
        await using var server = Server(ai);
        using var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", "driver-scope");

        using var response = await client.PostAsJsonAsync(
            path, new { message = "best pizza in Leeds", registrationNumber = "YP17 KRI" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        if (path.EndsWith("stream", StringComparison.Ordinal))
        {
            // The reply is the only event: no tool ran and no text arrived ahead of it.
            Assert.StartsWith("event: final-result\ndata: ", body, StringComparison.Ordinal);
            body = body["event: final-result\ndata: ".Length..].Trim();
        }

        var result = JsonElement.Parse(body);
        Assert.Equal(status, result.GetProperty("status").GetString());
        Assert.Equal(words, result.GetProperty("summary").GetString());
        Assert.Empty(result.GetProperty("toolReceipts").EnumerateArray());
        Assert.Empty(result.GetProperty("citations").EnumerateArray());
        Assert.Equal(1, ai.Calls);

        using var lookup = await client.PostAsJsonAsync("/v1/cases/open-car", new { registrationNumber = "YP17 KRI" });
        Assert.Equal(HttpStatusCode.NotFound, lookup.StatusCode);
    }
}
