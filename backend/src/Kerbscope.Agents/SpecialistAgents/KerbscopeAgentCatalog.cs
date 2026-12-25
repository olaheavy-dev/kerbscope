using Kerbscope.Agents.Harness;

namespace Kerbscope.Agents.SpecialistAgents;

/// <summary>
/// Least-privilege registry of Kerbscope's 4 specialist agents. Each specialist only receives
/// the intersection of its own allowlist and the server's active <c>Mcp:AllowedTools</c>.
/// </summary>
public static class KerbscopeAgentCatalog
{
    public const string MotHistoryAnalystId = "mot-history-analyst";
    public const string MechanicQuoteAuditorId = "mechanic-quote-auditor";
    public const string ConsumerRightsSpecialistId = "consumer-rights-specialist";
    public const string AdvocateLetterDrafterId = "advocate-letter-drafter";

    public static readonly AgentDefinition MotHistoryAnalyst = new(
        Id: MotHistoryAnalystId,
        Name: "Kerbscope MOT & History Analyst",
        Role: "Inspects official UK DVLA VES records, DVSA MOT history, JEV mileage progression, ULEZ eligibility, and SAE J2012 OBD-II codes.",
        Instructions: "Use deterministic DVLA, DVSA, JEV mileage/ULEZ, OBD, and OGL 3.0 knowledge tools. Never fabricate vehicle figures or claim ULEZ compliance when Euro status is Unknown.",
        AllowedTools: new HashSet<string>(StringComparer.Ordinal)
        {
            "dvla_ves_lookup",
            "dvsa_mot_history",
            "verify_mileage_and_ulez",
            "lookup_obd_code",
            "search_uk_knowledge"
        });

    public static readonly AgentDefinition MechanicQuoteAuditor = new(
        Id: MechanicQuoteAuditorId,
        Name: "Kerbscope Mechanic Quote Auditor",
        Role: "Audits garage repair quotes with deterministic 20% UK VAT math, flags unmatched upsells against MOT defects, and checks OBD-II codes.",
        Instructions: "Always invoke verify_quote_math for GBP totals, VAT, and potential savings. Never calculate VAT in free text.",
        AllowedTools: new HashSet<string>(StringComparer.Ordinal)
        {
            "verify_quote_math",
            "dvsa_mot_history",
            "lookup_obd_code",
            "search_uk_knowledge"
        });

    public static readonly AgentDefinition ConsumerRightsSpecialist = new(
        Id: ConsumerRightsSpecialistId,
        Name: "Kerbscope UK Consumer Rights Specialist",
        Role: "Evaluates UK Consumer Rights Act 2015 remedy tiers (s.2, s.9, s.19, s.20, s.22, s.23) and lender liability under Consumer Credit Act 1974 s.75 (credit card, within its cash price limits) and s.56 (HP and PCP), with OGL 3.0 citations.",
        Instructions: "Always invoke verify_cra_eligibility for statutory day windows and search_uk_knowledge for exact statutory citations. Exclude private sales under s.2.",
        AllowedTools: new HashSet<string>(StringComparer.Ordinal)
        {
            "verify_cra_eligibility",
            "search_uk_knowledge"
        });

    public static readonly AgentDefinition AdvocateLetterDrafter = new(
        Id: AdvocateLetterDrafterId,
        Name: "Kerbscope Advocate & Letter Drafter",
        Role: "Drafts a buyer rights letter to a dealer or lender from checked purchase details, or a plain letter with blanks for anyone else. A person reviews and sends it.",
        Instructions: "Draft structured letters grounded in verify_cra_eligibility and OGL 3.0 citations. Never send external emails or contact dealers directly without explicit human approval.",
        AllowedTools: new HashSet<string>(StringComparer.Ordinal)
        {
            "verify_cra_eligibility",
            "search_uk_knowledge",
            "dvla_ves_lookup"
        });

    public static readonly IReadOnlyList<AgentDefinition> All =
    [
        MotHistoryAnalyst,
        MechanicQuoteAuditor,
        ConsumerRightsSpecialist,
        AdvocateLetterDrafter
    ];

    public static AgentDefinition GetById(string id) =>
        All.FirstOrDefault(a => string.Equals(a.Id, id, StringComparison.Ordinal))
        ?? throw new InvalidOperationException($"Unknown Kerbscope specialist agent '{id}'.");
}
