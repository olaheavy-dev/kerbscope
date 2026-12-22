using Kerbside.Agents.Harness;
using Kerbside.Agents.SpecialistAgents;

namespace Kerbside.Agents.Orchestrators;

/// <summary>
/// Hub-and-spoke multi-agent orchestrator (Module 12 pattern). Performs at most one deterministic
/// specialist handoff per request and delegates execution to <see cref="IKerbsideAgentHarness"/>.
/// </summary>
public sealed class KerbsideMultiAgentOrchestrator(
    MultiAgentOptions multiAgentOptions,
    KerbsideAgentRouter router,
    IKerbsideAgentHarness harness)
{
    public Task<AgentRunResult> RunAsync(
        AgentRunRequest request,
        CancellationToken cancellationToken = default,
        Func<AgentRunEvent, CancellationToken, ValueTask>? onEvent = null)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (!multiAgentOptions.Enabled)
        {
            var fallback = KerbsideAgentCatalog.MotHistoryAnalyst;
            var handoff = new AgentHandoff(
                FromAgent: multiAgentOptions.OrchestratorName,
                ToAgent: fallback.Name,
                ToAgentId: fallback.Id,
                Intent: "single-agent-fallback",
                ReasonCode: "multi-agent-disabled");

            return harness.RunAsync(fallback, handoff, request, cancellationToken, onEvent);
        }

        var decision = router.Route(request);
        return harness.RunAsync(decision.SelectedAgent, decision.Handoff, request, cancellationToken, onEvent);
    }
}
