using System.Text.RegularExpressions;
using Kerbside.Agents.Harness;
using Kerbside.Agents.SpecialistAgents;

namespace Kerbside.Agents.Orchestrators;

public sealed record AgentRoutingDecision(
    AgentDefinition SelectedAgent,
    AgentHandoff Handoff);

/// <summary>
/// Chooses a specialist from word lists (Module 12 hub-and-spoke pattern). This is the backup for
/// <see cref="SpecialistChooser"/>, and it alone decides when the person has entered quote lines.
/// </summary>
public sealed partial class KerbsideAgentRouter(MultiAgentOptions options)
{
    // Keywords match whole words only (see ContainsWholeTerm), so list each plural and past form.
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

    private static readonly string[] LetterKeywords = ["letter", "letters"];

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
    // when nothing else is asked about.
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

    // Naming one of these means the question is not only about buyer rights.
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

    // Purchase details or wider wording do not make these a rights or price question.
    private static readonly string[] CarRecordKeywords =
        ["mots", "advisory", "advisories", "tax", "taxed", "obd", "fault code", "service history",
         "retest", "recall", "recalls", "owners", "written off", "write off", "stolen", "warning light", "engine light", "serviced"];

    // Wider wording, tried only when every list above finds nothing, so it can only change a question
    // that would otherwise get the car's history. NonBacktracking keeps a very long message quick.
    // A letter needs a request and someone to send it to: "I got an email from the DVLA" is not one.
    [GeneratedRegex(@"(^|[.!?,;:] *|\b(please|can you|could you|would you|will you|help me|want to|need to|need you to|like to|and|then|how (do|can|should) i) )((write|compose|put together)\b.*\b(dealers?|dealership|garage|seller|trader|dvla|dvsa|finance company|lender|neighbour|to (them|him|her))|write (them|him|her) an?|(email|message|reply to|write to|complain to|complain about) (the |my |this |a |an )*(dealers?|dealership|garage|seller|trader|dvla|dvsa|finance company|lender|mot tester|them|him|her))\b|\b(write|make|send|file|raise) (a |an |my )?(formal )?complaint\b|\bput (this|it|my complaint|a complaint) in writing\b", RegexOptions.NonBacktracking)]
    private static partial Regex WiderLetterRegex();

    [GeneratedRegex(@"\bmoney back\b|\b(give|take|hand|send) (it|this|the car|my car) back\b|\breturn (it|a car|the car|this car)\b|\brights\b|\bliable\b|\bcredit card\b|\bsold me\b|\blied\b|\bchanged my mind\b|\bon finance\b.*\bfaulty?\b|\bbroke\b.*\bafter\b.*\b(days?|weeks?|months?)\b|\bbroke\b.*\b(bought|buying)\b|\b(bought|buying)\b.*\bbroke\b|\b(dealers?|dealership)\b.*\b(refus(es|ed|ing)|have to (fix|repair|pay)|won't (fix|repair|pay))\b", RegexOptions.NonBacktracking)]
    private static partial Regex WiderRightsRegex();

    // A price question needs both a price and garage work: "the battery won't hold a charge" has no price.
    [GeneratedRegex(@"£|\b(charged? me|charged? for|charging|costs?|prices?|pounds|quid|bill|bills|ripped off|rip off|pay for|fair (price|for))\b", RegexOptions.NonBacktracking)]
    private static partial Regex PriceRegex();

    [GeneratedRegex(@"\b(the|my|this) bills?\b|\bcharged me\b", RegexOptions.NonBacktracking)]
    private static partial Regex GarageBillRegex();

    [GeneratedRegex(@"\b(labour|repairs?|repaired|replac(e|ed|ing|ement)|fit|fitted|fitting|brakes?|pads?|discs?|clutch|exhaust|tyres?|cambelt|timing belt|gearbox|battery|suspension|diagnostics?)\b", RegexOptions.NonBacktracking)]
    private static partial Regex GarageWorkRegex();

    // "What do the letters on my number plate mean?" asks about letters, not for one (#72). Only the
    // shapes below count, and never with a word that belongs to a request, so a real request is not lost.
    [GeneratedRegex(@"^(do|can) (a |the |my |number |private |personal |registration )*plates?\b.*\bletters?\b|^(do|can) (the|these|those|my) letters? (on|in|of)\b.*\bplates?\b|^do you know what\b.*\bletters?\b.*\bplates?\b|^(what|how many|why|does)\b.*(\bletters? (on|in|of|do|does|have)\b.*\bplates?\b|\bplates?\b.*\b(have|has|contain)\b.*\bletters?\b)|^(is|are) (this|that|these|the|my)\b.*\bletters?\b.*\b(genuine|real|fake|scam)\b", RegexOptions.NonBacktracking)]
    private static partial Regex AboutLettersRegex();

    [GeneratedRegex(@"\b(dealers?|dealership|seller|lender|garage|reject\w*|refund\w*|complain\w*|write|draft|send|create|reply|email|need|want|prepare|help|use|letters? (for|saying|to))\b", RegexOptions.NonBacktracking)]
    private static partial Regex LetterRequestRegex();

    [GeneratedRegex(@"\b[PBCU][0-9]{4}\b", RegexOptions.IgnoreCase)]
    private static partial Regex ObdCodeRegex();

    public AgentRoutingDecision Route(AgentRunRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (request.DealerLetter)
        {
            return BuildDecision(
                KerbsideAgentCatalog.AdvocateLetterDrafter,
                intent: "letter-drafting-and-advocacy",
                reasonCode: "letter-button-pressed");
        }

        var text = (request.Message ?? string.Empty).Trim().ToLowerInvariant();

        var asksAboutLetters = AboutLettersRegex().IsMatch(text) && !LetterRequestRegex().IsMatch(text);
        if (ContainsAny(text, asksAboutLetters ? [.. AdvocacyKeywords.Except(LetterKeywords)] : AdvocacyKeywords))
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

        // The page sends purchase details with every question, so they decide only when nothing else is named.
        var namesAnotherTopic = otherTopic || ContainsAny(text, CarRecordKeywords) || ObdCodeRegex().IsMatch(text);
        var asksAboutHiddenPast = ContainsAny(text, ["stolen", "written off", "write off", "hid", "nobody told me"]) &&
            ContainsAny(text, ["what can i do", "where do i stand"]) &&
            !ContainsAny(text, ["find out", "to check", "last night"]);
        var detailsDecide = request.CraInput is not null && noQuoteItems && (!namesAnotherTopic || asksForRemedy || asksAboutHiddenPast);

        if (detailsDecide || privateSaleQuestion || rejectionQuestion ||
            ContainsAny(text, ConsumerRightsKeywords))
        {
            return BuildDecision(
                KerbsideAgentCatalog.ConsumerRightsSpecialist,
                intent: "uk-consumer-rights",
                reasonCode: detailsDecide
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

        if (WiderLetterRegex().IsMatch(text))
        {
            return BuildDecision(
                KerbsideAgentCatalog.AdvocateLetterDrafter,
                intent: "letter-drafting-and-advocacy",
                reasonCode: "advocacy-intent-detected");
        }

        if ((!namesAnotherTopic || asksForRemedy) && (!ContainsAny(text, ["retest", "recall", "recalls"]) || ContainsAny(text, ["my rights", "liable"])) && WiderRightsRegex().IsMatch(text))
        {
            return BuildDecision(
                KerbsideAgentCatalog.ConsumerRightsSpecialist,
                intent: "uk-consumer-rights",
                reasonCode: "consumer-rights-intent-detected");
        }

        if (!namesAnotherTopic && ((GarageBillRegex().IsMatch(text) && !ContainsAny(text, ["bill of sale", "congestion", "ulez", "parking", "toll", "tolls"])) || (PriceRegex().IsMatch(text) && GarageWorkRegex().IsMatch(text))))
        {
            return BuildDecision(
                KerbsideAgentCatalog.MechanicQuoteAuditor,
                intent: "mechanic-quote-audit",
                reasonCode: "quote-audit-intent-detected");
        }

        return BuildDecision(
            KerbsideAgentCatalog.MotHistoryAnalyst,
            intent: "vehicle-mot-and-history",
            reasonCode: !string.IsNullOrWhiteSpace(request.RegistrationNumber)
                ? "registration-audit-requested"
                : "default-vehicle-history-route");
    }

    /// <summary>The handoff for a specialist that the AI chose.</summary>
    internal AgentRoutingDecision HandOffTo(string agentId) => agentId switch
    {
        KerbsideAgentCatalog.AdvocateLetterDrafterId =>
            BuildDecision(KerbsideAgentCatalog.AdvocateLetterDrafter, "letter-drafting-and-advocacy", AiReasonCode),
        KerbsideAgentCatalog.ConsumerRightsSpecialistId =>
            BuildDecision(KerbsideAgentCatalog.ConsumerRightsSpecialist, "uk-consumer-rights", AiReasonCode),
        KerbsideAgentCatalog.MechanicQuoteAuditorId =>
            BuildDecision(KerbsideAgentCatalog.MechanicQuoteAuditor, "mechanic-quote-audit", AiReasonCode),
        KerbsideAgentCatalog.MotHistoryAnalystId =>
            BuildDecision(KerbsideAgentCatalog.MotHistoryAnalyst, "vehicle-mot-and-history", AiReasonCode),
        _ => throw new ArgumentOutOfRangeException(nameof(agentId), "Unknown specialist.")
    };

    public const string AiReasonCode = "ai-chosen";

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
