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

    /// <summary>
    /// Asks instead of guessing. The page shows a button for each topic; the summary tells someone who
    /// calls the API directly what to send.
    /// </summary>
    private AgentRunResult AskForTopic() => new(
        Guid.NewGuid(),
        new AgentHandoff(
            FromAgent: multiAgentOptions.OrchestratorName,
            ToAgent: multiAgentOptions.OrchestratorName,
            ToAgentId: string.Empty,
            Intent: "choose-topic",
            ReasonCode: "no-specialist-chosen"),
        AgentRunStatuses.TopicNeeded,
        $"{TopicQuestion} Send the question again with \"topic\" set to one of: {string.Join(", ", Enum.GetNames<HelpTopic>())}.",
        EffectiveTools: [],
        ToolReceipts: [],
        Citations: [],
        RequiresHumanApproval: false,
        ApprovalNote: null,
        Events: [],
        VerificationPassed: false,
        VerificationReasonCode: "no-specialist-chosen");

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

            return await harness.RunAsync(fallback, handoff, request, onEvent, cancellationToken);
        }

        var decision = await chooser.ChooseAsync(request, cancellationToken);
        if (decision is null)
        {
            return AskForTopic();
        }

        return await harness.RunAsync(decision.SelectedAgent, decision.Handoff, request, onEvent, cancellationToken);
    }
}
