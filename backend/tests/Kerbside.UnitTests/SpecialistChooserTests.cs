using System.Net;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using Kerbside.Agents.Harness;
using Kerbside.Agents.Llm;
using Kerbside.Agents.Orchestrators;
using Kerbside.Agents.SpecialistAgents;
using Kerbside.Core.Models;
using Microsoft.Extensions.AI;

namespace Kerbside.UnitTests;

public sealed class SpecialistChooserTests
{
    private const string History = KerbsideAgentCatalog.MotHistoryAnalystId;
    private const string Quote = KerbsideAgentCatalog.MechanicQuoteAuditorId;
    private const string Rights = KerbsideAgentCatalog.ConsumerRightsSpecialistId;
    private const string Letter = KerbsideAgentCatalog.AdvocateLetterDrafterId;

    private static readonly CraCheckInput Details = new(
        new DateOnly(2026, 11, 1), new DateOnly(2026, 11, 10), SellerType.Dealer, PaymentMethod.Cash);

    private static string Choice(string id) => JsonSerializer.Serialize(new { specialist = id });

    private static SpecialistChooser Chooser(IChatClient? ai, bool enabled = true, TimeSpan? limit = null) =>
        new(new KerbsideAgentRouter(new MultiAgentOptions()), new AgentHarnessOptions { Enabled = enabled }, ai, limit: limit);

    [Theory]
    [InlineData(History)]
    [InlineData(Quote)]
    [InlineData(Rights)]
    [InlineData(Letter)]
    public async Task TheAiChoosesTheSpecialist(string id)
    {
        var decision = await Chooser(new Ai(Choice(id))).ChooseAsync(new AgentRunRequest("Hello"));

        Assert.Equal(id, decision.SelectedAgent.Id);
        Assert.Equal(id, decision.Handoff.ToAgentId);
        Assert.Equal(KerbsideAgentRouter.AiReasonCode, decision.Handoff.ReasonCode);
    }

    [Theory]
    [InlineData("")]
    [InlineData("not json")]
    [InlineData("[]")]
    [InlineData("{\"specialist\":null}")]
    [InlineData("{\"specialist\":7}")]
    [InlineData("{\"specialist\":\"someone-else\"}")]
    [InlineData("{\"facts\":[]}")]
    [InlineData("error")]
    [InlineData("slow")]
    public async Task TheWordListsDecideWhenTheAiCannot(string reply)
    {
        var decision = await Chooser(new Ai(reply), limit: TimeSpan.FromMilliseconds(100))
            .ChooseAsync(new AgentRunRequest("Audit this garage quote"));

        Assert.Equal(Quote, decision.SelectedAgent.Id);
        Assert.Equal("quote-audit-intent-detected", decision.Handoff.ReasonCode);
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, false)]
    [InlineData(true, true)]
    public async Task TheAiIsNotAsked(bool assistantOn, bool hasQuoteLines)
    {
        var ai = new Ai(Choice(History));

        var decision = await Chooser(ai, assistantOn)
            .ChooseAsync(new AgentRunRequest(
                "Audit this garage quote",
                QuoteItems: hasQuoteLines ? [new QuoteLineItem("Front brake discs", 220m, true)] : null));

        Assert.Equal(assistantOn && !hasQuoteLines ? 1 : 0, ai.Calls);
        Assert.Equal(assistantOn && !hasQuoteLines ? History : Quote, decision.SelectedAgent.Id);
    }

    [Theory]
    [InlineData(History, Rights)]
    [InlineData(Quote, Rights)]
    [InlineData(Rights, Rights)]
    [InlineData(Letter, Letter)]
    public async Task PurchaseDetailsAllowOnlyRightsOrALetter(string chosen, string expected)
    {
        var decision = await Chooser(new Ai(Choice(chosen))).ChooseAsync(new AgentRunRequest("Hello", CraInput: Details));

        Assert.Equal(expected, decision.SelectedAgent.Id);
    }

    [Fact]
    public async Task ThePlateIsHiddenAndALongMessageIsCut()
    {
        var ai = new Ai(Choice(History));

        await Chooser(ai).ChooseAsync(new AgentRunRequest(
            "Is ld21-vwg any good? " + new string('x', 50_000), RegistrationNumber: "LD21 VWG"));

        Assert.DoesNotContain("vwg", ai.Prompt, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("[registration]", ai.Prompt, StringComparison.Ordinal);
        Assert.InRange(ai.Prompt.Length, 4_000, 4_100);
        Assert.Equal("claude-haiku-5-5", ai.Options!.ModelId);
        Assert.Null(ai.Options.Temperature);
    }

    [Fact]
    public async Task CancellingStopsTheRun()
    {
        using var cancelled = new CancellationTokenSource();
        await cancelled.CancelAsync();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(
            () => Chooser(new Ai("slow")).ChooseAsync(new AgentRunRequest("Hello"), cancelled.Token));
    }

    [Theory]
    [InlineData(null)]
    [InlineData(0.2f)]
    public async Task SendsNoTemperatureUnlessAsked(float? temperature)
    {
        string? body = null;
        using var http = new HttpClient(new Handler(async request =>
        {
            body = await request.Content!.ReadAsStringAsync();
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("data: {\"type\":\"message_stop\"}\n\n", Encoding.UTF8, "text/event-stream")
            };
        }));
        using var client = new AnthropicChatClient(http, new LlmOptions { ApiKey = "test" });

        await client.GetResponseAsync("Hello", new ChatOptions
        {
            Temperature = temperature,
            AdditionalProperties = new() { [AnthropicChatClient.EffortProperty] = "low" }
        });

        using var json = JsonDocument.Parse(body!);
        Assert.Equal(temperature is not null, json.RootElement.TryGetProperty("temperature", out _));
        Assert.Equal("low", json.RootElement.GetProperty("output_config").GetProperty("effort").GetString());
    }

    [Theory]
    [InlineData("Reply to the DVLA letter", Letter)]
    [InlineData("Rejection letter for reg LD21 VWG", Letter)]
    [InlineData("Send the dealer a letter about my car, reg LD21 VWG, which broke down after a week", Letter)]
    [InlineData("Create a letter to explain the fault to the dealer, reg LD21 VWG", Letter)]
    [InlineData("Send the DVLA a letter", Letter)]
    [InlineData("Write two letters to the dealer", Letter)]
    [InlineData("Write a complaint to the dealer", Letter)]
    [InlineData("Write a letter about my number plate", Letter)]
    [InlineData("What do the letters on my number plate mean?", History)]
    [InlineData("How many letters does a number plate have", History)]
    [InlineData("Is this letter from DVLA genuine?", History)]
    [InlineData("Can a private plate have 3 letters?", History)]
    public void Router_HandlesLetterWords(string message, string expected) =>
        Assert.Equal(expected, new KerbsideAgentRouter(new MultiAgentOptions()).Route(new AgentRunRequest(message)).SelectedAgent.Id);

    [Fact]
    public void Router_IsQuickForAVeryLongMessage()
    {
        var router = new KerbsideAgentRouter(new MultiAgentOptions());
        router.Route(new AgentRunRequest("warm up"));
        var message = string.Concat(Enumerable.Repeat("write letter ", 8_000));

        var timer = System.Diagnostics.Stopwatch.StartNew();
        router.Route(new AgentRunRequest(message));

        Assert.True(timer.Elapsed < TimeSpan.FromSeconds(2), $"Took {timer.Elapsed}.");
    }

    private sealed class Handler(Func<HttpRequestMessage, Task<HttpResponseMessage>> answer) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct) => answer(request);
    }

    private sealed class Ai(string reply) : IChatClient
    {
        public int Calls { get; private set; }
        public string Prompt { get; private set; } = "";
        public ChatOptions? Options { get; private set; }

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            Calls++;
            Prompt = messages.Last().Text;
            Options = options;
            if (reply == "slow")
            {
                await Task.Delay(TimeSpan.FromSeconds(30), cancellationToken);
            }

            if (reply == "error")
            {
                throw new HttpRequestException("down");
            }

            yield return new ChatResponseUpdate(ChatRole.Assistant, reply);
        }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}
