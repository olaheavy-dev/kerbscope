using System.Text.RegularExpressions;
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
public sealed partial class KerbsideAgentRouter(MultiAgentOptions options)
{
    // Keywords match whole words only (see ContainsWholeTerm), so list each plural and past form.
    // The page mirrors the advocacy and rights lists in frontend/src/lib/assistant/consumerRightsIntent.ts,
    // and a frontend test fails when it misses one.
    private static readonly string[] AdvocacyKeywords =
    [
        "draft",
        "drafts",
        "drafted",
        "drafting",
        "draft an email",
        "letter",
        "letters",
        "write an email",
        "send an email",
        "send this email",
        "send the email",
        "email the dealer",
        "email the dealers",
        "email the dealership",
        "template",
        "templates",
        "ombudsman",
        "escalate",
        "escalates",
        "escalated",
        "escalating",
        "escalation",
        "formal rejection",
        "send to dealer",
        "send to dealers",
        "send to dealership",
        "contact the dealer",
        "contact the dealers",
        "contact the dealership"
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
        "refunds",
        "refunded",
        "refunding",
        "refundable",
        "reject the car",
        "rejected the car",
        "rejecting the car",
        "section 75",
        "s.75",
        "pcp",
        "hp finance",
        "private sale",
        "private sales",
        "private seller",
        "private sellers",
        "warranty",
        "warranties"
    ];

    // Also said of a tyre at an MOT, a fault code or a quote, so these count as a rights question only
    // when nothing else is asked about. Mirrored in frontend/src/lib/assistant/consumerRightsIntent.ts.
    private static readonly string[] RejectionKeywords =
        ["reject", "rejecting", "faulty car", "faulty vehicle"];

    private static readonly string[] QuoteAuditKeywords =
    [
        "quote",
        "quotes",
        "invoice",
        "invoices",
        "invoiced",
        "mechanic",
        "mechanics",
        "garage",
        "garages",
        "vat",
        "estimate",
        "estimates",
        "upsell",
        "upsells",
        "upselling",
        "upsold",
        "overcharge",
        "overcharges",
        "overcharged",
        "overcharging",
        "repair bill",
        "repair bills"
    ];

    // Sellers also quote and estimate mileage, so these count as a garage quote only when the
    // message says nothing about mileage.
    private static readonly string[] AmbiguousQuoteKeywords = ["quoted", "estimated"];

    private static readonly string[] MileageKeywords = ["mileage", "miles", "odometer"];

    // Mirrored in frontend/src/lib/assistant/consumerRightsIntent.ts.
    private static readonly string[] OtherTopicKeywords =
    [
        // A history check
        "mot", "mileage", "odometer", "history", "ulez",
        // A quote check. "Garage" and "mechanic" are left out: they often just say who found the fault.
        "quote", "quotes", "quoted", "invoice", "invoices", "estimate", "estimates", "vat", "repair bill",
        "overcharge", "overcharged", "overcharging", "upsell", "upselling", "upsold"
    ];

    // Asking for one of these is a rights question even when the message also mentions the MOT or a quote.
    private static readonly string[] RemedyKeywords =
        ["money back", "liable", "my rights", "return it", "return the car", "claim", "sue", "court", "compensation"];

    // "Letter" asks for a draft unless the message is a question about the letters on a plate or a letter
    // from the DVSA or DVLA: it names that topic, reads as a question, and does not ask for writing.
    // When unsure it drafts, because a draft waits for approval and a missed request is lost.
    // Mirrored in frontend/src/lib/assistant/consumerRightsIntent.ts, and a frontend test compares them.
    [GeneratedRegex(@"\b(?:plates?|registrations?|regs?|dvsa|dvla)\b")]
    private static partial Regex LetterTopicRegex();

    [GeneratedRegex(@"\b(?:write|writing|draft\w*|compose|reply|respond|complain\w*|templates?|(?:rejection|refund|formal) letter|letter before action|(?:need|want) (?:a|an|another) letter|letters? (?:to|for) (?:(?:the|my|a|an) )?(?:dealer\w*|garage|seller|mechanic|lender|finance|insurer|dvsa|dvla))\b")]
    private static partial Regex LetterRequestRegex();

    [GeneratedRegex(@"\b(?:what|which|why|how many|means?|explain|starts? with|(?:do|does) (?:the )?(?:dvsa|dvla)|(?:got|had|received|sent me) (?:a|an|the|this|another) letter)\b")]
    private static partial Regex LetterQuestionRegex();

    [GeneratedRegex(@"\bletters?\b")]
    private static partial Regex LetterWordRegex();

    [GeneratedRegex(@"\b[PBCU][0-9]{4}\b", RegexOptions.IgnoreCase)]
    private static partial Regex ObdCodeRegex();

    public AgentRoutingDecision Route(AgentRunRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        var text = (request.Message ?? string.Empty).Trim().ToLowerInvariant();

        var asksAboutLetters = LetterTopicRegex().IsMatch(text) &&
            LetterQuestionRegex().IsMatch(text) &&
            !LetterRequestRegex().IsMatch(text);
        if (ContainsAny(asksAboutLetters ? LetterWordRegex().Replace(text, " ") : text, AdvocacyKeywords))
        {
            return BuildDecision(
                KerbsideAgentCatalog.AdvocateLetterDrafter,
                intent: "letter-drafting-and-advocacy",
                reasonCode: "advocacy-intent-detected");
        }

        // A private purchase or a rejection is a rights question unless the person asks for a history,
        // fault code or quote check. Naming a remedy makes it one anyway, but quote items never do.
        var noQuoteItems = request.QuoteItems is not { Count: > 0 };
        var asksForRemedy = ContainsAny(text, RemedyKeywords);
        var otherTopic = ContainsAny(text, OtherTopicKeywords);
        var privateSaleQuestion = noQuoteItems &&
            (!otherTopic || asksForRemedy) &&
            SellerCheck.MentionsPrivateSale(text);
        var rejectionQuestion = noQuoteItems &&
            ((!otherTopic && !ObdCodeRegex().IsMatch(text)) || asksForRemedy) &&
            ContainsAny(text, RejectionKeywords);

        if (request.CraInput is not null || privateSaleQuestion || rejectionQuestion ||
            ContainsAny(text, ConsumerRightsKeywords))
        {
            return BuildDecision(
                KerbsideAgentCatalog.ConsumerRightsSpecialist,
                intent: "uk-consumer-rights",
                reasonCode: request.CraInput is not null
                    ? "structured-cra-input-provided"
                    : "consumer-rights-intent-detected");
        }

        if ((request.QuoteItems is { Count: > 0 }) || MentionsGarageQuote(text))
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

    private static bool MentionsGarageQuote(string text) =>
        ContainsAny(text, QuoteAuditKeywords) ||
        (ContainsAny(text, AmbiguousQuoteKeywords) && !ContainsAny(text, MileageKeywords));

    private static bool ContainsAny(string text, string[] keywords) =>
        keywords.Any(k => ContainsWholeTerm(text, k));

    private static bool ContainsWholeTerm(string text, string term)
    {
        if (string.IsNullOrEmpty(term) || term.Length > text.Length)
        {
            return false;
        }

        var searchFrom = 0;
        while (searchFrom <= text.Length - term.Length)
        {
            var index = text.IndexOf(term, searchFrom, StringComparison.Ordinal);
            if (index < 0)
            {
                return false;
            }

            var end = index + term.Length;
            var startsOnBoundary = index == 0 || !char.IsLetterOrDigit(text[index - 1]);
            var endsOnBoundary = end == text.Length || !char.IsLetterOrDigit(text[end]);

            if (startsOnBoundary && endsOnBoundary)
            {
                return true;
            }

            searchFrom = index + 1;
        }

        return false;
    }
}
