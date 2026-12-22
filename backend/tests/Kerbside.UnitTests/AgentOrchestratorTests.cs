using Kerbside.Agents.Harness;
using Kerbside.Agents.Orchestrators;
using Kerbside.Agents.SpecialistAgents;
using Kerbside.Core.Models;
using Kerbside.Infrastructure.GovUk;
using Kerbside.Infrastructure.Providers;
using Kerbside.Infrastructure.Rag;
using Kerbside.MCP;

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

    private static (KerbsideMultiAgentOrchestrator Orchestrator, RecordingObserver Observer) CreateOrchestrator(
        McpOptions? mcpOptions = null,
        AgentHarnessOptions? harnessOptions = null,
        MultiAgentOptions? multiAgentOptions = null)
    {
        var mockProvider = new MockVehicleDataProvider();
        var dvlaOpts = new DvlaVesOptions();
        var dvsaOpts = new DvsaMotOptions();
        var knowledgeStore = new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));

        var dataTools = new UkVehicleDataMcpTools(mockProvider, mockProvider, dvlaOpts, dvsaOpts, knowledgeStore);
        var verifierTools = new CarVerifierMcpTools(mockProvider, mockProvider, dvlaOpts, dvsaOpts);

        var observer = new RecordingObserver();
        var effectiveMcp = mcpOptions ?? new McpOptions();
        var effectiveHarness = harnessOptions ?? new AgentHarnessOptions();
        var effectiveMulti = multiAgentOptions ?? new MultiAgentOptions();

        var harness = new KerbsideAgentHarness(
            effectiveHarness,
            effectiveMcp,
            dataTools,
            verifierTools,
            [observer]);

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
        Assert.Contains("ClockingFlagged", result.Summary);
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

        var ok = await orchestrator.RunAsync(new AgentRunRequest("Check this mechanic quote", QuoteItems: items));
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
        Assert.Contains("ShortTermRightToReject", draft.Summary);
        Assert.NotEmpty(draft.Citations);

        var (disabledOrchestrator, _) = CreateOrchestrator(
            harnessOptions: new AgentHarnessOptions { Enabled = false });
        var disabled = await disabledOrchestrator.RunAsync(new AgentRunRequest("Check YP17 KRB", RegistrationNumber: "YP17 KRB"));
        Assert.Equal(AgentRunStatuses.PolicyBlocked, disabled.Status);
        Assert.Empty(disabled.ToolReceipts);
    }
}
