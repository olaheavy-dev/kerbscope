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
using Microsoft.Extensions.Logging;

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

    [Fact]
    public async Task TheLetterButtonGoesStraightToTheLetterSpecialist()
    {
        var ai = new Ai(Choice(History));

        var decision = await Chooser(ai).ChooseAsync(new AgentRunRequest("Is this quote fair?", DealerLetter: true));

        Assert.Equal(0, ai.Calls);
        Assert.Equal(Letter, decision.SelectedAgent.Id);
        Assert.Equal("letter-button-pressed", decision.Handoff.ReasonCode);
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
    [InlineData(History)]
    [InlineData(Quote)]
    [InlineData(Rights)]
    [InlineData(Letter)]
    public async Task PurchaseDetailsDoNotChangeTheChoice(string chosen)
    {
        var decision = await Chooser(new Ai(Choice(chosen))).ChooseAsync(new AgentRunRequest("Hello", CraInput: Details));

        Assert.Equal(chosen, decision.SelectedAgent.Id);
    }

    [Theory]
    [InlineData("Hello", Rights)]
    [InlineData("What can I do now?", Rights)]
    [InlineData("I got an email from the seller saying the MOT is clean, is that right?", History)]
    [InlineData("How many advisories are there?", History)]
    [InlineData("What does P0420 mean?", History)]
    [InlineData("Is this repair bill right?", Quote)]
    [InlineData("How many owners has it had?", History)]
    [InlineData("Has it been written off?", History)]
    [InlineData("What does the engine warning light mean?", History)]
    [InlineData("The MOT was wrong, can I sue?", Rights)]
    [InlineData("It was written off and nobody told me, where do I stand?", Rights)]
    [InlineData("It turned out to be stolen, what can I do?", Rights)]
    [InlineData("The previous owners hid the fault, what can I do?", Rights)]
    [InlineData("Is it stolen? What can I do to find out?", History)]
    public void Router_PurchaseDetailsDecideOnlyWhenNothingElseIsNamed(string message, string expected) =>
        Assert.Equal(expected, Route(message, Details));

    [Fact]
    public async Task ARequestThatWillBeRefusedCostsNothing()
    {
        var ai = new Ai(Choice(Letter));
        var tooLong = Enumerable.Repeat(new AgentConversationTurn("user", "Hello"), 500).ToList();

        await Chooser(ai).ChooseAsync(new AgentRunRequest("Send this email to the dealer now"));
        await Chooser(ai).ChooseAsync(new AgentRunRequest("Hello", History: tooLong));

        Assert.Equal(0, ai.Calls);
    }

    [Theory]
    [InlineData("{\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"refusal\"}}")]
    [InlineData("{\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"max_tokens\"}}")]
    public async Task ARefusedOrCutOffReplyUsesTheWordLists(string lastEvent)
    {
        var answer = JsonSerializer.Serialize(new
        {
            type = "content_block_delta",
            index = 0,
            delta = new { type = "text_delta", text = Choice(History) }
        });
        using var http = new HttpClient(new Handler(_ => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(
                $"data: {answer}\n\ndata: {lastEvent}\n\ndata: {{\"type\":\"message_stop\"}}\n\n", Encoding.UTF8, "text/event-stream")
        })));
        using var client = new AnthropicChatClient(http, new LlmOptions { ApiKey = "test" });

        var decision = await Chooser(client).ChooseAsync(new AgentRunRequest("Audit this garage quote"));

        Assert.Equal("quote-audit-intent-detected", decision.Handoff.ReasonCode);
    }

    [Theory]
    [InlineData("error")]
    [InlineData("{\"specialist\":\"someone-else\"}")]
    public async Task TheLogNeverHoldsTheQuestionOrTheReply(string reply)
    {
        var log = new LogLines();
        var chooser = new SpecialistChooser(
            new KerbsideAgentRouter(new MultiAgentOptions()), new AgentHarnessOptions(), new Ai(reply), logger: log);

        await chooser.ChooseAsync(new AgentRunRequest("My secret question"));

        var line = Assert.Single(log.Lines);
        Assert.DoesNotContain("secret", line, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("someone-else", line, StringComparison.Ordinal);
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
        Assert.Equal(1_000, ai.Options.MaxOutputTokens);
        Assert.Equal("low", ai.Options.AdditionalProperties![AnthropicChatClient.EffortProperty]);
        var schema = Assert.IsType<ChatResponseFormatJson>(ai.Options.ResponseFormat).Schema!.Value;
        Assert.Equal(
            [History, Quote, Rights, Letter],
            schema.GetProperty("properties").GetProperty("specialist").GetProperty("enum").EnumerateArray().Select(id => id.GetString()));
    }

    [Fact]
    public void ThePersonNeverWaitsLongForTheChoice() =>
        Assert.Equal(TimeSpan.FromSeconds(4), SpecialistChooser.DefaultLimit);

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
    // Real requests that an earlier version of this change lost.
    [InlineData("Letter to dealer, reg plate LD21 VWG, gearbox failed", Letter)]
    [InlineData("Give me a rejection letter, plate AB12 CDE", Letter)]
    [InlineData("Formal letter of rejection, plate AB12 CDE", Letter)]
    [InlineData("Generate a letter to the dealer, plate AB12 CDE", Letter)]
    [InlineData("A strong letter to the dealer. The car has a real gearbox problem", Letter)]
    [InlineData("Please do a letter to the dealer, the logbook was fake", Letter)]
    [InlineData("Could I have a letter to the dealer about my plates?", Letter)]
    [InlineData("I got a fake letter, escalate to the ombudsman", Letter)]
    [InlineData("Make a letter for my plate AB12 CDE rejecting the car", Letter)]
    [InlineData("What letter can I use for a fake service history?", Letter)]
    [InlineData("Which letter do I use for a car with fake plates?", Letter)]
    [InlineData("Are you able to do a letter? The logbook is fake", Letter)]
    [InlineData("What about a letter saying the MOT was fake?", Letter)]
    [InlineData("Is there a letter for a cloned plate?", Letter)]
    // Nobody asked for a letter here.
    [InlineData("Check the tyres and then write them down", History)]
    [InlineData("Do owners complain about this gearbox?", History)]
    [InlineData("Common complaints on the 2015 Golf?", History)]
    [InlineData("Is this email from the DVLA a scam?", History)]
    [InlineData("I got a text message from DVLA saying my tax failed", History)]
    [InlineData("Email me the MOT history the dealer showed", History)]
    [InlineData("I got an email from the garage with an invoice for £300, is VAT right?", Quote)]
    [InlineData("Check this garage quote before I send it to them", Quote)]
    [InlineData("The garage put the estimate in writing, is it fair?", Quote)]
    [InlineData("Do I have to reject the car in writing?", Rights)]
    [InlineData("I sent a message to the dealer asking for a refund and he said no. What are my rights?", Rights)]
    [InlineData("Section 75: do I write to the lender?", Rights)]
    // These need the car's facts, not purchase dates or quote lines.
    [InlineData("The car refuses to start", History)]
    [InlineData("I need to take it back for a retest, when is it due?", History)]
    [InlineData("Do I have to return it for a recall?", History)]
    [InlineData("Has the seller lied about the owners?", History)]
    [InlineData("This bill of sale, is it right?", History)]
    [InlineData("Which parts fail most and what do they cost?", History)]
    [InlineData("What should I check before buying from a dealer?", History)]
    [InlineData("Is the car on finance?", History)]
    [InlineData("Has the dealer had this car serviced on time?", History)]
    [InlineData("Do I pay the congestion charge?", History)]
    [InlineData("The battery won't hold a charge", History)]
    [InlineData("Are the brakes in fair condition?", History)]
    [InlineData("What does the diagnostic light mean?", History)]
    [InlineData("Do a letter in my name, plate AB12 CDE", Letter)]
    [InlineData("The dealer won't pay for the recall, my rights?", Rights)]
    [InlineData("They charged me twice for the congestion zone", History)]
    [InlineData("Do you know what the letters on my plate mean?", History)]
    [InlineData("Can the letters on my plate tell me the age?", History)]
    [InlineData("Do the letters on the plate mean a year?", History)]
    [InlineData("Can you do letters on headed paper about my plates?", Letter)]
    public void Router_HandlesLetterWords(string message, string expected) =>
        Assert.Equal(expected, Route(message));

    private static string Route(string message, CraCheckInput? details = null) =>
        new KerbsideAgentRouter(new MultiAgentOptions()).Route(new AgentRunRequest(message, CraInput: details)).SelectedAgent.Id;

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

    private sealed class LogLines : ILogger<SpecialistChooser>
    {
        public List<string> Lines { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            Lines.Add($"{formatter(state, exception)} {exception}");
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
