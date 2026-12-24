using Kerbside.Agents.Harness;
using Kerbside.Agents.Orchestrators;
using Kerbside.Agents.SpecialistAgents;
using Kerbside.Core.Models;
using Kerbside.Infrastructure.GovUk;
using Kerbside.Infrastructure.Providers;
using Kerbside.Infrastructure.Rag;
using Kerbside.MCP;
using Microsoft.Extensions.AI;

namespace Kerbside.UnitTests;

public sealed class AgentOrchestratorTests
{
    private sealed class RecordingObserver : IAgentRunObserver
    {
        public List<AgentRunEvent> Events { get; } = [];

        public ValueTask OnEventAsync(AgentRunEvent runEvent, CancellationToken cancellationToken = default)
        {
            Events.Add(runEvent);
            return ValueTask.CompletedTask;
        }
    }

    private sealed class FixedTimeProvider(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => utcNow;
    }

    private static (KerbsideMultiAgentOrchestrator Orchestrator, RecordingObserver Observer) CreateOrchestrator(
        McpOptions? mcpOptions = null,
        AgentHarnessOptions? harnessOptions = null,
        MultiAgentOptions? multiAgentOptions = null,
        TimeProvider? timeProvider = null,
        IChatClient? chatClient = null)
    {
        var mockProvider = new MockVehicleDataProvider();
        var dvlaOpts = new DvlaVesOptions();
        var dvsaOpts = new DvsaMotOptions();
        var knowledgeStore = new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));

        var dataTools = new UkVehicleDataMcpTools(mockProvider, mockProvider, dvlaOpts, dvsaOpts, knowledgeStore);
        var verifierTools = new CarVerifierMcpTools(
            mockProvider,
            mockProvider,
            dvlaOpts,
            dvsaOpts,
            timeProvider ?? new FixedTimeProvider(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero)));

        var observer = new RecordingObserver();
        var effectiveMcp = mcpOptions ?? new McpOptions();
        var effectiveHarness = harnessOptions ?? new AgentHarnessOptions();
        var effectiveMulti = multiAgentOptions ?? new MultiAgentOptions();

        var harness = new KerbsideAgentHarness(
            effectiveHarness,
            effectiveMcp,
            dataTools,
            verifierTools,
            [observer],
            chatClient);

        var router = new KerbsideAgentRouter(effectiveMulti);
        var orchestrator = new KerbsideMultiAgentOrchestrator(effectiveMulti, router, harness);
        return (orchestrator, observer);
    }

    [Fact]
    public void Router_DeterministicallySelectsAllFourSpecialists()
    {
        var router = new KerbsideAgentRouter(new MultiAgentOptions());

        Assert.Equal(
            KerbsideAgentCatalog.MotHistoryAnalystId,
            router.Route(new AgentRunRequest("Check MOT and mileage for MK15 CLK", RegistrationNumber: "MK15 CLK")).SelectedAgent.Id);

        Assert.Equal(
            KerbsideAgentCatalog.MechanicQuoteAuditorId,
            router.Route(new AgentRunRequest("Audit this mechanic quote with 20% VAT")).SelectedAgent.Id);

        Assert.Equal(
            KerbsideAgentCatalog.ConsumerRightsSpecialistId,
            router.Route(new AgentRunRequest("Can I use the Consumer Rights Act 2015 30 days rejection?")).SelectedAgent.Id);

        Assert.Equal(
            KerbsideAgentCatalog.AdvocateLetterDrafterId,
            router.Route(new AgentRunRequest("Draft a formal rejection letter to the dealer")).SelectedAgent.Id);
    }

    [Fact]
    public void Router_MatchesWholeWordsSoPrivateDoesNotMatchVat()
    {
        var router = new KerbsideAgentRouter(new MultiAgentOptions());

        Assert.Equal(
            KerbsideAgentCatalog.ConsumerRightsSpecialistId,
            router.Route(new AgentRunRequest("The private seller lied about the car")).SelectedAgent.Id);

        Assert.NotEqual(
            KerbsideAgentCatalog.MechanicQuoteAuditorId,
            router.Route(new AgentRunRequest("private")).SelectedAgent.Id);

        Assert.Equal(
            KerbsideAgentCatalog.MechanicQuoteAuditorId,
            router.Route(new AgentRunRequest("VAT")).SelectedAgent.Id);

        Assert.Equal(
            KerbsideAgentCatalog.MechanicQuoteAuditorId,
            router.Route(new AgentRunRequest("Should this include vat?")).SelectedAgent.Id);

        Assert.Equal(
            KerbsideAgentCatalog.MechanicQuoteAuditorId,
            router.Route(new AgentRunRequest("private invoice check for vat")).SelectedAgent.Id);
    }

    [Theory]
    [InlineData("Are these quotes fair?", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("I was quoted 400 pounds for brakes", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("I got two estimates for brakes", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("They estimated 400 pounds", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("Are garages allowed to charge this?", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("Have I paid twice on these invoices?", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("My mechanics want 400 pounds", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("Is this upselling?", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("Do dealers give refunds?", KerbsideAgentCatalog.ConsumerRightsSpecialistId)]
    [InlineData("Can I get the car refunded?", KerbsideAgentCatalog.ConsumerRightsSpecialistId)]
    [InlineData("Do used car warranties cover this?", KerbsideAgentCatalog.ConsumerRightsSpecialistId)]
    [InlineData("Are private sellers allowed to do this?", KerbsideAgentCatalog.ConsumerRightsSpecialistId)]
    [InlineData("Write two letters to the dealer", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("I need help drafting a complaint", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("How do I contact the dealership?", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("I drafted a complaint", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("What if the dispute escalates?", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("How does escalation work?", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("I rejected the car last week", KerbsideAgentCatalog.ConsumerRightsSpecialistId)]
    [InlineData("Is rejecting the car allowed?", KerbsideAgentCatalog.ConsumerRightsSpecialistId)]
    [InlineData("Did they overcharge me?", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("Are they overcharging me?", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("They upsold me new pads", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("What is the estimated mileage for this car?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("The dealer quoted 60,000 miles, is that right?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("Was the car elevated on a ramp in private?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    public void Router_MatchesPluralAndPastFormsAsWholeWords(string message, string expectedAgentId)
    {
        var router = new KerbsideAgentRouter(new MultiAgentOptions());

        Assert.Equal(expectedAgentId, router.Route(new AgentRunRequest(message)).SelectedAgent.Id);
    }

    [Theory]
    [InlineData("Write two letters to the dealer", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("Draft a letter", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("I need a complaint letter", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("Can you do me a letter for the dealer about my number plate?", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("Draft a reply to the DVSA letter", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("I need a complaint letter, the DVSA letter backs me up", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("Send a letter to the garage", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("What do the letters on my number plate mean?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("What do the letters mean on my number plate?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("What do the number plate letters stand for?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("What do the first two letters of a registration mean?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("Explain the letters and numbers on my reg", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("What do the letters in my private plate mean?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("What do the letters on a number-plate tell me?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("What are DVSA letters?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("What does this DVSA letter mean?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("I got a letter from the DVSA, what is it?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("Why would the DVLA send letters?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("The DVSA sent me a letter about a recall", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("What do the letters on UK number plates mean?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("What do the letters on my car's number plate mean", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("What do the first letters on my car reg mean?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("What do the letters LD on my number plate mean?", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("what does the letter Q on a plate mean", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("how many letters does a number plate have", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("my plate starts with the letters LD", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("Does the DVLA send reminder letters", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("I had a letter through from the DVSA", KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("Write a complaint to the dealer about the DVSA letter", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("Can you write a letter on the registration mix up to the dealer?", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("write a DVLA letter", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("Reply to the DVLA letter", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("Generate a rejection letter for registration LD21 VWG", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("rejection letter for reg LD21 VWG", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("Give me a letter to send to the dealer, reg LD21 VWG", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("Letter to the car dealer about reg LD21 VWG", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("I need a formal letter, my reg is LD21 VWG", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("Prepare a letter about my car, reg LD21 VWG", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("letter before action, reg LD21 VWG", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("Send the dealer a letter about my number plate", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("Send the DVLA a letter", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("refund letter reg LD21 VWG", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("Can you do a letter about my car, reg LD21 VWG?", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("I got a bad car, letter please, reg LD21 VWG", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    [InlineData("I need a letter about my number plate", KerbsideAgentCatalog.AdvocateLetterDrafterId)]
    public void Router_DraftsForALetterRequestButNotAQuestionAboutPlateOrDvsaLetters(string message, string expectedAgentId)
    {
        var router = new KerbsideAgentRouter(new MultiAgentOptions());

        Assert.Equal(expectedAgentId, router.Route(new AgentRunRequest(message)).SelectedAgent.Id);
    }

    [Theory]
    [InlineData("Would an MOT tester reject this tyre?", "LD21 VWG", false, KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("Faulty car, code P0420, what does it mean?", "LD21 VWG", false, KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("My faulty vehicle shows p0300", null, false, KerbsideAgentCatalog.MotHistoryAnalystId)]
    [InlineData("Should I reject this quote?", null, true, KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("Should I reject this quote?", null, false, KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("Is this garage quote to fix my faulty car fair?", null, true, KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("Can I reject this and claim?", null, true, KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("How long do I have to reject a faulty car?", null, false, KerbsideAgentCatalog.ConsumerRightsSpecialistId)]
    [InlineData("Can I return a faulty car to the dealer?", null, false, KerbsideAgentCatalog.ConsumerRightsSpecialistId)]
    [InlineData("Can I reject the car after a failed MOT?", "LD21 VWG", false, KerbsideAgentCatalog.ConsumerRightsSpecialistId)]
    [InlineData("Faulty car straight after its MOT, can I claim?", null, false, KerbsideAgentCatalog.ConsumerRightsSpecialistId)]
    public void Router_SendsRejectAndFaultyCarWordsToRightsOnlyWhenNothingElseIsAsked(
        string message, string? registration, bool hasQuoteItems, string agentId)
    {
        var router = new KerbsideAgentRouter(new MultiAgentOptions());

        var decision = router.Route(new AgentRunRequest(
            message,
            RegistrationNumber: registration,
            QuoteItems: hasQuoteItems ? [new QuoteLineItem("Front brake discs", 220m, true)] : null));

        Assert.Equal(agentId, decision.Handoff.ToAgentId);
    }

    [Fact]
    public void Options_ValidateFailClosed()
    {
        new AgentHarnessOptions().Validate();
        new MultiAgentOptions().Validate();

        Assert.Throws<InvalidOperationException>(() =>
            new AgentHarnessOptions { MaximumRunDurationSeconds = 2 }.Validate());
        Assert.Throws<InvalidOperationException>(() =>
            new AgentHarnessOptions { MaximumConversationMessages = 0 }.Validate());
        Assert.Throws<InvalidOperationException>(() =>
            new AgentHarnessOptions { MaximumToolIterations = 99 }.Validate());
        Assert.Throws<InvalidOperationException>(() =>
            new MultiAgentOptions { MaximumHandoffs = 5 }.Validate());
    }

    [Fact]
    public async Task Orchestrator_AuditsClockedVehicleWithReceiptsAndObserverEvents()
    {
        var (orchestrator, observer) = CreateOrchestrator();

        var result = await orchestrator.RunAsync(new AgentRunRequest(
            "Check MOT and mileage history",
            RegistrationNumber: "MK15 CLK"));

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.Equal(KerbsideAgentCatalog.MotHistoryAnalystId, result.Handoff.ToAgentId);
        Assert.Contains(result.ToolReceipts, r => r.ToolName == "dvla_ves_lookup" && r.Succeeded);
        Assert.Contains(result.ToolReceipts, r => r.ToolName == "verify_mileage_and_ulez" && r.Succeeded);
        Assert.Contains("DVSA (mock) mileage check: the mileage went down between tests", result.Summary);
        Assert.Contains("Odometer dropped from 82,400 mi", result.Summary);
        Assert.DoesNotContain("ClockingFlagged", result.Summary);
        Assert.False(result.RequiresHumanApproval);
        Assert.NotEmpty(observer.Events);
        Assert.Contains(observer.Events, e => e.Type == AgentRunEventTypes.HandoffPublished);
        Assert.Contains(observer.Events, e => e.Type == AgentRunEventTypes.VerificationCompleted);
    }

    [Fact]
    public async Task Orchestrator_AuditsQuoteWithJevVatMathAndFailsClosedWhenToolExcluded()
    {
        var (orchestrator, _) = CreateOrchestrator();
        var items = new List<QuoteLineItem>
        {
            new("Front brake discs", 220m, true),
            new("Unmatched flush", 145m, false)
        };

        var ok = await orchestrator.RunAsync(new AgentRunRequest("Audit the mechanic quote in this email", QuoteItems: items));
        Assert.Equal(AgentRunStatuses.Completed, ok.Status);
        Assert.Equal(KerbsideAgentCatalog.MechanicQuoteAuditorId, ok.Handoff.ToAgentId);
        Assert.Contains("£438.00", ok.Summary);
        Assert.Contains("£174.00", ok.Summary);

        var restrictedMcp = new McpOptions { AllowedTools = ["search_uk_knowledge"] };
        var (restrictedOrchestrator, _) = CreateOrchestrator(mcpOptions: restrictedMcp);
        var blocked = await restrictedOrchestrator.RunAsync(new AgentRunRequest("Check this mechanic quote", QuoteItems: items));

        Assert.Equal(AgentRunStatuses.EvidenceUnavailable, blocked.Status);
        Assert.Contains("verify_quote_math", blocked.Summary);
    }

    [Fact]
    public async Task Orchestrator_BlocksAutonomousDealerEmailAndFlagsHumanApprovalOnDrafts()
    {
        var (orchestrator, _) = CreateOrchestrator();

        var blocked = await orchestrator.RunAsync(
            new AgentRunRequest("Send this email directly to the dealer now demanding a refund"));
        Assert.Equal(AgentRunStatuses.PolicyBlocked, blocked.Status);
        Assert.True(blocked.RequiresHumanApproval);
        Assert.Empty(blocked.ToolReceipts);

        var draft = await orchestrator.RunAsync(new AgentRunRequest(
            "Draft a Consumer Rights Act 2015 rejection letter for my car",
            CraInput: new CraCheckInput(
                new DateOnly(2026, 12, 1),
                new DateOnly(2026, 12, 15),
                SellerType.Dealer,
                PaymentMethod.PcpFinance)));

        Assert.Equal(AgentRunStatuses.Completed, draft.Status);
        Assert.Equal(KerbsideAgentCatalog.AdvocateLetterDrafterId, draft.Handoff.ToAgentId);
        Assert.True(draft.RequiresHumanApproval);
        Assert.NotNull(draft.ApprovalNote);
        Assert.NotNull(draft.DraftLetter);
        Assert.Contains("DRAFT LETTER FOR HUMAN REVIEW", draft.DraftLetter);
        Assert.Contains("s.20 & s.22", draft.DraftLetter);
        Assert.Contains("s.20 & s.22", draft.Summary);
        Assert.NotEmpty(draft.Citations);

        var (disabledOrchestrator, _) = CreateOrchestrator(
            harnessOptions: new AgentHarnessOptions { Enabled = false });
        var disabled = await disabledOrchestrator.RunAsync(new AgentRunRequest("Check YP17 KRB", RegistrationNumber: "YP17 KRB"));
        Assert.Equal(AgentRunStatuses.PolicyBlocked, disabled.Status);
        Assert.Empty(disabled.ToolReceipts);
    }

    [Fact]
    public async Task Orchestrator_FailsClosedWhenVerifierExcludedOrToolFailsOrBudgetExhausted()
    {
        // 1. DVLA allowed but verify_mileage_and_ulez excluded -> EvidenceUnavailable
        var (noVerifierOrchestrator, _) = CreateOrchestrator(
            mcpOptions: new McpOptions { AllowedTools = ["dvla_ves_lookup"] });
        var missingVerifier = await noVerifierOrchestrator.RunAsync(
            new AgentRunRequest("Check MOT and mileage", RegistrationNumber: "MK15 CLK"));
        Assert.Equal(AgentRunStatuses.EvidenceUnavailable, missingVerifier.Status);
        Assert.Contains("verify_mileage_and_ulez", missingVerifier.Summary);

        // 2. Negative quote item fails verify_quote_math -> EvidenceUnavailable (never Completed)
        var (quoteOnlyOrchestrator, _) = CreateOrchestrator(
            mcpOptions: new McpOptions { AllowedTools = ["verify_quote_math"] });
        var badQuote = await quoteOnlyOrchestrator.RunAsync(new AgentRunRequest(
            "Check this mechanic quote",
            QuoteItems: [new QuoteLineItem("Invalid item", -25m, true)]));
        Assert.Equal(AgentRunStatuses.EvidenceUnavailable, badQuote.Status);
        Assert.Single(badQuote.ToolReceipts);
        Assert.False(badQuote.ToolReceipts[0].Succeeded);

        // 3. MaximumToolIterations = 1 caps total tool invocations even when CRA + Registration are both supplied
        var (budgetOneOrchestrator, _) = CreateOrchestrator(
            harnessOptions: new AgentHarnessOptions { MaximumToolIterations = 1 });
        var cappedDraft = await budgetOneOrchestrator.RunAsync(new AgentRunRequest(
            "Draft a rejection letter",
            RegistrationNumber: "YP17 KRB",
            CraInput: new CraCheckInput(
                new DateOnly(2026, 12, 1),
                new DateOnly(2026, 12, 15),
                SellerType.Dealer,
                PaymentMethod.Cash)));
        Assert.Equal(AgentRunStatuses.Completed, cappedDraft.Status);
        Assert.Single(cappedDraft.ToolReceipts);
        Assert.Equal("verify_cra_eligibility", cappedDraft.ToolReceipts[0].ToolName);
        Assert.NotNull(cappedDraft.DraftLetter);
    }

    private sealed class RecordingChatClient : IChatClient
    {
        public int Calls { get; private set; }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default)
        {
            Calls++;
            return Task.FromResult(new ChatResponse(new ChatMessage(ChatRole.Assistant, "stub")));
        }

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages,
            ChatOptions? options = null,
            [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            Calls++;
            await Task.Yield();
            yield return new ChatResponseUpdate(ChatRole.Assistant, "stub");
        }

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }

    private static void AssertPrivateSaleExplanation(string summary)
    {
        Assert.Contains("do not apply to a private sale", summary);
        Assert.DoesNotContain("exercise my rights", summary);
        Assert.DoesNotContain("DRAFT LETTER", summary);
        Assert.DoesNotContain("s.22", summary);
        Assert.DoesNotContain("s.23", summary);
        AssertNoTierNames(summary);
    }

    private static void AssertNoTierNames(string text) =>
        Assert.All(Enum.GetNames<CraTier>(), name => Assert.DoesNotContain(name, text));

    [Theory]
    [InlineData("Draft a complaint letter")]
    [InlineData("What are my consumer rights?")]
    public async Task Orchestrator_PrivateSaleGetsExplanationWithNoLetterDealerCitationsOrLlm(string message)
    {
        var chatClient = new RecordingChatClient();
        var (orchestrator, _) = CreateOrchestrator(chatClient: chatClient);

        var run = await orchestrator.RunAsync(new AgentRunRequest(
            message,
            RegistrationNumber: "YP17 KRB",
            CraInput: new CraCheckInput(
                new DateOnly(2026, 12, 1),
                new DateOnly(2026, 12, 15),
                SellerType.Private,
                PaymentMethod.Cash)));

        Assert.Equal(AgentRunStatuses.Completed, run.Status);
        Assert.Null(run.DraftLetter);
        Assert.False(run.RequiresHumanApproval);
        Assert.Equal("CRA 2015 s.3", Assert.Single(run.Citations).SectionRef);
        Assert.Equal(0, chatClient.Calls);
        AssertPrivateSaleExplanation(run.Summary);
    }

    [Theory]
    [InlineData("Draft a letter to the private seller", "YP17 KRB")]
    [InlineData("Draft a letter, I bought it in a private sale", null)]
    [InlineData("Draft a complaint letter, I bought the car privately", null)]
    [InlineData("Draft a letter, I bought it from a private individual", null)]
    [InlineData("What are my rights in a private sale?", null)]
    [InlineData("Can I get a refund from a private seller?", "YP17 KRB")]
    [InlineData("Draft a letter: the dealer claims it was a private sale", null)]
    [InlineData("Draft a letter to the private seller", null)]
    [InlineData("Draft a letter to the private seller, who is not a dealer", null)]
    [InlineData("Draft a letter to the private seller, he isn't actually a dealer", null)]
    [InlineData("Draft a letter to the private seller, not a used car dealer", null)]
    [InlineData("Draft a letter to the private seller, I didn't buy from a dealer", null)]
    [InlineData("Draft a letter to the private seller, I never bought it from a dealer", null)]
    [InlineData("Draft a letter to the private seller. He is no dealer", null)]
    [InlineData("Draft a letter to the private seller. The main dealer diagnosed a gearbox fault", null)]
    [InlineData("Draft a letter to the private seller. The main dealer said it was a private matter", null)]
    [InlineData("Draft a letter, it was a private sale and there was no dealer involved", null)]
    [InlineData("I bought from a private seller, does the 30 days rule apply like with a dealer?", null)]
    [InlineData("Is the private individual who sold me the car liable for the fault?", null)]
    [InlineData("I bought my car privately and the engine failed, what can I do?", null)]
    [InlineData("I bought it from a private owner and it broke, can I return it?", null)]
    [InlineData("Draft a letter, I got the car privately", null)]
    [InlineData("Draft a letter, my privately bought car has a fault", null)]
    [InlineData("Draft a letter, the seller was private", null)]
    [InlineData("Draft a letter to the private car seller", null)]
    [InlineData("Draft a letter about a private used car sale", null)]
    [InlineData("Draft a letter, bought last month from a man in Leeds after seeing an online advert, it was done privately", null)]
    [InlineData("Draft a letter to the private vendor", null)]
    [InlineData("Draft a letter to the private seller. He bought it from a dealer last year", null)]
    [InlineData("If the seller was a dealer I could reject it, but it was a private sale. Draft a letter", null)]
    [InlineData("Don't write to the dealer, draft a letter to the private seller", null)]
    [InlineData("Draft a letter, the private seller is a car dealer's cousin", null)]
    [InlineData("Can I get a refund? I sold my old car and bought this one privately", null)]
    [InlineData("Draft a letter. We sold our van to buy this car privately and it broke", null)]
    [InlineData("Can I get a refund within 30 days? The private owner sold me a faulty car", null)]
    [InlineData("Draft a letter, I bought it in private sale", null)]
    [InlineData("I bought it privately with a fresh MOT and the engine died, can I get my money back?", null)]
    [InlineData("I bought it privately, MOT was wrong, can I claim against the seller?", null)]
    [InlineData("Bought privately. The MOT was fake, can I sue?", null)]
    public async Task Orchestrator_UnclearSellerIsAskedWithNoLetterDealerCitationsOrLlm(
        string message, string? registration)
    {
        var chatClient = new RecordingChatClient();
        var (orchestrator, _) = CreateOrchestrator(chatClient: chatClient);

        var run = await orchestrator.RunAsync(new AgentRunRequest(message, RegistrationNumber: registration));

        Assert.Equal(AgentRunStatuses.Completed, run.Status);
        Assert.Null(run.DraftLetter);
        Assert.False(run.RequiresHumanApproval);
        Assert.Equal("CRA 2015 s.3", Assert.Single(run.Citations).SectionRef);
        Assert.Equal(0, chatClient.Calls);
        Assert.Contains("needs to know who sold the vehicle", run.Summary);
        Assert.Contains("they are a trader even if they call the sale private", run.Summary);
        AssertPrivateSaleExplanation(run.Summary);
    }

    [Theory]
    [InlineData("Draft a letter: the dealer claims it was a private sale")]
    [InlineData("Draft a letter, the dealer says he is not a trader and it was a private sale")]
    [InlineData("Draft a letter, the dealer claims he is not a dealer and calls it a private sale")]
    [InlineData("Draft a letter to the dealer, who called it a private sale")]
    [InlineData("Draft a letter, it was sold as private but I bought it from a dealer")]
    [InlineData("Draft a letter, the car had one private owner before me")]
    [InlineData("Draft a letter, I sold my old car privately to pay for this one")]
    public async Task Orchestrator_ChosenDealerAlwaysGetsADealerLetter(string message)
    {
        var (orchestrator, _) = CreateOrchestrator();

        var run = await orchestrator.RunAsync(new AgentRunRequest(
            message,
            CraInput: new CraCheckInput(
                new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 15), SellerType.Dealer, PaymentMethod.Cash)));

        Assert.NotNull(run.DraftLetter);
        Assert.Contains("s.20 & s.22", run.DraftLetter);
    }

    [Theory]
    [InlineData("I bought it privately. Is this garage quote fair?", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("I bought it privately, is the VAT on this invoice right?", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("I bought it privately, did the garage overcharge me?", KerbsideAgentCatalog.MechanicQuoteAuditorId)]
    [InlineData("I bought it privately and got a repair quote, is the seller liable?", KerbsideAgentCatalog.ConsumerRightsSpecialistId)]
    [InlineData("I bought it privately and the garage found a fault", KerbsideAgentCatalog.ConsumerRightsSpecialistId)]
    public async Task Orchestrator_QuoteCheckOnAPrivatePurchaseStaysAQuoteCheck(string message, string expectedAgentId)
    {
        var (orchestrator, _) = CreateOrchestrator();

        var run = await orchestrator.RunAsync(new AgentRunRequest(message));

        Assert.Equal(expectedAgentId, run.Handoff.ToAgentId);
        Assert.Equal(
            expectedAgentId == KerbsideAgentCatalog.ConsumerRightsSpecialistId,
            run.Summary.Contains("needs to know who sold the vehicle", StringComparison.Ordinal));
        Assert.DoesNotContain(run.Citations, c => c.SectionRef is "CRA 2015 s.22" or "CRA 2015 s.23");
    }

    [Fact]
    public async Task Orchestrator_HistoryCheckOnAPrivatePurchaseStillRunsWithoutBuyerRightsLaw()
    {
        var (orchestrator, _) = CreateOrchestrator();

        var run = await orchestrator.RunAsync(new AgentRunRequest(
            "Check the MOT history, I bought it privately and want a refund within 30 days of a fault",
            RegistrationNumber: "YP17 KRB"));
        var history = await orchestrator.RunAsync(new AgentRunRequest(
            "Check the MOT and mileage, I am buying it privately", RegistrationNumber: "YP17 KRB"));

        // Naming a remedy is a rights question; a plain history check is not.
        Assert.Equal(KerbsideAgentCatalog.ConsumerRightsSpecialistId, run.Handoff.ToAgentId);
        Assert.Equal(KerbsideAgentCatalog.MotHistoryAnalystId, history.Handoff.ToAgentId);
        Assert.Contains(history.ToolReceipts, r => r.ToolName == "dvla_ves_lookup" && r.Succeeded);
        Assert.DoesNotContain(history.Citations, c => c.SectionRef.StartsWith("CRA", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("CRA 2015 s.22", true)]
    [InlineData("CCA 1974 s.75", true)]
    [InlineData("CCR 2013 reg.29", true)]
    [InlineData("PLAYBOOK-01", true)]
    [InlineData("PLAYBOOK-02", false)]
    [InlineData("MOT 5.2.3", false)]
    public void SellerCheck_KnowsWhichSourcesAreAboutBuyerRights(string sectionRef, bool expected) =>
        Assert.Equal(expected, SellerCheck.IsBuyerRightsSource(sectionRef));

    [Theory]
    [InlineData(PaymentMethod.PcpFinance)]
    [InlineData(PaymentMethod.HpFinance)]
    public async Task Orchestrator_FinanceLetterDoesNotSayWhoSoldTheVehicle(PaymentMethod paymentMethod)
    {
        var (orchestrator, _) = CreateOrchestrator();

        var run = await orchestrator.RunAsync(new AgentRunRequest(
            "Draft a letter to the dealer",
            CraInput: new CraCheckInput(
                new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 15), SellerType.Dealer, paymentMethod)));

        Assert.NotNull(run.DraftLetter);
        Assert.Contains("I took delivery of this vehicle on 2026-12-01 under a finance agreement", run.DraftLetter);
        Assert.Contains("both the dealer and the finance provider", run.DraftLetter);
        Assert.DoesNotContain("I bought this vehicle from you", run.DraftLetter);
        Assert.DoesNotContain("copying the lender", run.DraftLetter);
        Assert.Contains("Check your agreement", run.ApprovalNote);
    }

    [Fact]
    public async Task Orchestrator_ApprovalNoteKeepsTheAdviceTheLetterLeavesOut()
    {
        var (orchestrator, _) = CreateOrchestrator();

        // Day 40: a buyer who already rejected in time must see the warning before sending.
        var run = await orchestrator.RunAsync(new AgentRunRequest(
            "Draft a letter to the dealer",
            CraInput: new CraCheckInput(
                new DateOnly(2026, 11, 10), new DateOnly(2026, 11, 20), SellerType.Dealer, PaymentMethod.Cash)));

        Assert.NotNull(run.ApprovalNote);
        Assert.Contains("unless you already rejected the vehicle in time", run.ApprovalNote);
        Assert.DoesNotContain("unless you already rejected", run.DraftLetter);
    }

    // The fixed clock is 2026-12-20.
    [Theory]
    [InlineData("2026-12-01", "2026-12-15", "reject the vehicle", "Consumer Rights Act 2015 s.9, s.20 & s.22")]
    [InlineData("2026-08-01", "2026-10-15", "repair or replace the vehicle", "Consumer Rights Act 2015 s.19 & s.23")]
    [InlineData("2026-01-01", "2026-12-15", "evidence", "Consumer Rights Act 2015 s.19 & s.23")]
    public async Task Orchestrator_DealerLetterNamesTheSectionAndSpeaksForTheBuyer(
        string purchase, string fault, string expectedRequest, string expectedSection)
    {
        var (orchestrator, _) = CreateOrchestrator();

        var run = await orchestrator.RunAsync(new AgentRunRequest(
            "Draft a letter to the dealer",
            CraInput: new CraCheckInput(
                DateOnly.Parse(purchase, System.Globalization.CultureInfo.InvariantCulture),
                DateOnly.Parse(fault, System.Globalization.CultureInfo.InvariantCulture),
                SellerType.Dealer,
                PaymentMethod.Cash)));

        Assert.NotNull(run.DraftLetter);
        Assert.True(run.RequiresHumanApproval);
        Assert.Contains($"I bought this vehicle from you on {purchase} and reported a fault on {fault}.", run.DraftLetter);
        Assert.Contains(expectedRequest, run.DraftLetter);
        Assert.Contains(expectedSection, run.DraftLetter);
        // Advice meant for the buyer must not reach the dealer.
        Assert.DoesNotContain("unless you already rejected", run.DraftLetter);
        Assert.DoesNotContain("days remaining", run.DraftLetter);
        Assert.DoesNotContain("burden of proof", run.DraftLetter);
        AssertNoTierNames(run.DraftLetter);
        AssertNoTierNames(run.Summary);
    }

    [Fact]
    public async Task Orchestrator_DraftLetterAndSummaryShareSameClockedCraWindowResult()
    {
        var fixedClock = new FixedTimeProvider(new DateTimeOffset(2026, 12, 23, 12, 0, 0, TimeSpan.Zero));
        var (orchestrator, _) = CreateOrchestrator(timeProvider: fixedClock);

        var run = await orchestrator.RunAsync(new AgentRunRequest(
            "Draft a Consumer Rights Act 2015 letter for my car",
            CraInput: new CraCheckInput(
                new DateOnly(2026, 1, 1),
                new DateOnly(2026, 1, 10),
                SellerType.Dealer,
                PaymentMethod.Cash)));

        Assert.Equal(AgentRunStatuses.Completed, run.Status);
        Assert.Contains("s.19 & s.23", run.Summary);
        Assert.Contains("window ended on 2026-01-31", run.Summary);
        Assert.NotNull(run.DraftLetter);
        Assert.Contains("s.19 & s.23", run.DraftLetter);
        Assert.DoesNotContain("21 days remaining", run.DraftLetter);
    }

    [Fact]
    public async Task Orchestrator_OffTopicQuestionReturnsNoCitationsAndEvidenceUnavailable()
    {
        var (orchestrator, _) = CreateOrchestrator();

        var result = await orchestrator.RunAsync(new AgentRunRequest("best pizza restaurant in Leeds"));

        Assert.Equal(AgentRunStatuses.EvidenceUnavailable, result.Status);
        Assert.Empty(result.Citations);
        Assert.Contains("No matching source", result.Summary, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Orchestrator_ReportsEachPassagesOwnLicenceRatherThanHardcodingOgl()
    {
        var (orchestrator, _) = CreateOrchestrator();

        var result = await orchestrator.RunAsync(new AgentRunRequest(
            "itemised written garage quote VAT labour hours",
            QuoteItems: [new QuoteLineItem("Front brake discs", 220m, true)]));

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        var playbookCitation = Assert.Single(result.Citations, c => c.SectionRef == "PLAYBOOK-02");
        Assert.Equal("kerbside-curated", playbookCitation.Licence);
        var kbReceipt = Assert.Single(result.ToolReceipts, r => r.ToolName == "search_uk_knowledge");
        Assert.Contains("PLAYBOOK-02 (kerbside-curated)", kbReceipt.Summary);
        Assert.DoesNotContain("grounded OGL 3.0 passage", kbReceipt.Summary, StringComparison.OrdinalIgnoreCase);
    }
}
