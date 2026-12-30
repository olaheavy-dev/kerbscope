using System.Net;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Models;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;

namespace Kerbscope.UnitTests;

public sealed class SpecialistChooserTests
{
    private const string History = KerbscopeAgentCatalog.MotHistoryAnalystId;
    private const string Quote = KerbscopeAgentCatalog.MechanicQuoteAuditorId;
    private const string Rights = KerbscopeAgentCatalog.ConsumerRightsSpecialistId;
    private const string Letter = KerbscopeAgentCatalog.AdvocateLetterDrafterId;

    private static readonly CraCheckInput Details = new(
        new DateOnly(2026, 11, 1), new DateOnly(2026, 11, 10), SellerType.Dealer, PaymentMethod.Cash);

    private static string Choice(string id) => JsonSerializer.Serialize(new { specialist = id });

    private static SpecialistChooser Chooser(IChatClient? ai, bool enabled = true, TimeSpan? limit = null) =>
        new(new MultiAgentOptions(), new AgentHarnessOptions { Enabled = enabled }, ai, limit: limit);

    [Theory]
    [InlineData(History)]
    [InlineData(Quote)]
    [InlineData(Rights)]
    [InlineData(Letter)]
    public async Task TheAiChoosesTheSpecialist(string id)
    {
        var choice = await Chooser(new Ai(Choice(id))).ChooseAsync(new AgentRunRequest("Hello"));

        Assert.Equal(RoutingChoiceKind.Specialist, choice.Kind);
        var decision = choice.Decision;
        Assert.Equal(id, decision!.SelectedAgent.Id);
        Assert.Equal(id, decision.Handoff.ToAgentId);
        Assert.Equal(SpecialistChooser.AiReasonCode, decision.Handoff.ReasonCode);
    }

    /// <summary>Each question is one call with one message. The framework keeps no history and offers no tool (#487).</summary>
    [Fact]
    public async Task TheAgentAddsNothingToAQuestion()
    {
        var ai = new Ai(Choice(History));
        var chooser = Chooser(ai);

        foreach (var (question, calls) in new[] { ("Hello", 1), ("Hello again", 2) })
        {
            await chooser.ChooseAsync(new AgentRunRequest(question));

            Assert.Equal(calls, ai.Calls);
            var message = Assert.Single(ai.Messages);
            Assert.Equal((ChatRole.User, $"<question>{question}</question>"), (message.Role, message.Text));
            Assert.StartsWith("You sort questions", ai.Options!.Instructions, StringComparison.Ordinal);
            Assert.Null(ai.Options.Tools);
            Assert.Null(ai.Options.ConversationId);
        }
    }

    /// <summary>By default the framework runs the tool that an AI asks for and calls the AI again. Ours may not (#487).</summary>
    [Fact]
    public async Task AnAiThatAsksForAToolGetsNoSecondCall()
    {
        var ai = new Ai("tool");

        var choice = await Chooser(ai).ChooseAsync(new AgentRunRequest("Hello"));

        Assert.Equal(1, ai.Calls);
        Assert.Equal(RoutingChoiceKind.AskPerson, choice.Kind);
    }

    [Theory]
    [InlineData("off-topic", RoutingChoiceKind.OffTopic)]
    [InlineData("greeting", RoutingChoiceKind.Greeting)]
    public async Task TheAiCanSayThatNoSpecialistIsNeeded(string id, RoutingChoiceKind kind)
    {
        var choice = await Chooser(new Ai(Choice(id))).ChooseAsync(new AgentRunRequest("best pizza in Leeds"));

        Assert.Equal(kind, choice.Kind);
        Assert.Null(choice.Decision);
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
    public async Task NothingIsGuessedWhenTheAiCannotChoose(string reply)
    {
        var choice = await Chooser(new Ai(reply), limit: TimeSpan.FromMilliseconds(100))
            .ChooseAsync(new AgentRunRequest("Audit this garage quote"));

        Assert.Equal(RoutingChoiceKind.AskPerson, choice.Kind);
        Assert.Null(choice.Decision);
    }

    [Theory]
    [InlineData(HelpTopic.History, History)]
    [InlineData(HelpTopic.Quote, Quote)]
    [InlineData(HelpTopic.Rights, Rights)]
    [InlineData(HelpTopic.Letter, Letter)]
    public async Task AChosenTopicGoesStraightToItsSpecialist(HelpTopic topic, string id)
    {
        var ai = new Ai(Choice(id == History ? Quote : History));

        var decision = (await Chooser(ai).ChooseAsync(new AgentRunRequest("Hello", Topic: topic))).Decision;

        Assert.Equal(0, ai.Calls);
        Assert.Equal(id, decision!.SelectedAgent.Id);
        Assert.Equal("topic-chosen", decision.Handoff.ReasonCode);
    }

    [Fact]
    public async Task WithNoAiTheTopicButtonsStillWork()
    {
        Assert.Equal(RoutingChoiceKind.AskPerson, (await Chooser(null).ChooseAsync(new AgentRunRequest("Is this quote fair?"))).Kind);
        Assert.NotNull((await Chooser(null).ChooseAsync(new AgentRunRequest("Is this quote fair?", Topic: HelpTopic.Quote))).Decision);
    }

    [Fact]
    public async Task TheLetterButtonGoesStraightToTheLetterSpecialist()
    {
        var ai = new Ai(Choice(History));

        var decision = (await Chooser(ai).ChooseAsync(new AgentRunRequest("Is this quote fair?", DealerLetter: true))).Decision;

        Assert.Equal(0, ai.Calls);
        Assert.Equal(Letter, decision!.SelectedAgent.Id);
        Assert.Equal("letter-button-pressed", decision.Handoff.ReasonCode);
    }

    [Fact]
    public async Task QuoteLinesGoStraightToTheQuoteSpecialist()
    {
        var ai = new Ai(Choice(History));

        var decision = (await Chooser(ai).ChooseAsync(
            new AgentRunRequest("Hello", QuoteItems: [new QuoteLineItem("Front brake discs", 220m, true)]))).Decision;

        Assert.Equal(0, ai.Calls);
        Assert.Equal(Quote, decision!.SelectedAgent.Id);
    }

    [Theory]
    [InlineData(History)]
    [InlineData(Quote)]
    [InlineData(Rights)]
    [InlineData(Letter)]
    public async Task PurchaseDetailsDoNotChangeTheChoice(string chosen)
    {
        var decision = (await Chooser(new Ai(Choice(chosen))).ChooseAsync(new AgentRunRequest("Hello", CraInput: Details))).Decision;

        Assert.Equal(chosen, decision!.SelectedAgent.Id);
    }

    [Fact]
    public async Task ARequestThatWillBeRefusedCostsNothing()
    {
        var ai = new Ai(Choice(Letter));
        var tooLong = Enumerable.Repeat(new EarlierQuestion("Hello"), 4).ToList();

        // Each still reaches the harness, which says why. Asking for a topic first would waste the person's time.
        Assert.NotNull((await Chooser(ai).ChooseAsync(new AgentRunRequest("Send this email to the dealer now"))).Decision);
        Assert.NotNull((await Chooser(ai).ChooseAsync(new AgentRunRequest("Hello", History: tooLong))).Decision);
        Assert.NotNull((await Chooser(ai, enabled: false).ChooseAsync(new AgentRunRequest("Hello"))).Decision);

        Assert.Equal(0, ai.Calls);
    }

    [Theory]
    [InlineData("{\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"refusal\"}}")]
    [InlineData("{\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"max_tokens\"}}")]
    public async Task ARefusedOrCutOffReplyIsNotUsed(string lastEvent)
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

        var choice = await Chooser(client).ChooseAsync(new AgentRunRequest("Audit this garage quote"));

        Assert.Equal(RoutingChoiceKind.AskPerson, choice.Kind);
    }

    [Theory]
    [InlineData("error")]
    [InlineData("{\"specialist\":\"someone-else\"}")]
    public async Task TheLogNeverHoldsTheQuestionOrTheReply(string reply)
    {
        var log = new LogLines();
        var chooser = new SpecialistChooser(
            new MultiAgentOptions(), new AgentHarnessOptions(), new Ai(reply), logger: log);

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
            "Is ld21-vwi any good? " + new string('x', 50_000), RegistrationNumber: "LD21 VWI"));

        Assert.DoesNotContain("vwi", ai.Prompt, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("[registration]", ai.Prompt, StringComparison.Ordinal);
        Assert.InRange(ai.Prompt.Length, 4_000, 4_100);
        Assert.Equal("claude-haiku-5-5", ai.Options!.ModelId);
        Assert.Null(ai.Options.Temperature);
        Assert.Equal(1_000, ai.Options.MaxOutputTokens);
        Assert.Equal("low", ai.Options.AdditionalProperties![AnthropicChatClient.EffortProperty]);
        var schema = Assert.IsType<ChatResponseFormatJson>(ai.Options.ResponseFormat).Schema!.Value;
        Assert.Equal(
            [History, Quote, Rights, Letter, "off-topic", "greeting"],
            schema.GetProperty("properties").GetProperty("specialist").GetProperty("enum").EnumerateArray().Select(id => id.GetString()));
    }

    [Theory]
    [InlineData("Is LD21 VWI better than YP17 KRI?", "Is [registration] better than [registration]?")]
    [InlineData("is ld21vwi ok", "is [registration] ok")]
    [InlineData("Is LD 21 VWI ok?", "Is [registration] ok?")]
    [InlineData("Is A123 BCD ok?", "Is [registration] ok?")]
    [InlineData("Is ABC-123D ok?", "Is [registration] ok?")]
    [InlineData("Is ABZ 1234 ok?", "Is [registration] ok?")]
    [InlineData("is a123 bcd ok", "is [registration] ok")]
    [InlineData("is a123bcd ok", "is [registration] ok")]
    [InlineData("Is A1 bcd ok", "Is [registration] ok")]
    [InlineData("is abc 123d ok", "is [registration] ok")]
    [InlineData("is abc123d ok", "is [registration] ok")]
    [InlineData("is abz 1234 ok", "is [registration] ok")]
    [InlineData("is ab 12 cde ok", "is [registration] ok")]
    [InlineData("is my 12 bcd ok", "is [registration] ok")]
    [InlineData("yp17 kri or a123 bcd?", "[registration] or [registration]?")]
    [InlineData("is a 123 bci ok", "is [registration] ok")]
    [InlineData("Is A-123-BCI ok", "Is [registration] ok")]
    [InlineData("is LD21.VWI ok", "is [registration] ok")]
    [InlineData("is ld21/vwi ok", "is [registration] ok")]
    [InlineData("is LD21_VWI ok", "is [registration] ok")]
    [InlineData("is LD21\u2013VWI ok", "is [registration] ok")]
    [InlineData("is a123.bci ok", "is [registration] ok")]
    [InlineData("is _ld21vwi_ ok", "is _[registration]_ ok")]
    [InlineData("is a123car ok", "is [registration] ok")]
    [InlineData("an x5 abz 1234 ok", "an [registration] ok")]
    [InlineData("use e10 abc 123d ok", "use [registration] ok")]
    [InlineData("USE E10 ABC 123D OK", "USE [registration] OK")]
    [InlineData("is bcd 123 a ok", "is [registration] ok")]
    [InlineData("IS BCD-123-A OK", "IS [registration] OK")]
    [InlineData("was 200 a month, rac 90 a year, gap 300 a year", "was 200 a month, rac 90 a year, gap 300 a year")]
    [InlineData("brake pad 90 a side, diy 2 brake pads", "brake pad 90 a side, diy 2 brake pads")]
    [InlineData("a 6 spd box, a 3 cyl engine, a 5 str estate", "a 6 spd box, a 3 cyl engine, a 5 str estate")]
    [InlineData("s75 cca claim, s.75 CCA 1974 claim", "s75 cca claim, s.75 CCA 1974 claim")]
    [InlineData("Mercedes C200 CGI, is 10 yrs old", "Mercedes C200 CGI, is 10 yrs old")]
    [InlineData("garage wants a dpf 1k is that fair", "garage wants a dpf 1k is that fair")]
    [InlineData("abs 2k repair fair, turbo and EGR 2K", "abs 2k repair fair, turbo and EGR 2K")]
    [InlineData("pcp 9k balloon or PCP 48M deal", "pcp 9k balloon or PCP 48M deal")]
    [InlineData("vat 20p and a cra 30d reject", "vat 20p and a cra 30d reject")]
    [InlineData("hpi 2 markers found, HPI 2", "hpi 2 markers found, HPI 2")]
    [InlineData("is a hyundai ix35 or an id3 or ID.4 good", "is a hyundai ix35 or an id3 or ID.4 good")]
    [InlineData("mg zs 2019 or corsa sri 2015 or 1.4 fsi 90", "mg zs 2019 or corsa sri 2015 or 1.4 fsi 90")]
    [InlineData("my ev 40 kwh battery, uk 30 day rule", "my ev 40 kwh battery, uk 30 day rule")]
    [InlineData("is 95 ron ok, is 12 mth warranty ok", "is 95 ron ok, is 12 mth warranty ok")]
    [InlineData("Audi A3 TDI or Mercedes C220 CDI", "Audi A3 TDI or Mercedes C220 CDI")]
    [InlineData("does an e10 car like the m25 and the a1", "does an e10 car like the m25 and the a1")]
    [InlineData("Is 45 mpg good at 70 mph?", "Is 45 mpg good at 70 mph?")]
    [InlineData("is a bmw 320d with 100k miles ok", "is a bmw 320d with 100k miles ok")]
    [InlineData("it failed in 2019, his 2 owners paid the 50p", "it failed in 2019, his 2 owners paid the 50p")]
    [InlineData("a golf gti 2018 and a mk7 for 9k", "a golf gti 2018 and a mk7 for 9k")]
    [InlineData("What does P2002 mean?", "What does P2002 mean?")]
    [InlineData("is 45 mpg realistic for a 1.6 petrol automatic", "is 45 mpg realistic for a 1.6 petrol automatic")]
    [InlineData("Is a BMW 320D ok on E10 fuel?", "Is a BMW 320D ok on E10 fuel?")]
    [InlineData("MOT 2026: does a Euro 6 car pass?", "MOT 2026: does a Euro 6 car pass?")]
    public async Task EveryPlateInTheQuestionIsHidden(string question, string sent)
    {
        var ai = new Ai(Choice(History));

        await Chooser(ai).ChooseAsync(new AgentRunRequest(question, RegistrationNumber: "YP17 KRI"));

        Assert.Contains(sent, ai.Prompt, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("S1", "is s 1 ok with brake pads 1.5mm", "is [registration] ok with brake pads 1.5mm")]
    [InlineData("1 BE", "is 1be ok with a tyre 1 below", "is [registration] ok with a tyre 1 below")]
    public async Task AVeryShortPlateIsHiddenOnlyOnItsOwn(string plate, string question, string sent)
    {
        var ai = new Ai(Choice(History));

        await Chooser(ai).ChooseAsync(new AgentRunRequest(question, RegistrationNumber: plate));

        Assert.Contains(sent, ai.Prompt, StringComparison.Ordinal);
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
        public IReadOnlyList<ChatMessage> Messages { get; private set; } = [];
        public ChatOptions? Options { get; private set; }

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            Calls++;
            Messages = [.. messages];
            Prompt = Messages[^1].Text;
            Options = options;
            if (reply == "slow")
            {
                await Task.Delay(TimeSpan.FromSeconds(30), cancellationToken);
            }

            if (reply == "error")
            {
                throw new HttpRequestException("down");
            }

            yield return reply == "tool"
                ? new ChatResponseUpdate(ChatRole.Assistant, [new FunctionCallContent("1", "dvla_ves_lookup")])
                : new ChatResponseUpdate(ChatRole.Assistant, reply);
        }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}
