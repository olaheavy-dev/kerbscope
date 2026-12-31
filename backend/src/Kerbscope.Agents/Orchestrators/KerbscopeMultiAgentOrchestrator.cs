using Kerbscope.Agents.Harness;
using Kerbscope.Agents.SpecialistAgents;

namespace Kerbscope.Agents.Orchestrators;

/// <summary>
/// Hub-and-spoke multi-agent orchestrator (Module 12 pattern). Performs at most one
/// specialist handoff per request and delegates execution to <see cref="IKerbscopeAgentHarness"/>.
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

    public async Task<AgentRunResult> RunAsync(
        AgentRunRequest request,
        Func<AgentRunEvent, CancellationToken, ValueTask>? onEvent = null,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (!multiAgentOptions.Enabled)
        {
            var fallback = KerbscopeAgentCatalog.MotHistoryAnalyst;
            var handoff = new AgentHandoff(
                FromAgent: multiAgentOptions.OrchestratorName,
                ToAgent: fallback.Name,
                ToAgentId: fallback.Id,
                Intent: "single-agent-fallback",
                ReasonCode: "multi-agent-disabled");

            return await RunSpecialistAsync(fallback, handoff, request, onEvent, cancellationToken);
        }

        var choice = await chooser.ChooseAsync(request, cancellationToken);
        return choice switch
        {
            { Decision: { } decision } => await RunSpecialistAsync(
                decision.SelectedAgent, decision.Handoff, request with { Follows = decision.Follows }, onEvent, cancellationToken),
            { Kind: RoutingChoiceKind.OffTopic } =>
                WithoutASpecialist(AgentRunStatuses.OffTopic, "off-topic", SpecialistChooser.AiReasonCode, OffTopicReply),
            { Kind: RoutingChoiceKind.Greeting } =>
                WithoutASpecialist(AgentRunStatuses.Greeting, "greeting", SpecialistChooser.AiReasonCode, GreetingReply),
            _ => AskForTopic()
        };
    }

    private async Task<AgentRunResult> RunSpecialistAsync(
        AgentDefinition agent,
        AgentHandoff handoff,
        AgentRunRequest request,
        Func<AgentRunEvent, CancellationToken, ValueTask>? onEvent,
        CancellationToken ct)
    {
        var result = await harness.RunAsync(agent, handoff, request, onEvent, ct);
        // A refusal stays, because the person must see it.
        return result with
        {
            // A question that names a subject starts a new one, whatever the AI linked, unless the harness found nothing for it.
            GoesOnFrom = QuestionSubject.IsIn(request.Message) ? result.GoesOnFrom : request.Follows?.Number,
            ShowsRecallCard = request.RecallQuestion
                && agent.Id == KerbscopeAgentCatalog.MotHistoryAnalystId
                && result.Status != AgentRunStatuses.PolicyBlocked
        };
    }
}
