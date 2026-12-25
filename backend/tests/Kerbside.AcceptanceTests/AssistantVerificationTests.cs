using System.Net;
using System.Net.Http.Json;
using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.Json.Serialization;
using Kerbside.Agents.Harness;
using Kerbside.Core.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Kerbside.AcceptanceTests;

public sealed class AssistantVerificationTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private sealed class CountingStubChatClient(string responseText) : IChatClient
    {
        public int CallCount { get; private set; }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages,
            ChatOptions? options = null,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages,
            ChatOptions? options = null,
            [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            CallCount++;
            yield return new ChatResponseUpdate(ChatRole.Assistant, responseText)
            {
                ModelId = "stub-haiku"
            };
            await Task.CompletedTask;
        }

        public object? GetService(Type serviceType, object? serviceKey = null) =>
            serviceType == typeof(ChatClientMetadata) ? new ChatClientMetadata("anthropic") : null;

        public void Dispose()
        {
        }
    }

    private static WebApplicationFactory<Program> CreateFactoryWithStubAi(CountingStubChatClient stubClient) =>
        new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.ConfigureServices(services =>
                {
                    services.RemoveAll<IChatClient>();
                    services.AddSingleton<IChatClient>(stubClient);
                });
            });

    private static List<(string EventName, JsonDocument Data)> ParseSseFrames(string sseBody)
    {
        var frames = new List<(string, JsonDocument)>();
        var blocks = sseBody.Split("\n\n", StringSplitOptions.RemoveEmptyEntries);
        foreach (var block in blocks)
        {
            string? eventName = null;
            string? dataLine = null;
            foreach (var line in block.Split('\n'))
            {
                if (line.StartsWith("event: ", StringComparison.Ordinal))
                {
                    eventName = line["event: ".Length..].Trim();
                }
                else if (line.StartsWith("data: ", StringComparison.Ordinal))
                {
                    dataLine = line["data: ".Length..].Trim();
                }
            }

            if (eventName is not null && dataLine is not null)
            {
                frames.Add((eventName, JsonDocument.Parse(dataLine)));
            }
        }

        return frames;
    }

    [Fact]
    public async Task StreamEndpoint_EmitsVerificationCompletedBeforeAnyAiTextDelta()
    {
        var stubAi = new CountingStubChatClient("""{"facts":["vehicle.ulez","vehicle.identity"]}""");
        await using var factory = CreateFactoryWithStubAi(stubAi);
        using var client = factory.CreateClient();

        var request = new AgentRunRequest("Check MOT history", RegistrationNumber: "LD21 VWG", Topic: HelpTopic.History);

        using var response = await client.PostAsJsonAsync("/v1/assistant/stream", request, JsonOptions);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadAsStringAsync();
        var frames = ParseSseFrames(body);
        try
        {
            var verificationIndex = frames.FindIndex(f => f.EventName == AgentRunEventTypes.VerificationCompleted);
            var textDeltaIndex = frames.FindIndex(f => f.EventName == AgentRunEventTypes.TextDelta);

            Assert.True(verificationIndex >= 0, "Expected verification-completed SSE event.");
            Assert.True(textDeltaIndex >= 0, "Expected text-delta SSE event after verification passes.");
            Assert.True(
                verificationIndex < textDeltaIndex,
                $"Expected verification-completed (index {verificationIndex}) before text-delta (index {textDeltaIndex}).");

            var verificationData = frames[verificationIndex].Data.RootElement.GetProperty("data");
            Assert.True(verificationData.GetProperty("passed").GetBoolean());
            Assert.Equal("facts-selected", verificationData.GetProperty("reasonCode").GetString());
        }
        finally
        {
            foreach (var (_, doc) in frames)
            {
                doc.Dispose();
            }
        }
    }

    [Fact]
    public async Task StreamEndpoint_NeverEmitsTextDeltaWhenAiInventsUngroundedFigures()
    {
        var stubAi = new CountingStubChatClient(
            "You were overcharged by £999.99 and can claim under section 99.");
        await using var factory = CreateFactoryWithStubAi(stubAi);
        using var client = factory.CreateClient();

        var request = new AgentRunRequest("Check MOT history", RegistrationNumber: "LD21 VWG", Topic: HelpTopic.History);

        using var response = await client.PostAsJsonAsync("/v1/assistant/stream", request, JsonOptions);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadAsStringAsync();
        var frames = ParseSseFrames(body);
        try
        {
            Assert.DoesNotContain(frames, f => f.EventName == AgentRunEventTypes.TextDelta);

            var verificationFrame = Assert.Single(frames, f => f.EventName == AgentRunEventTypes.VerificationCompleted);
            var verificationData = verificationFrame.Data.RootElement.GetProperty("data");
            Assert.False(verificationData.GetProperty("passed").GetBoolean());
            Assert.Equal("llm-invalid-selection", verificationData.GetProperty("reasonCode").GetString());

            var finalFrame = Assert.Single(frames, f => f.EventName == "final-result");
            var finalRoot = finalFrame.Data.RootElement;
            Assert.False(finalRoot.GetProperty("verificationPassed").GetBoolean());
            Assert.Equal("llm-invalid-selection", finalRoot.GetProperty("verificationReasonCode").GetString());
            Assert.Equal("deterministic-fallback", finalRoot.GetProperty("synthesisMode").GetString());
            Assert.DoesNotContain("£999.99", finalRoot.GetProperty("summary").GetString() ?? string.Empty);
            Assert.Contains("MOT status Valid (expires ", finalRoot.GetProperty("summary").GetString() ?? string.Empty);
        }
        finally
        {
            foreach (var (_, doc) in frames)
            {
                doc.Dispose();
            }
        }
    }

    [Fact]
    public async Task RunEndpoint_QuoteQuestionWithoutLineItemsAsksForThemWithoutCallingAi()
    {
        var stubAi = new CountingStubChatClient("Not a specialist.");
        await using var factory = CreateFactoryWithStubAi(stubAi);
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            "/v1/assistant/run",
            new AgentRunRequest("Check if this mechanic quote with VAT is fair", Topic: HelpTopic.Quote),
            JsonOptions);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var root = doc.RootElement;

        Assert.Equal(AgentRunStatuses.EvidenceUnavailable, root.GetProperty("status").GetString());
        Assert.Equal("missing-quote-items", root.GetProperty("verificationReasonCode").GetString());
        Assert.False(root.GetProperty("verificationPassed").GetBoolean());
        Assert.Contains("line items", root.GetProperty("summary").GetString() ?? string.Empty, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(0, stubAi.CallCount);
    }

    [Fact]
    public async Task RunEndpoint_ConsumerRightsQuestionWithoutDatesAndSellerTypeAsksForThemAfterOnlyChoosingASpecialist()
    {
        var stubAi = new CountingStubChatClient("""{"specialist":"consumer-rights-specialist"}""");
        await using var factory = CreateFactoryWithStubAi(stubAi);
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            "/v1/assistant/run",
            new AgentRunRequest("Can I reject the car under Consumer Rights Act 2015?"),
            JsonOptions);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var root = doc.RootElement;

        Assert.Equal(AgentRunStatuses.EvidenceUnavailable, root.GetProperty("status").GetString());
        Assert.Equal("missing-cra-input", root.GetProperty("verificationReasonCode").GetString());
        Assert.False(root.GetProperty("verificationPassed").GetBoolean());
        var summary = root.GetProperty("summary").GetString() ?? string.Empty;
        Assert.Contains("purchase date", summary, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("seller type", summary, StringComparison.OrdinalIgnoreCase);
        // One call to choose the specialist, and none to choose facts.
        Assert.Equal(1, stubAi.CallCount);
    }
}
