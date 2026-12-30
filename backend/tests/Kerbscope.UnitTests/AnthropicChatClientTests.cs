using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Core.Models;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.Infrastructure.Rag;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;

namespace Kerbscope.UnitTests;

public sealed class AnthropicChatClientTests
{
    [Fact]
    public async Task GetStreamingResponseAsync_ParsesAnthropicSseDeltasAndSendsRequiredHeaders()
    {
        HttpRequestMessage? captured = null;
        string? capturedBody = null;

        var ssePayload = string.Join("\n",
        [
            "event: message_start",
            "data: {\"type\":\"message_start\",\"message\":{\"id\":\"msg_1\",\"model\":\"claude-haiku-4-5-20251001\"}}",
            "",
            "event: content_block_delta",
            "data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"Verified \"}}",
            "",
            "event: content_block_delta",
            "data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"mileage.\"}}",
            "",
            "event: message_stop",
            "data: {\"type\":\"message_stop\"}",
            ""
        ]);

        var handler = new StubHttpHandler(async (req, ct) =>
        {
            captured = req;
            capturedBody = await req.Content!.ReadAsStringAsync(ct);
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(ssePayload, Encoding.UTF8, "text/event-stream")
            };
        });

        using var httpClient = new HttpClient(handler);
        var options = new LlmOptions
        {
            Provider = "Anthropic",
            BaseUrl = "https://api.anthropic.com",
            ApiKey = "sk-ant-test-key",
            Model = "claude-haiku-4-5-20251001"
        };

        using var client = new AnthropicChatClient(httpClient, options);
        var deltas = new List<string>();
        await foreach (var update in client.GetStreamingResponseAsync(
            [
                new ChatMessage(ChatRole.System, "Ground answers in DVSA evidence."),
                new ChatMessage(ChatRole.User, "Check YP17KRI")
            ]))
        {
            if (!string.IsNullOrEmpty(update.Text))
            {
                deltas.Add(update.Text);
            }
        }

        Assert.NotNull(captured);
        Assert.Equal("https://api.anthropic.com/v1/messages", captured!.RequestUri!.AbsoluteUri);
        Assert.Equal("sk-ant-test-key", captured.Headers.GetValues("x-api-key").Single());
        Assert.Equal("2023-06-01", captured.Headers.GetValues("anthropic-version").Single());
        Assert.Contains("\"stream\":true", capturedBody);
        Assert.Contains("claude-haiku-4-5-20251001", capturedBody);
        Assert.Equal(["Verified ", "mileage."], deltas);
    }

    [Fact]
    public async Task AgentHarness_StreamsTextDeltaEventsWhenLlmClientIsConfigured()
    {
        var mockProvider = new MockVehicleDataProvider();
        var knowledge = new SeedCorpusKnowledgeStore(FindRagSeedDir());
        var dvlaOptions = new DvlaVesOptions();
        var dvsaOptions = new DvsaMotOptions();
        var dataTools = new UkVehicleDataMcpTools(mockProvider, mockProvider, dvlaOptions, dvsaOptions, knowledge);
        var verifierTools = new CarVerifierMcpTools(mockProvider, mockProvider, dvlaOptions, dvsaOptions);
        var llmOptions = new LlmOptions
        {
            Provider = "Anthropic",
            ApiKey = "sk-ant-test",
            Model = "claude-haiku-4-5-20251001"
        };

        var ssePayload = string.Join("\n",
        [
            "event: content_block_delta",
            "data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"{\\\"facts\\\":[\\\"vehicle.ulez\\\",\"}}",
            "",
            "event: content_block_delta",
            "data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"\\\"vehicle.identity\\\"]}\"}}",
            "",
            "event: message_stop",
            "data: {\"type\":\"message_stop\"}",
            ""
        ]);

        using var httpClient = new HttpClient(new StubHttpHandler((_, _) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(ssePayload, Encoding.UTF8, "text/event-stream")
            })));
        using var chatClient = new AnthropicChatClient(httpClient, llmOptions);

        var harness = new KerbscopeAgentHarness(
            new AgentHarnessOptions(),
            new McpOptions(),
            dataTools,
            verifierTools,
            [],
            chatClient,
            llmOptions);

        var multiAgentOptions = new MultiAgentOptions();
        var orchestrator = new KerbscopeMultiAgentOrchestrator(
            multiAgentOptions,
            new SpecialistChooser(multiAgentOptions, new AgentHarnessOptions()),
            harness);

        var streamedEvents = new List<AgentRunEvent>();
        var result = await orchestrator.RunAsync(
            new AgentRunRequest("Check MOT and ULEZ for YP17KRI", RegistrationNumber: "YP17KRI", Topic: HelpTopic.History),
            onEvent: (evt, _) =>
            {
                streamedEvents.Add(evt);
                return ValueTask.CompletedTask;
            });

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.Equal("llm-anthropic", result.SynthesisMode);
        Assert.Equal("claude-haiku-4-5-20251001", result.ModelId);
        // YP17KRI has recorded advisories, so that warning comes before the two facts chosen.
        Assert.StartsWith("DVSA (sample data): Recorded MOT items:", result.Summary, StringComparison.Ordinal);
        Assert.Contains(
            "DVLA (sample data) ULEZ check: Euro 6 petrol and petrol hybrid cars meet London's ULEZ standard, which needs Euro 4 or newer.\nDVLA (sample data): 2017 FORD FIESTA ZETEC,",
            result.Summary,
            StringComparison.Ordinal);
        Assert.True(result.VerificationPassed);
        Assert.Equal("facts-selected", result.VerificationReasonCode);
        Assert.Contains(result.ToolReceipts, r => r.ToolName == "dvsa_mot_history" && r.Succeeded);
        var verificationIndex = streamedEvents.FindIndex(e => e.Type == AgentRunEventTypes.VerificationCompleted);
        var deltaIndex = streamedEvents.FindIndex(e => e.Type == AgentRunEventTypes.TextDelta);
        Assert.True(verificationIndex >= 0 && deltaIndex > verificationIndex);
        Assert.Equal(result.Summary, streamedEvents[deltaIndex].Data["delta"]);
    }

    [Fact]
    public async Task AgentHarness_FallsBackToDeterministicSummaryWhenUpstreamLlmFails()
    {
        var mockProvider = new MockVehicleDataProvider();
        var knowledge = new SeedCorpusKnowledgeStore(FindRagSeedDir());
        var dvlaOptions = new DvlaVesOptions();
        var dvsaOptions = new DvsaMotOptions();
        var dataTools = new UkVehicleDataMcpTools(mockProvider, mockProvider, dvlaOptions, dvsaOptions, knowledge);
        var verifierTools = new CarVerifierMcpTools(mockProvider, mockProvider, dvlaOptions, dvsaOptions);
        var llmOptions = new LlmOptions
        {
            Provider = "Anthropic",
            ApiKey = "sk-ant-test",
            Model = "claude-haiku-4-5-20251001"
        };

        using var httpClient = new HttpClient(new StubHttpHandler((_, _) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.TooManyRequests))));
        using var chatClient = new AnthropicChatClient(httpClient, llmOptions);

        var harness = new KerbscopeAgentHarness(
            new AgentHarnessOptions(),
            new McpOptions(),
            dataTools,
            verifierTools,
            [],
            chatClient,
            llmOptions);

        var multiAgentOptions = new MultiAgentOptions();
        var orchestrator = new KerbscopeMultiAgentOrchestrator(
            multiAgentOptions,
            new SpecialistChooser(multiAgentOptions, new AgentHarnessOptions()),
            harness);

        var result = await orchestrator.RunAsync(
            new AgentRunRequest("Check MOT and ULEZ for YP17KRI", RegistrationNumber: "YP17KRI", Topic: HelpTopic.History));

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.Equal("deterministic-fallback", result.SynthesisMode);
        Assert.Null(result.ModelId);
        Assert.Contains("2017 FORD FIESTA", result.Summary, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task AgentHarness_FallsBackWhenStreamTruncatesBeforeMessageStopAndIncludesRagPassageContent()
    {
        string? capturedRequestBody = null;
        var mockProvider = new MockVehicleDataProvider();
        var knowledge = new SeedCorpusKnowledgeStore(FindRagSeedDir());
        var dvlaOptions = new DvlaVesOptions();
        var dvsaOptions = new DvsaMotOptions();
        var dataTools = new UkVehicleDataMcpTools(mockProvider, mockProvider, dvlaOptions, dvsaOptions, knowledge);
        var verifierTools = new CarVerifierMcpTools(mockProvider, mockProvider, dvlaOptions, dvsaOptions);
        var llmOptions = new LlmOptions
        {
            Provider = "Anthropic",
            ApiKey = "sk-ant-test",
            Model = "claude-haiku-4-5-20251001"
        };

        // Truncated stream: emits partial text but ends before message_stop.
        var truncatedSse = string.Join("\n",
        [
            "event: content_block_delta",
            "data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"Partial unfinished advice...\"}}",
            ""
        ]);

        using var httpClient = new HttpClient(new StubHttpHandler(async (req, ct) =>
        {
            capturedRequestBody = await req.Content!.ReadAsStringAsync(ct);
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(truncatedSse, Encoding.UTF8, "text/event-stream")
            };
        }));
        using var chatClient = new AnthropicChatClient(httpClient, llmOptions);

        var harness = new KerbscopeAgentHarness(
            new AgentHarnessOptions(),
            new McpOptions(),
            dataTools,
            verifierTools,
            [],
            chatClient,
            llmOptions);

        var multiAgentOptions = new MultiAgentOptions();
        var orchestrator = new KerbscopeMultiAgentOrchestrator(
            multiAgentOptions,
            new SpecialistChooser(multiAgentOptions, new AgentHarnessOptions()),
            harness);

        var result = await orchestrator.RunAsync(
            new AgentRunRequest(
                "What is my short-term right to reject under Consumer Rights Act 2015?",
                CraInput: new CraCheckInput(
                    new DateOnly(2026, 12, 1),
                    new DateOnly(2026, 12, 10),
                    SellerType.Dealer,
                    PaymentMethod.Cash),
                Topic: HelpTopic.Rights));

        Assert.NotNull(capturedRequestBody);
        Assert.Contains("source.1: ", capturedRequestBody, StringComparison.Ordinal);
        Assert.Contains("[OGL-3.0]", capturedRequestBody, StringComparison.Ordinal);
        Assert.Contains("30 days", capturedRequestBody, StringComparison.OrdinalIgnoreCase);

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.Equal("deterministic-fallback", result.SynthesisMode);
        Assert.Null(result.ModelId);
        Assert.DoesNotContain("Partial unfinished advice", result.Summary, StringComparison.Ordinal);
    }

    [Fact]
    public async Task AgentHarness_FallsBackWhenAnthropicStopsDueToMaxTokens()
    {
        var mockProvider = new MockVehicleDataProvider();
        var knowledge = new SeedCorpusKnowledgeStore(FindRagSeedDir());
        var dvlaOptions = new DvlaVesOptions();
        var dvsaOptions = new DvsaMotOptions();
        var dataTools = new UkVehicleDataMcpTools(mockProvider, mockProvider, dvlaOptions, dvsaOptions, knowledge);
        var verifierTools = new CarVerifierMcpTools(mockProvider, mockProvider, dvlaOptions, dvsaOptions);
        var llmOptions = new LlmOptions
        {
            Provider = "Anthropic",
            ApiKey = "sk-ant-test",
            Model = "claude-haiku-4-5-20251001"
        };

        var maxTokensSse = string.Join("\n",
        [
            "event: content_block_delta",
            "data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"Truncated output at token cap\"}}",
            "",
            "event: message_delta",
            "data: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"max_tokens\"}}",
            "",
            "event: message_stop",
            "data: {\"type\":\"message_stop\"}",
            ""
        ]);

        using var httpClient = new HttpClient(new StubHttpHandler((_, _) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(maxTokensSse, Encoding.UTF8, "text/event-stream")
            })));
        using var chatClient = new AnthropicChatClient(httpClient, llmOptions);

        var harness = new KerbscopeAgentHarness(
            new AgentHarnessOptions(),
            new McpOptions(),
            dataTools,
            verifierTools,
            [],
            chatClient,
            llmOptions);

        var multiAgentOptions = new MultiAgentOptions();
        var orchestrator = new KerbscopeMultiAgentOrchestrator(
            multiAgentOptions,
            new SpecialistChooser(multiAgentOptions, new AgentHarnessOptions()),
            harness);

        var result = await orchestrator.RunAsync(
            new AgentRunRequest("Check MOT and ULEZ for YP17KRI", RegistrationNumber: "YP17KRI", Topic: HelpTopic.History));

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.Equal("deterministic-fallback", result.SynthesisMode);
        Assert.Null(result.ModelId);
        Assert.DoesNotContain("Truncated output at token cap", result.Summary, StringComparison.Ordinal);
    }

    [Fact]
    public async Task AgentHarness_CompletesRequiredVerificationWhenToolBudgetIsTwo()
    {
        var mockProvider = new MockVehicleDataProvider();
        var knowledge = new SeedCorpusKnowledgeStore(FindRagSeedDir());
        var dvlaOptions = new DvlaVesOptions();
        var dvsaOptions = new DvsaMotOptions();
        var dataTools = new UkVehicleDataMcpTools(mockProvider, mockProvider, dvlaOptions, dvsaOptions, knowledge);
        var verifierTools = new CarVerifierMcpTools(mockProvider, mockProvider, dvlaOptions, dvsaOptions);

        var harness = new KerbscopeAgentHarness(
            new AgentHarnessOptions { MaximumToolIterations = 2 },
            new McpOptions(),
            dataTools,
            verifierTools,
            []);

        var multiAgentOptions = new MultiAgentOptions();
        var orchestrator = new KerbscopeMultiAgentOrchestrator(
            multiAgentOptions,
            new SpecialistChooser(multiAgentOptions, new AgentHarnessOptions()),
            harness);

        var result = await orchestrator.RunAsync(
            new AgentRunRequest("Check MOT and ULEZ for YP17KRI", RegistrationNumber: "YP17KRI", Topic: HelpTopic.History));

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.Equal(2, result.ToolReceipts.Count);
        Assert.Contains(result.ToolReceipts, r => r.ToolName == "dvla_ves_lookup" && r.Succeeded);
        Assert.Contains(result.ToolReceipts, r => r.ToolName == "verify_mileage_and_ulez" && r.Succeeded);
    }

    [Fact]
    public async Task SendsTheJsonSchemaWhenAsked()
    {
        var schema = JsonElement.Parse(
            """{"type":"object","properties":{"facts":{"type":"array"}},"required":["facts"],"additionalProperties":false}""");

        using var body = await CaptureRequestBodyAsync(
            new ChatOptions { ResponseFormat = ChatResponseFormat.ForJsonSchema(schema) });

        var format = body.RootElement.GetProperty("output_config").GetProperty("format");
        Assert.Equal("json_schema", format.GetProperty("type").GetString());
        Assert.True(JsonElement.DeepEquals(schema, format.GetProperty("schema")));
    }

    [Fact]
    public async Task LeavesOutputConfigOutOtherwise()
    {
        foreach (var chatOptions in new[]
        {
            null,
            new ChatOptions { ResponseFormat = ChatResponseFormat.Text },
            new ChatOptions { ResponseFormat = ChatResponseFormat.Json }
        })
        {
            using var body = await CaptureRequestBodyAsync(chatOptions);

            Assert.False(body.RootElement.TryGetProperty("output_config", out _));
        }
    }

    [Fact]
    public async Task ChoosingFactsWithHaiku45_SendsATemperatureAndNoEffort()
    {
        using var body = await CaptureRequestBodyAsync(new LlmOptions().FactOptionsFor("claude-haiku-4-5-20251001"));

        var root = body.RootElement;
        Assert.Equal("claude-haiku-4-5-20251001", root.GetProperty("model").GetString());
        Assert.Equal(256, root.GetProperty("max_tokens").GetInt32());
        Assert.Equal(0.2, root.GetProperty("temperature").GetDouble(), precision: 5);
        Assert.False(root.TryGetProperty("output_config", out _));
        Assert.False(root.TryGetProperty("thinking", out _));
    }

    [Fact]
    public async Task ChoosingFactsWithHaiku55_SendsAnEffortAndNoTemperature()
    {
        using var body = await CaptureRequestBodyAsync(new LlmOptions().FactOptionsFor("claude-haiku-5-5"));

        var root = body.RootElement;
        Assert.Equal("claude-haiku-5-5", root.GetProperty("model").GetString());
        // Its thinking is on by default and counts in this limit.
        Assert.Equal(1000, root.GetProperty("max_tokens").GetInt32());
        Assert.False(root.TryGetProperty("temperature", out _));
        Assert.False(root.TryGetProperty("thinking", out _));
        Assert.Equal("low", root.GetProperty("output_config").GetProperty("effort").GetString());
    }

    /// <summary>An agent of Microsoft Agent Framework puts its instructions in the options, and not in a message (#487).</summary>
    [Fact]
    public async Task AnAgentsInstructionsAreSentAsTheSystemText()
    {
        using var body = await CaptureRequestBodyAsync(new ChatOptions { Instructions = " Only pick ids.\n" });

        Assert.Equal("Only pick ids.", body.RootElement.GetProperty("system").GetString());
        Assert.Equal(["user"], body.RootElement.GetProperty("messages").EnumerateArray().Select(m => m.GetProperty("role").GetString()));
    }

    private static async Task<JsonDocument> CaptureRequestBodyAsync(ChatOptions? chatOptions)
    {
        string? capturedBody = null;
        using var httpClient = new HttpClient(new StubHttpHandler(async (req, ct) =>
        {
            capturedBody = await req.Content!.ReadAsStringAsync(ct);
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("data: {\"type\":\"message_stop\"}", Encoding.UTF8, "text/event-stream")
            };
        }));
        using var client = new AnthropicChatClient(httpClient, new LlmOptions { ApiKey = "sk-ant-test" });

        await client.GetResponseAsync([new ChatMessage(ChatRole.User, "Pick facts.")], chatOptions);

        return JsonDocument.Parse(capturedBody!);
    }

    private static string FindRagSeedDir()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(dir.FullName, "data", "rag-seed");
            if (Directory.Exists(candidate))
            {
                return candidate;
            }
            dir = dir.Parent;
        }

        throw new DirectoryNotFoundException("Could not locate data/rag-seed.");
    }

    private sealed class StubHttpHandler(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> responder) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            responder(request, cancellationToken);
    }
}
