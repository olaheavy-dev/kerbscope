using Kerbside.Agents.Harness;
using Kerbside.Agents.SpecialistAgents;

namespace Kerbside.Agents.Orchestrators;

public sealed record AgentRoutingDecision(
    AgentDefinition SelectedAgent,
    AgentHandoff Handoff);

/// <summary>
/// Deterministic hub-and-spoke router (Module 12 pattern). Selects one specialist without an extra
/// LLM call so routing is predictable, testable, inexpensive, and emits only safe reason codes.
/// </summary>
public sealed class KerbsideAgentRouter(MultiAgentOptions options)
{
    private static readonly string[] AdvocacyKeywords =
    [
        "draft",
        "letter",
        "draft an email",
        "write an email",
        "send an email",
        "send this email",
        "send the email",
        "email the dealer",
        "template",
        "ombudsman",
        "escalate",
        "formal rejection",
        "send to dealer",
        "contact the dealer"
    ];

    private static readonly string[] ConsumerRightsKeywords =
    [
        "consumer rights",
        "cra 2015",
        "short-term right to reject",
        "short term right to reject",
        "30 days",
        "six months",
        "6 months",
        "refund",
        "reject the car",
        "section 75",
        "s.75",
        "pcp",
        "hp finance",
        "private sale",
        "warranty"
    ];

    private static readonly string[] QuoteAuditKeywords =
    [
        "quote",
        "invoice",
        "mechanic",
        "garage",
        "vat",
        "estimate",
        "upsell",
        "overcharged",
        "repair bill"
    ];

    public AgentRoutingDecision Route(AgentRunRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        var text = (request.Message ?? string.Empty).Trim().ToLowerInvariant();

        if (ContainsAny(text, AdvocacyKeywords))
        {
            return BuildDecision(
                KerbsideAgentCatalog.AdvocateLetterDrafter,
                intent: "letter-drafting-and-advocacy",
                reasonCode: "advocacy-intent-detected");
        }

        if (request.CraInput is not null || ContainsAny(text, ConsumerRightsKeywords))
        {
            return BuildDecision(
                KerbsideAgentCatalog.ConsumerRightsSpecialist,
                intent: "uk-consumer-rights",
                reasonCode: request.CraInput is not null
                    ? "structured-cra-input-provided"
                    : "consumer-rights-intent-detected");
        }

        if ((request.QuoteItems is { Count: > 0 }) || ContainsAny(text, QuoteAuditKeywords))
        {
            return BuildDecision(
                KerbsideAgentCatalog.MechanicQuoteAuditor,
                intent: "mechanic-quote-audit",
                reasonCode: request.QuoteItems is { Count: > 0 }
                    ? "structured-quote-items-provided"
                    : "quote-audit-intent-detected");
        }

        return BuildDecision(
            KerbsideAgentCatalog.MotHistoryAnalyst,
            intent: "vehicle-mot-and-history",
            reasonCode: !string.IsNullOrWhiteSpace(request.RegistrationNumber)
                ? "registration-audit-requested"
                : "default-vehicle-history-route");
    }

    private AgentRoutingDecision BuildDecision(AgentDefinition agent, string intent, string reasonCode) =>
        new(
            agent,
            new AgentHandoff(
                FromAgent: options.OrchestratorName,
                ToAgent: agent.Name,
                ToAgentId: agent.Id,
                Intent: intent,
                ReasonCode: reasonCode));

    private static bool ContainsAny(string text, string[] keywords) =>
        keywords.Any(k => text.Contains(k, StringComparison.Ordinal));
}
