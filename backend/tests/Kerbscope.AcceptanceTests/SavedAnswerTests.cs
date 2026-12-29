using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Interfaces;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// A saved car holds the answer that the person saw (#364). The AI service is a stand-in that gives the
/// specialist, so nothing is paid.
/// </summary>
public sealed class SavedAnswerTests
{
    private const string Plate = "YP17KRI";
    private const string Driver = "driver-saved";
    private const string RecallQuestion = "Any recalls on thsi car?";
    private const string Run = "/v1/assistant/run";
    private const string Streamed = "/v1/assistant/stream";

    private sealed class StandInAi(string specialist) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var text = JsonSerializer.Serialize(JsonSerializer.Serialize(new { specialist }));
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

    /// <summary>Asks as a signed-in person. Gives the reply and what the saved car then holds, or null.</summary>
    private static async Task<(JsonElement Reply, VehicleCaseRunRecord? Saved)> AskAsync(
        string path, string specialist, object question, string savedUnder = Plate,
        IKerbscopeAgentHarness? harness = null)
    {
        using var ai = new StandInAi(specialist);
        await using var server = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseSetting("Llm:ApiKey", "test-value")
            .UseSetting("Llm:BaseUrl", "http://localhost:1")
            .UseSetting("ConnectionStrings:kerbscope", string.Empty)
            .ConfigureTestServices(services =>
            {
                services.AddHttpClient<AnthropicChatClient>().ConfigurePrimaryHttpMessageHandler(() => ai);
                if (harness is not null)
                {
                    services.AddSingleton(harness);
                }
            }));
        using var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", Driver);

        using var response = await client.PostAsJsonAsync(path, question);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        const string lastEvent = "event: final-result\ndata: ";
        if (path == Streamed)
        {
            body = body[(body.IndexOf(lastEvent, StringComparison.Ordinal) + lastEvent.Length)..];
        }

        var store = server.Services.GetRequiredService<IVehicleCaseMemoryStore>();
        var saved = await store.GetCaseAsync(Driver, savedUnder);
        return (JsonElement.Parse(body), saved is null ? null : Assert.Single(saved.Runs));
    }

    [Theory]
    [InlineData(Run)]
    [InlineData(Streamed)]
    public async Task ARecallCard_IsSavedAsANote_NotAsTheAnswerItReplaced(string path)
    {
        var (reply, saved) = await AskAsync(
            path,
            KerbscopeAgentCatalog.MotHistoryAnalystId,
            new { message = RecallQuestion, registrationNumber = Plate, recallQuestion = true });

        Assert.NotNull(saved);
        Assert.Equal(RecallQuestion, saved.UserMessage);
        Assert.Equal("Safety recalls", saved.Summary);
        Assert.Equal("recall-card", saved.ReasonCode);
        Assert.NotEqual(reply.GetProperty("summary").GetString(), saved.Summary);
        // The page shows the card because of this, so the two cannot differ.
        Assert.True(reply.GetProperty("showsRecallCard").GetBoolean());
    }

    [Theory]
    [InlineData(Run, "Is this a good buy?", false, KerbscopeAgentCatalog.MotHistoryAnalystId, "Completed")]
    [InlineData(Streamed, "Is this a good buy?", false, KerbscopeAgentCatalog.MotHistoryAnalystId, "Completed")]
    // Too many earlier messages, so the answer is a refusal, and a refusal stays.
    [InlineData(Run, RecallQuestion, true, KerbscopeAgentCatalog.MotHistoryAnalystId, "PolicyBlocked", 200)]
    // No record of this car: the page shows these words.
    [InlineData(Run, "Is this a good buy?", false, KerbscopeAgentCatalog.MotHistoryAnalystId, "EvidenceUnavailable", 0, "ZZ99ZZZ")]
    public async Task OtherAnswers_AreSavedAsTheyWereShown(
        string path, string message, bool recallQuestion, string specialist, string status, int earlier = 0, string plate = Plate)
    {
        var (reply, saved) = await AskAsync(
            path, specialist, new
            {
                message,
                registrationNumber = plate,
                recallQuestion,
                history = Enumerable.Repeat(new { role = "user", content = "Hello" }, earlier)
            }, plate);

        Assert.NotNull(saved);
        Assert.Equal(status, reply.GetProperty("status").GetString());
        Assert.Equal(status, saved.Status);
        Assert.Equal(reply.GetProperty("summary").GetString(), saved.Summary);
        Assert.Equal(reply.GetProperty("handoff").GetProperty("reasonCode").GetString(), saved.ReasonCode);
        Assert.False(reply.GetProperty("showsRecallCard").GetBoolean());
    }

    /// <summary>The page then shows a form, or asks which car it is, so the person has no answer yet.</summary>
    [Theory]
    [InlineData(RecallQuestion, true, KerbscopeAgentCatalog.MotHistoryAnalystId, null, "recall-card")]
    [InlineData("What is the weather on Mars?", false, KerbscopeAgentCatalog.MotHistoryAnalystId, null, "which-car")]
    [InlineData("Who pays for a recall repair?", false, KerbscopeAgentCatalog.ConsumerRightsSpecialistId, Plate, "missing-cra-input")]
    [InlineData("Is my garage quote fair?", false, KerbscopeAgentCatalog.MechanicQuoteAuditorId, Plate, "missing-quote-items")]
    [InlineData("Is my garage quote fair?", false, KerbscopeAgentCatalog.MechanicQuoteAuditorId, null, "missing-quote-items")]
    public async Task WithNoAnswerOnThePage_NothingIsSaved(
        string message, bool recallQuestion, string specialist, string? plate, string shown)
    {
        foreach (var path in new[] { Run, Streamed })
        {
            var (reply, saved) = await AskAsync(
                path, specialist, new { message, registrationNumber = plate, recallQuestion }, plate ?? "GENERAL");

            Assert.Null(saved);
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
    }

    /// <summary>Stands in for a visitor who has no car check left.</summary>
    private sealed class NoCheckLeft : IKerbscopeAgentHarness
    {
        public Task<AgentRunResult> RunAsync(
            AgentDefinition agent,
            AgentHandoff handoff,
            AgentRunRequest request,
            Func<AgentRunEvent, CancellationToken, ValueTask>? onEvent = null,
            CancellationToken cancellationToken = default) =>
            Task.FromResult(new AgentRunResult(
                Guid.NewGuid(), handoff, AgentRunStatuses.LimitReached, "The limit.", [], [], [], false, null, []));
    }

    /// <summary>The open car's card needs no new car check, so the person sees it also after the limit.</summary>
    [Fact]
    public async Task ARecallCardAfterTheLimit_IsSavedAsANoteToo()
    {
        var (reply, saved) = await AskAsync(
            Run,
            KerbscopeAgentCatalog.MotHistoryAnalystId,
            new { message = RecallQuestion, registrationNumber = Plate, recallQuestion = true },
            harness: new NoCheckLeft());

        Assert.Equal(AgentRunStatuses.LimitReached, reply.GetProperty("status").GetString());
        Assert.True(reply.GetProperty("showsRecallCard").GetBoolean());
        Assert.NotNull(saved);
        Assert.Equal(("Safety recalls", AgentRunStatuses.Completed), (saved.Summary, saved.Status));
    }
}
