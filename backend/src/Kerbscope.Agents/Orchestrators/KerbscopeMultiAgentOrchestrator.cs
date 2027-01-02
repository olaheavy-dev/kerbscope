using Kerbscope.Agents.Harness;
using Kerbscope.Agents.SpecialistAgents;

namespace Kerbscope.Agents.Orchestrators;

/// <summary>
/// Hub-and-spoke multi-agent orchestrator (Module 12 pattern). Performs at most one
/// specialist handoff per request and delegates execution to <see cref="IKerbscopeAgentHarness"/>.
/// It says what each step does. <see cref="QuestionWorkflow"/> has the path between the steps.
/// </summary>
public sealed class KerbscopeMultiAgentOrchestrator(
    MultiAgentOptions multiAgentOptions,
    SpecialistChooser chooser,
    IKerbscopeAgentHarness harness)
{
    public const string TopicQuestion = "What do you need help with?";

    /// <summary>The owner approved these words on 28 December 2026 (#288).</summary>
    public const string OffTopicReply =
        "We can only help with used cars. You can ask about a car's MOT, a garage quote, a finance offer, your rights or a letter.";

    /// <summary>The owner approved these words on 28 December 2026 (#288), and left out "Happy to help." a day later (#392).</summary>
    public const string GreetingReply = "Enter a number plate, or ask a question about a used car.";

    /// <summary>
    /// Asks instead of guessing. The page shows a button for each topic; the summary tells someone who
    /// calls the API directly what to send.
    /// </summary>
    private AgentRunResult AskForTopic() => WithoutASpecialist(
        AgentRunStatuses.TopicNeeded,
        "choose-topic",
        "no-specialist-chosen",
        $"{TopicQuestion} Send the question again with \"topic\" set to one of: {string.Join(", ", Enum.GetNames<HelpTopic>())}.");

    /// <summary>A reply in our own words. No specialist runs, so there are no checks, facts or sources.</summary>
    private AgentRunResult WithoutASpecialist(string status, string intent, string reasonCode, string summary) => new(
        Guid.NewGuid(),
        new AgentHandoff(
            FromAgent: multiAgentOptions.OrchestratorName,
            ToAgent: multiAgentOptions.OrchestratorName,
            ToAgentId: string.Empty,
            Intent: intent,
            ReasonCode: reasonCode),
        status,
        summary,
        EffectiveTools: [],
        ToolReceipts: [],
        Citations: [],
        RequiresHumanApproval: false,
        ApprovalNote: null,
        Events: [],
        VerificationPassed: false,
        VerificationReasonCode: reasonCode);

    public Task<AgentRunResult> RunAsync(
        AgentRunRequest request,
        Func<AgentRunEvent, CancellationToken, ValueTask>? onEvent = null,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        return QuestionWorkflow.RunAsync(
            request,
            UnderstandAsync,
            (understood, decision, ct) => RunSpecialistAsync(
                decision.SelectedAgent, decision.Handoff, understood.Request with { Follows = decision.Follows, SearchText = decision.SearchText }, onEvent, ct),
            ReplyInOurOwnWords,
            cancellationToken);
    }

    /// <summary>Finds who should answer. With many agents switched off, one specialist answers everything.</summary>
    private async Task<RoutingChoice> UnderstandAsync(AgentRunRequest request, CancellationToken ct)
    {
        if (multiAgentOptions.Enabled)
        {
            return await chooser.ChooseAsync(request, ct);
        }

        var fallback = KerbscopeAgentCatalog.MotHistoryAnalyst;
        return new RoutingChoice(RoutingChoiceKind.Specialist, new AgentRoutingDecision(fallback, new AgentHandoff(
            FromAgent: multiAgentOptions.OrchestratorName,
            ToAgent: fallback.Name,
            ToAgentId: fallback.Id,
            Intent: "single-agent-fallback",
            ReasonCode: "multi-agent-disabled"), request.Follows));
    }

    private AgentRunResult ReplyInOurOwnWords(RoutingChoiceKind kind) => kind switch
    {
        RoutingChoiceKind.OffTopic =>
            WithoutASpecialist(AgentRunStatuses.OffTopic, "off-topic", SpecialistChooser.AiReasonCode, OffTopicReply),
        RoutingChoiceKind.Greeting =>
            WithoutASpecialist(AgentRunStatuses.Greeting, "greeting", SpecialistChooser.AiReasonCode, GreetingReply),
        _ => AskForTopic()
    };

    private async Task<AgentRunResult> RunSpecialistAsync(
        AgentDefinition agent,
        AgentHandoff handoff,
        AgentRunRequest request,
        Func<AgentRunEvent, CancellationToken, ValueTask>? onEvent,
        CancellationToken ct)
    {
        var result = await harness.RunAsync(agent, handoff, request, onEvent, ct);
        if (SpecialistChooser.IsUnsure(handoff.ReasonCode) && result.VerificationReasonCode == KerbscopeAgentHarness.NothingFoundReason)
        {
            var kind = handoff.ReasonCode == SpecialistChooser.OffTopicFollowUpReasonCode ? RoutingChoiceKind.OffTopic : RoutingChoiceKind.AskPerson;
            // The events of the stream have this id.
            return ReplyInOurOwnWords(kind) with { RunId = result.RunId, Found = result.Found };
        }

        // A refusal stays, because the person must see it.
        return result with
        {
            ShowsRecallCard = request.RecallQuestion
                && agent.Id == KerbscopeAgentCatalog.MotHistoryAnalystId
                && result.Status != AgentRunStatuses.PolicyBlocked
        };
    }
}
