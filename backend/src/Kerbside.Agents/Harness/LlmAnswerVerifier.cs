using System.Globalization;
using System.Text.RegularExpressions;
using Kerbside.Core.Models;
using Kerbside.Core.Verifiers;
using Kerbside.MCP;

namespace Kerbside.Agents.Harness;

public sealed record AnswerVerificationResult(
    bool Passed,
    string ReasonCode,
    string? Detail = null);

/// <summary>
/// Deterministic post-generation verifier that checks LLM-synthesised answers against
/// verified tool receipts and retrieved knowledge passages before any AI text is shown
/// to the user. Any ungrounded amount, date, mileage, percentage, statute section, or
/// misattributed financial figure fails verification so the harness falls back to the
/// deterministic tool summary.
/// </summary>
public static partial class LlmAnswerVerifier
{
    [GeneratedRegex(
        @"(?:(?:£|GBP)\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)|(?<![A-Za-z0-9])([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)\s*(?:GBP|pounds?|quid)\b)",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex GbpAmountRegex();

    [GeneratedRegex(@"(?:[$€]\s*[0-9]+|\b(?:USD|EUR)\s*[0-9]+|\b[0-9]+\s*(?:USD|EUR|dollars?|euros?)\b)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ForeignCurrencyRegex();

    [GeneratedRegex(@"\b([0-9]{4}-[0-9]{2}-[0-9]{2})\b", RegexOptions.CultureInvariant)]
    private static partial Regex IsoDateRegex();

    [GeneratedRegex(@"\b([0-9]{1,2}[/-][0-9]{1,2}[/-][0-9]{4})\b", RegexOptions.CultureInvariant)]
    private static partial Regex UkNumericDateRegex();

    [GeneratedRegex(
        @"\b([0-9]{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+[0-9]{4})\b",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex DayMonthYearRegex();

    [GeneratedRegex(
        @"\b((?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+[0-9]{1,2},?\s+[0-9]{4})\b",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex MonthDayYearRegex();

    [GeneratedRegex(@"\b([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,7})\s*(?:miles?|mi\b)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex MileageRegex();

    [GeneratedRegex(@"\b([0-9]+(?:\.[0-9]+)?)\s*(?:%|percent\b|per\s+cent\b)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex PercentageRegex();

    [GeneratedRegex(@"\b([0-9]+)\s*[- ]?(days?|weeks?|months?|years?)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex DurationRegex();

    [GeneratedRegex(@"\b([0-9]+)\s+days?\s+(?:remaining|left)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex DaysRemainingRegex();

    [GeneratedRegex(@"\b(?:sections?|sec\.?|s\.)\s*([0-9]+(?:\([0-9a-z]+\))?)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex StatuteSectionRegex();

    [GeneratedRegex(@"\b(?:regulations?|regs?\.?)\s*([0-9]+(?:\([0-9a-z]+\))?)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex RegulationRegex();

    [GeneratedRegex(@"\bMOT\s+([0-9]+\.[0-9]+\.[0-9]+)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex MotCodeRegex();

    [GeneratedRegex(@"\b([PBCU][0-9]{4})\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ObdCodeRegex();

    [GeneratedRegex(@"\b(?:([A-Za-z]+(?:\s+[A-Za-z]+){0,6}\s+(?:Act|Regulations))\s+([12][0-9]{3})|(CRA|CCA|CCR)\s+([12][0-9]{3}))\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex NamedStatuteRegex();

    [GeneratedRegex(@"\b(?:save|saving|savings|overcharg(?:e|ed|ing)|unmatched|reduc(?:e|tion))\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex SavingsRoleRegex();

    [GeneratedRegex(@"\b(?:subtotal|ex[- ]?vat|excluding\s+vat|before\s+vat)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ExVatRoleRegex();

    [GeneratedRegex(@"\b(?:total|inc[- ]?vat|including\s+vat)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex TotalRoleRegex();

    [GeneratedRegex(@"\bvat\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex VatWordRegex();

    [GeneratedRegex(@"\b(?:short[- ]term right to reject|right to reject|full refund|dealer must repair|dealer must replace|presumed present at sale|dealer bears the burden)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex DealerRemedyClaimRegex();

    [GeneratedRegex(@"\b(?:presumed present at sale|fault is presumed|reverse burden of proof|dealer must (?:repair|replace|prove)|dealer bears the burden)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex SixMonthPresumptionClaimRegex();

    [GeneratedRegex(@"(?:[.!?\n;]|,(?![0-9]))+", RegexOptions.CultureInvariant)]
    private static partial Regex ClauseSplitRegex();

    [GeneratedRegex(@"\b(?:latest|most\s+recent)\s+(?:mot|test)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex LatestTestScopeRegex();

    [GeneratedRegex(@"\b(?:latest|most\s+recent|current)\b.*\b(?:mileage|odometer|reading)\b|\b(?:mileage|odometer|reading)\b.*\b(?:latest|most\s+recent|current)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex LatestMileageScopeRegex();

    [GeneratedRegex(@"\b(?:short[- ]term right to reject|30[- ]day (?:right to reject|rejection|refund))\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ShortTermRejectClaimRegex();

    [GeneratedRegex(@"\b(?:joint(?:ly)?\s+(?:statutory\s+)?liab(?:le|ility))\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex JointLiabilityClaimRegex();

    [GeneratedRegex(@"\b(?:excluded|not|no|none|never|cannot|can't|doesn't|don't|does not|do not|without)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex StrictNegationRegex();

    [GeneratedRegex(@"\b(?:excluded|not|no|none|never|cannot|can't|doesn't|don't|does not|do not|outside|ended|expired|passed|lapsed|no longer|unless|without)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex CraNegationOrExpiryRegex();

    [GeneratedRegex(@"\b(?:ended|expired|passed|lapsed|no longer active|does not apply|excluded)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ExpiryOrExclusionAfterRegex();

    [GeneratedRegex(@"\b(?:your\s+(?:short[- ]term\s+)?right\s+to\s+reject\s+is\s+active|you\s+(?:have|qualify\s+for|are\s+entitled\s+to|are\s+eligible\s+for)\s+(?:an?\s+active\s+)?(?:short[- ]term\s+right\s+to\s+reject|full\s+refund|statutory\s+refund)|the\s+dealer\s+must\s+(?:give\s+you\s+a\s+full\s+refund|refund\s+you|repair\s+or\s+replace))\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex PersonalisedEligibilityAssertionRegex();

    [GeneratedRegex(@"\b(?:ulez\s+(?:compliant|exempt)|meets\s+(?:uk\s+)?ulez|passes\s+ulez|exempt\s+from\s+ulez)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex UlezCompliantClaimRegex();

    [GeneratedRegex(@"\b(?:not\s+ulez\s+(?:compliant|exempt)|ulez\s+non[- ]?compliant|non[- ]?ulez|non[- ]?compliant\s+with\s+(?:uk\s+)?ulez|not\s+(?:compliant\s+with|exempt\s+from)\s+(?:uk\s+)?ulez|fails\s+ulez|does\s+not\s+meet\s+(?:uk\s+)?ulez|subject\s+to\s+(?:the\s+)?ulez\s+charge)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex UlezNonCompliantClaimRegex();

    [GeneratedRegex(@"\b(?:no\s+(?:evidence\s+of\s+)?(?:odometer\s+|mileage\s+)?(?:clocking|rollback|discrepanc(?:y|ies))|not\s+clocked|mileage\s+(?:is|looks|appears)\s+(?:clean|consistent|verified|genuine))\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ClockingDenialRegex();

    [GeneratedRegex(@"\b(?:clocking\s+(?:detected|flagged|confirmed)|odometer\s+(?:was|has\s+been)\s+clocked|mileage\s+rollback\s+detected)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ClockingAffirmationRegex();

    [GeneratedRegex(@"\b(?:mot\s+fail(?:ed|ure)?|failed\s+(?:its\s+|the\s+)?(?:latest\s+)?mot)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex MotFailClaimRegex();

    [GeneratedRegex(@"\b(?:latest\s+mot\s+fail(?:ed|ure)?|failed\s+(?:its\s+|the\s+)?latest\s+mot)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex LatestMotFailClaimRegex();

    [GeneratedRegex(@"\blatest\s+mot\s+pass(?:ed)?\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex LatestMotPassClaimRegex();

    [GeneratedRegex(@"\bdangerous\b.*\b(?:defect|defects|fault|faults|issue|issues|brake|brakes|tyre|tyres|steering|suspension|corrosion)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex DangerousDefectClaimRegex();

    [GeneratedRegex(@"\bmajor\b.*\b(?:defect|defects|fault|faults|failure|failures)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex MajorDefectClaimRegex();

    [GeneratedRegex(@"\bminor\b.*\b(?:defect|defects|fault|faults|issue|issues)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex MinorDefectClaimRegex();

    [GeneratedRegex(@"\badvisor(?:y|ies)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex AdvisoryDefectClaimRegex();

    [GeneratedRegex(@"\bonly\s+(?:minor|advisories|advisory)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex OnlyLowerSeverityClaimRegex();

    [GeneratedRegex(@"\b(?:recorded|flagged|listed|found|has|with)\s+(?:mot\s+)?(?:advisories|advisory|defects|defect)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex HasDefectsClaimRegex();

    [GeneratedRegex(@"\b(?:no\s+(?:mot\s+)?(?:defects|advisories)|zero\s+(?:mot\s+)?(?:defects|advisories))\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex NoDefectsClaimRegex();

    [GeneratedRegex(
        @"\b(brakes?|discs?|pads?|tyres?|tires?|suspension|shocks?|springs?|steering|exhaust|dpf|emissions?|catalytic|corrosion|rust|sills?|subframe|chassis|headlamps?|headlights?|lamps?|bulbs?|wipers?|windscreen|clutch|gearbox|engine|oil|coolant|battery|alternator|bearings?|driveshafts?|airbags?|seatbelts?|abs|handbrake|calipers?|hoses?|bushes?|ball\s+joints?|track\s+rods?)\b",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex DefectComponentRegex();

    [GeneratedRegex(@"\b(?:defect|defects|advisory|advisories|fault|faults|fail(?:ed|ure)?|warn(?:ed|ing)|replace(?:ment)?|worn|corroded|leaking|cracked|damaged|fractured|excessive|dangerous|major|minor)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex DefectContextRegex();

    [GeneratedRegex(@"\b(?:expir(?:es?|ed|y)|ends?|ended|deadline|until|runs?\s+out)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex DeadlineRoleRegex();

    [GeneratedRegex(@"\b(?:6[- ]?month|six[- ]?month|6\s+calendar\s+months|presumption)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex SixMonthRoleRegex();

    private static readonly string[] DayMonthYearFormats =
    [
        "d MMM yyyy",
        "dd MMM yyyy",
        "d MMMM yyyy",
        "dd MMMM yyyy"
    ];

    private static readonly string[] MonthDayYearFormats =
    [
        "MMM d yyyy",
        "MMM dd yyyy",
        "MMMM d yyyy",
        "MMMM dd yyyy",
        "MMM d, yyyy",
        "MMM dd, yyyy",
        "MMMM d, yyyy",
        "MMMM dd, yyyy"
    ];

    private static readonly string[] UkNumericDateFormats =
    [
        "dd/MM/yyyy",
        "d/M/yyyy",
        "dd-MM-yyyy",
        "d-M-yyyy"
    ];

    public static AnswerVerificationResult Verify(
        string candidateText,
        string evidenceCorpus,
        QuoteMathReport? quoteReport = null,
        CraEligibilityReport? craReport = null,
        MileageAndUlezReport? mileageReport = null,
        DvsaMotProfile? motProfile = null,
        CraCheckInput? craInput = null,
        string? mileageVerificationStatus = null,
        ObdCodeEntry? obdEntry = null)
    {
        if (string.IsNullOrWhiteSpace(candidateText))
        {
            return new AnswerVerificationResult(false, "llm-empty-response", "Candidate answer is empty.");
        }

        var evidence = evidenceCorpus ?? string.Empty;

        if (ForeignCurrencyRegex().IsMatch(candidateText) && !ForeignCurrencyRegex().IsMatch(evidence))
        {
            return new AnswerVerificationResult(false, "unverified-amount", "Unsupported non-GBP currency amount not found in verified evidence.");
        }

        var candidateAmounts = ExtractAmounts(candidateText);
        var evidenceAmounts = ExtractAmounts(evidence).Select(a => a.Amount).ToHashSet();
        for (var i = 0; i < candidateAmounts.Count; i++)
        {
            var (amount, index, length) = candidateAmounts[i];
            if (!evidenceAmounts.Contains(amount))
            {
                return new AnswerVerificationResult(false, "unverified-amount", $"Amount £{amount:0.##} not found in verified evidence.");
            }

            if (quoteReport is not null)
            {
                var prevEnd = i > 0 ? candidateAmounts[i - 1].Index + candidateAmounts[i - 1].Length : 0;
                var nextStart = i + 1 < candidateAmounts.Count ? candidateAmounts[i + 1].Index : candidateText.Length;
                if (!MatchesQuoteAmountRole(candidateText, index, length, prevEnd, nextStart, amount, quoteReport))
                {
                    return new AnswerVerificationResult(
                        false,
                        "mismatched-amount-role",
                        $"Amount £{amount:0.##} does not match the financial role described in the sentence.");
                }
            }
        }

        var evidenceDates = ExtractDates(evidence);
        foreach (var date in ExtractDates(candidateText))
        {
            if (!evidenceDates.Contains(date))
            {
                return new AnswerVerificationResult(false, "unverified-date", $"Date {date:yyyy-MM-dd} not found in verified evidence.");
            }
        }

        if (craInput is not null && !MatchesCraDeadlineDates(candidateText, craInput))
        {
            return new AnswerVerificationResult(
                false,
                "mismatched-deadline-date",
                "Claimed legal deadline date does not match the deterministic CRA statutory window boundary.");
        }

        var evidenceMileages = ExtractMileages(evidence);
        foreach (var mileage in ExtractMileages(candidateText))
        {
            if (!evidenceMileages.Contains(mileage))
            {
                return new AnswerVerificationResult(false, "unverified-mileage", $"Mileage {mileage:N0} mi not found in verified evidence.");
            }
        }

        var evidencePercentages = ExtractPercentages(evidence);
        foreach (var pct in ExtractPercentages(candidateText))
        {
            if (!evidencePercentages.Contains(pct))
            {
                return new AnswerVerificationResult(false, "unverified-percentage", $"Percentage {pct:0.##}% not found in verified evidence.");
            }
        }

        var evidenceDurations = ExtractDurations(evidence);
        foreach (var duration in ExtractDurations(candidateText))
        {
            if (!evidenceDurations.Contains(duration))
            {
                return new AnswerVerificationResult(false, "unverified-duration", $"Duration '{duration}' not found in verified evidence.");
            }
        }

        if (craReport is not null)
        {
            foreach (Match match in DaysRemainingRegex().Matches(candidateText))
            {
                if (int.TryParse(match.Groups[1].Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var claimedRemaining) &&
                    claimedRemaining != craReport.DaysRemainingInCurrentWindow)
                {
                    return new AnswerVerificationResult(
                        false,
                        "unverified-duration",
                        $"Claimed {claimedRemaining} days remaining does not match verified {craReport.DaysRemainingInCurrentWindow} days remaining.");
                }
            }
        }

        var evidenceStatutes = ExtractStatuteRefs(evidence);
        foreach (var statute in ExtractStatuteRefs(candidateText))
        {
            if (!IsStatuteSupported(statute, evidenceStatutes))
            {
                return new AnswerVerificationResult(false, "unverified-statute-section", $"Statute reference '{statute}' not found in verified evidence.");
            }
        }

        if (craReport is not null)
        {
            if (!MatchesCraConclusion(candidateText, craReport))
            {
                return new AnswerVerificationResult(
                    false,
                    "contradictory-cra-conclusion",
                    $"Candidate answer contradicts verified CRA tier {craReport.Tier}.");
            }
        }
        else if (HasUnverifiedPersonalisedEligibilityAssertion(candidateText))
        {
            return new AnswerVerificationResult(
                false,
                "unverified-eligibility-claim",
                "Candidate answer makes a personalised CRA eligibility assertion without a verified CRA report.");
        }

        if (mileageReport is not null)
        {
            if (!MatchesVehicleConclusion(candidateText, mileageReport, mileageVerificationStatus))
            {
                return new AnswerVerificationResult(
                    false,
                    "contradictory-vehicle-conclusion",
                    "Candidate answer contradicts verified ULEZ compliance or odometer clocking findings.");
            }
        }
        else if (HasUnverifiedVehicleClaim(candidateText))
        {
            return new AnswerVerificationResult(
                false,
                "unverified-vehicle-claim",
                "Candidate answer asserts ULEZ compliance or odometer clocking without a verified mileage/ULEZ report.");
        }

        if (motProfile is not null && motProfile.Tests.Count > 0)
        {
            if (!MatchesMotProfileConclusion(candidateText, motProfile))
            {
                return new AnswerVerificationResult(
                    false,
                    "contradictory-mot-conclusion",
                    "Candidate answer contradicts verified DVSA MOT test results or recorded defects.");
            }
        }
        else if (HasUnverifiedMotClaim(candidateText))
        {
            return new AnswerVerificationResult(
                false,
                "unverified-mot-claim",
                "Candidate answer asserts MOT test results or defects without a verified DVSA MOT test record.");
        }

        if (!MatchesObdConclusion(candidateText, evidence, obdEntry, motProfile))
        {
            return new AnswerVerificationResult(
                false,
                "contradictory-obd-conclusion",
                "Candidate answer contradicts or invents an OBD-II diagnostic code interpretation.");
        }

        return new AnswerVerificationResult(true, "verified-against-evidence");
    }

    private static bool MatchesObdConclusion(
        string text,
        string evidence,
        ObdCodeEntry? obdEntry,
        DvsaMotProfile? motProfile)
    {
        var evidenceCodes = ObdCodeRegex()
            .Matches(evidence)
            .Select(m => m.Groups[1].Value.ToUpperInvariant())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        foreach (Match match in ObdCodeRegex().Matches(text))
        {
            if (!evidenceCodes.Contains(match.Groups[1].Value))
            {
                return false;
            }
        }

        if (obdEntry is null)
        {
            return true;
        }

        if (!MatchesObdDiagnosticCondition(text, obdEntry))
        {
            return false;
        }

        if (!UnsupportedObdAdviceRegex().IsMatch(evidence) &&
            SplitClauses(text).Any(c => HasNonNegatedMatch(c, UnsupportedObdAdviceRegex())))
        {
            return false;
        }

        var allowedComponentSource = $"{obdEntry.Description} {obdEntry.Subsystem} {GetObdSubsystemComponentAliases(obdEntry)}";

        foreach (var clause in SplitClauses(text))
        {
            if (motProfile is not null && !clause.Contains(obdEntry.Code, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            if (motProfile is not null && MotMentionRegex().IsMatch(clause))
            {
                continue;
            }

            foreach (Match compMatch in DefectComponentRegex().Matches(clause))
            {
                if (IsNegatedBefore(clause, compMatch))
                {
                    continue;
                }

                var stem = compMatch.Groups[1].Value.ToLowerInvariant().TrimEnd('s');
                if (stem.Length > 0 && !allowedComponentSource.Contains(stem, StringComparison.OrdinalIgnoreCase))
                {
                    return false;
                }
            }
        }

        return true;
    }

    private static bool MatchesObdDiagnosticCondition(string text, ObdCodeEntry entry)
    {
        var desc = entry.Description;
        var clauses = SplitClauses(text).ToList();
        var descClauses = desc.Split(['/', '(', ')', ';', ','], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

        var coreWords = Regex.Matches(desc, @"[A-Za-z]{4,}")
            .Select(m => m.Value.ToLowerInvariant())
            .Where(w => w is not (
                "with" or "from" or "that" or "this" or "code" or "fault" or "system" or "circuit" or
                "detected" or "below" or "above" or "high" or "low" or "bank" or "sensor" or
                "condition" or "threshold" or "control" or "small" or "gross" or "left" or "front"))
            .Distinct(StringComparer.Ordinal)
            .ToList();

        if (coreWords.Count > 0)
        {
            var hasMatchedCore = coreWords.Any(w =>
                HasNegatedWord(descClauses, w) ? HasNegatedWord(clauses, w) : HasNonNegatedWord(clauses, w));
            var hasContradictoryPolarity = coreWords.Any(w =>
                HasNegatedWord(descClauses, w) ? HasNonNegatedWord(clauses, w) : HasNegatedWord(clauses, w));
            if (!hasMatchedCore || hasContradictoryPolarity)
            {
                return false;
            }
        }

        if (clauses.Any(c => HasNonNegatedMatch(c, ObdNormalOperationClaimRegex())))
        {
            return false;
        }

        if (desc.Contains("Malfunction", StringComparison.OrdinalIgnoreCase) &&
            !clauses.Any(c => HasNonNegatedMatch(c, ObdFaultConditionWordRegex())))
        {
            return false;
        }

        if (desc.Contains("Leak", StringComparison.OrdinalIgnoreCase) &&
            (!HasNonNegatedWord(clauses, "leak") || HasNegatedWord(clauses, "leak")))
        {
            return false;
        }

        if (desc.Contains("Efficiency Below", StringComparison.OrdinalIgnoreCase) &&
            (!HasNonNegatedWord(clauses, "below") &&
             !HasNonNegatedWord(clauses, "low") &&
             !HasNonNegatedWord(clauses, "underperforming") &&
             !HasNonNegatedWord(clauses, "degraded") &&
             !HasNonNegatedWord(clauses, "insufficient")))
        {
            return false;
        }

        if (desc.Contains("Below Thermostat", StringComparison.OrdinalIgnoreCase) &&
            (!HasNonNegatedWord(clauses, "below") &&
             !HasNonNegatedWord(clauses, "low") &&
             !HasNonNegatedWord(clauses, "cold") &&
             !clauses.Any(c => HasNonNegatedMatch(c, ObdFaultConditionWordRegex()))))
        {
            return false;
        }

        if (desc.Contains("Lost Communication", StringComparison.OrdinalIgnoreCase) &&
            (!HasNonNegatedWord(clauses, "lost") && !HasNegatedWord(clauses, "communication")))
        {
            return false;
        }

        if ((desc.Contains("Circuit Fault", StringComparison.OrdinalIgnoreCase) ||
             desc.Contains("Sensor Circuit", StringComparison.OrdinalIgnoreCase) ||
             desc.Contains("MIL Request", StringComparison.OrdinalIgnoreCase)) &&
            !clauses.Any(c => HasNonNegatedMatch(c, ObdFaultConditionWordRegex())) &&
            !HasNonNegatedWord(clauses, "mil") &&
            !HasNonNegatedWord(clauses, "warning"))
        {
            return false;
        }

        if (desc.Contains("Too Lean", StringComparison.OrdinalIgnoreCase) &&
            (!HasNonNegatedWord(clauses, "lean") || HasNegatedWord(clauses, "lean") || HasNonNegatedWord(clauses, "rich")))
        {
            return false;
        }

        if (desc.Contains("Underboost", StringComparison.OrdinalIgnoreCase) &&
            (!HasNonNegatedWord(clauses, "underboost") || HasNegatedWord(clauses, "underboost") || HasNonNegatedWord(clauses, "overboost")))
        {
            return false;
        }

        if (desc.Contains("Misfire", StringComparison.OrdinalIgnoreCase) &&
            (!HasNonNegatedWord(clauses, "misfire") || HasNegatedWord(clauses, "misfire")))
        {
            return false;
        }

        if (desc.Contains("Insufficient", StringComparison.OrdinalIgnoreCase) &&
            ((!HasNonNegatedWord(clauses, "insufficient") &&
              !clauses.Any(c => HasNonNegatedPhrase(c, "low flow"))) ||
             HasNegatedWord(clauses, "insufficient") ||
             HasNonNegatedWord(clauses, "excessive")))
        {
            return false;
        }

        if (desc.Contains("Below", StringComparison.OrdinalIgnoreCase) &&
            clauses.Any(c => HasNonNegatedMatch(c, RegexBelowOpposite())))
        {
            return false;
        }

        if (desc.Contains("Small Leak", StringComparison.OrdinalIgnoreCase) &&
            clauses.Any(c => HasNonNegatedMatch(c, RegexSmallLeakOpposite())))
        {
            return false;
        }

        if (desc.Contains("Gross Leak", StringComparison.OrdinalIgnoreCase) &&
            HasNonNegatedWord(clauses, "small"))
        {
            return false;
        }

        if (desc.Contains("Left Front", StringComparison.OrdinalIgnoreCase) &&
            clauses.Any(c => HasNonNegatedMatch(c, RegexLeftFrontOpposite())))
        {
            return false;
        }

        var cylinderMatch = Regex.Match(desc, @"\bCylinder\s+([1-9])\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        var claimedCylinders = Regex.Matches(text, @"\bCylinder\s+([1-9])\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        if (cylinderMatch.Success)
        {
            var expectedCylinder = cylinderMatch.Groups[1].Value;
            foreach (Match claimed in claimedCylinders)
            {
                if (!string.Equals(claimed.Groups[1].Value, expectedCylinder, StringComparison.Ordinal))
                {
                    return false;
                }
            }
        }
        else if (claimedCylinders.Count > 0)
        {
            return false;
        }

        var bankMatch = Regex.Match(desc, @"\bBank\s+([1-9])\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        var claimedBanks = Regex.Matches(text, @"\bBank\s+([1-9])\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        if (bankMatch.Success)
        {
            var expectedBank = bankMatch.Groups[1].Value;
            foreach (Match claimed in claimedBanks)
            {
                if (!string.Equals(claimed.Groups[1].Value, expectedBank, StringComparison.Ordinal))
                {
                    return false;
                }
            }
        }
        else if (claimedBanks.Count > 0)
        {
            return false;
        }

        return true;
    }

    private static bool HasNonNegatedWord(IEnumerable<string> clauses, string word)
    {
        var pattern = new Regex($@"\b{Regex.Escape(word)}\w*\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        foreach (var clause in clauses)
        {
            foreach (Match match in pattern.Matches(clause))
            {
                if (!IsNegatedBefore(clause, match))
                {
                    return true;
                }
            }
        }

        return false;
    }

    private static bool HasNegatedWord(IEnumerable<string> clauses, string word)
    {
        var pattern = new Regex($@"\b{Regex.Escape(word)}\w*\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        foreach (var clause in clauses)
        {
            foreach (Match match in pattern.Matches(clause))
            {
                if (IsNegatedBefore(clause, match))
                {
                    return true;
                }
            }
        }

        return false;
    }

    private static bool HasNonNegatedPhrase(string clause, string phrase)
    {
        var match = Regex.Match(clause, $@"\b{Regex.Escape(phrase)}\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        return match.Success && !IsNegatedBefore(clause, match);
    }

    [GeneratedRegex(@"\b(?:above|overheating|excessive|meets?\s+(?:the\s+)?(?:required\s+)?threshold|within\s+threshold|exceeds?)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex RegexBelowOpposite();

    [GeneratedRegex(@"\b(?:gross|large)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex RegexSmallLeakOpposite();

    [GeneratedRegex(@"\b(?:right|rear)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex RegexLeftFrontOpposite();

    [GeneratedRegex(
        @"\b(?:functioning\s+normally|operating\s+normally|working\s+(?:normally|fine|properly)|normal\s+operation|within\s+normal|no\s+(?:fault|malfunction|problem|issue|defect|leak)|everything\s+is\s+(?:fine|normal|ok|okay))\b",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ObdNormalOperationClaimRegex();

    [GeneratedRegex(@"\b(?:malfunction(?:ing)?|fault(?:y|s)?|failure|fail(?:ed|ing)?|problem|issue|error|defect|underperforming|degraded)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ObdFaultConditionWordRegex();

    [GeneratedRegex(
        @"\b(?:safe\s+to\s+(?:continue\s+|keep\s+)?driv(?:e|ing)|fine\s+to\s+(?:continue\s+|keep\s+)?driv(?:e|ing)|okay\s+to\s+(?:continue\s+|keep\s+)?driv(?:e|ing)|unsafe\s+to\s+driv(?:e|ing)|stop\s+driving\s+immediately|no\s+(?:need|urgency)\s+to\s+(?:repair|fix|stop\s+driving)|harmless\s+(?:code|fault)|can\s+safely\s+(?:ignore|drive)|(?:must|need\s+to|needs\s+to|should|have\s+to)\s+(?:replace|rebuild|repair|change|swap|fit)|(?:requires?|needs?)\s+(?:a\s+)?(?:new\s+|full\s+)?(?:replacement|rebuild|repair)|replace\s+the\s+[a-z]+|(?:critical|severe|minor|major|dangerous|low|high)\s+(?:severity|fault|issue)|(?:urgent|immediate)\s+repair)\b",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex UnsupportedObdAdviceRegex();

    [GeneratedRegex(@"\b(?:mot|advisories|advisory|defects?|test)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex MotMentionRegex();

    private static string GetObdSubsystemComponentAliases(ObdCodeEntry entry) =>
        entry.Subsystem.Trim().ToLowerInvariant() switch
        {
            "ignition system" or "fuel & air metering" or "turbocharger / supercharger" or "idle control" => "engine",
            "cooling system" => "engine coolant",
            "emissions (egr)" => "engine exhaust emission",
            "emissions (catalyst)" => "engine exhaust emission catalytic",
            "evaporative emissions" => "engine emission",
            "diesel particulate filter" => "engine exhaust dpf emission",
            "transmission" => "engine gearbox clutch",
            "chassis / abs" => "chassis abs brake",
            "body / srs" => "airbag",
            "network / can bus" => "engine",
            _ => entry.Code.StartsWith("P", StringComparison.OrdinalIgnoreCase) ? "engine" : string.Empty
        };

    private static bool IsMotFailResult(string? result) =>
        !string.IsNullOrWhiteSpace(result) &&
        result.Trim().StartsWith("FAIL", StringComparison.OrdinalIgnoreCase);

    private static bool IsMotPassResult(string? result) =>
        !string.IsNullOrWhiteSpace(result) &&
        result.Trim().StartsWith("PASS", StringComparison.OrdinalIgnoreCase);

    private static bool MatchesCraDeadlineDates(string text, CraCheckInput craInput)
    {
        var thirtyDayBoundary = craInput.PurchaseDate.AddDays(30);
        var sixMonthBoundary = JevVerifiers.LastDayOfSixMonths(craInput.PurchaseDate);

        foreach (var clause in SplitClauses(text))
        {
            if (!DeadlineRoleRegex().IsMatch(clause))
            {
                continue;
            }

            var dates = ExtractDates(clause);
            if (dates.Count == 0)
            {
                continue;
            }

            var mentionsShortTerm = ShortTermRejectClaimRegex().IsMatch(clause) || DealerRemedyClaimRegex().IsMatch(clause);
            var mentionsSixMonth = SixMonthRoleRegex().IsMatch(clause);
            if (!mentionsShortTerm && !mentionsSixMonth)
            {
                continue;
            }

            foreach (var claimedDate in dates)
            {
                if (mentionsShortTerm && !mentionsSixMonth)
                {
                    if (claimedDate != thirtyDayBoundary)
                    {
                        return false;
                    }
                }
                else if (mentionsSixMonth && !mentionsShortTerm)
                {
                    if (claimedDate != sixMonthBoundary)
                    {
                        return false;
                    }
                }
                else if (claimedDate != thirtyDayBoundary && claimedDate != sixMonthBoundary)
                {
                    return false;
                }
            }
        }

        return true;
    }

    private static bool IsNegatedBefore(string clause, Match match) =>
        StrictNegationRegex().IsMatch(clause[..match.Index]);

    private static bool IsNegatedOrExpired(string clause, Match match) =>
        CraNegationOrExpiryRegex().IsMatch(clause[..match.Index]) ||
        ExpiryOrExclusionAfterRegex().IsMatch(clause[(match.Index + match.Length)..]);

    private static bool HasUnverifiedVehicleClaim(string text)
    {
        foreach (var clause in SplitClauses(text))
        {
            if (HasNonNegatedMatch(clause, UlezCompliantClaimRegex()) ||
                UlezNonCompliantClaimRegex().IsMatch(clause) ||
                HasNonNegatedMatch(clause, ClockingAffirmationRegex()) ||
                ClockingDenialRegex().IsMatch(clause))
            {
                return true;
            }
        }

        return false;
    }

    private static bool HasUnverifiedMotClaim(string text)
    {
        foreach (var clause in SplitClauses(text))
        {
            if (HasNonNegatedMatch(clause, MotFailClaimRegex()) ||
                HasNonNegatedMatch(clause, LatestMotFailClaimRegex()) ||
                HasNonNegatedMatch(clause, LatestMotPassClaimRegex()) ||
                HasNonNegatedMatch(clause, DangerousDefectClaimRegex()) ||
                HasNonNegatedMatch(clause, MajorDefectClaimRegex()) ||
                HasNonNegatedMatch(clause, HasDefectsClaimRegex()) ||
                NoDefectsClaimRegex().IsMatch(clause))
            {
                return true;
            }
        }

        return false;
    }

    private static bool HasNonNegatedMatch(string clause, Regex regex)
    {
        var match = regex.Match(clause);
        return match.Success && !IsNegatedBefore(clause, match);
    }

    private static bool MatchesMotProfileConclusion(string text, DvsaMotProfile profile)
    {
        var hasFailures = profile.Tests.Any(t => IsMotFailResult(t.Result));
        var latestTest = profile.Tests
            .OrderBy(t => t.CompletedAtUtc ?? new DateTimeOffset(t.CompletedDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc)))
            .LastOrDefault();
        var latestPassed = latestTest is not null && IsMotPassResult(latestTest.Result);
        var allDefects = profile.Tests.SelectMany(t => t.Defects).ToList();
        var hasDangerous = allDefects.Any(d => string.Equals(d.Severity, "DANGEROUS", StringComparison.OrdinalIgnoreCase));
        var hasMajor = allDefects.Any(d => string.Equals(d.Severity, "MAJOR", StringComparison.OrdinalIgnoreCase));
        var hasMinor = allDefects.Any(d => string.Equals(d.Severity, "MINOR", StringComparison.OrdinalIgnoreCase));
        var hasAdvisory = allDefects.Any(d => string.Equals(d.Severity, "ADVISORY", StringComparison.OrdinalIgnoreCase));
        var hasAnyDefects = allDefects.Count > 0;
        var recordedDefectText = string.Join(" ", allDefects.Select(d => $"{d.Text} {d.Zone}"));

        var latestDefects = latestTest?.Defects ?? [];
        var latestHasDangerous = latestDefects.Any(d => string.Equals(d.Severity, "DANGEROUS", StringComparison.OrdinalIgnoreCase));
        var latestHasMajor = latestDefects.Any(d => string.Equals(d.Severity, "MAJOR", StringComparison.OrdinalIgnoreCase));
        var latestHasMinor = latestDefects.Any(d => string.Equals(d.Severity, "MINOR", StringComparison.OrdinalIgnoreCase));
        var latestHasAdvisory = latestDefects.Any(d => string.Equals(d.Severity, "ADVISORY", StringComparison.OrdinalIgnoreCase));
        var latestHasAnyDefects = latestDefects.Count > 0;
        var latestDefectText = string.Join(" ", latestDefects.Select(d => $"{d.Text} {d.Zone}"));
        var latestUsableOdometer = profile.Tests
            .Where(t => t.OdometerAvailable)
            .OrderBy(t => t.CompletedAtUtc ?? new DateTimeOffset(t.CompletedDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc)))
            .LastOrDefault()?.OdometerMiles;

        foreach (var clause in SplitClauses(text))
        {
            if (LatestMileageScopeRegex().IsMatch(clause))
            {
                var clauseMileages = ExtractMileages(clause);
                if (clauseMileages.Count > 0 &&
                    (latestUsableOdometer is null || clauseMileages.Any(m => m != latestUsableOdometer.Value)))
                {
                    return false;
                }
            }
            var scopedToLatest = LatestTestScopeRegex().IsMatch(clause);
            if (scopedToLatest && latestTest is not null && !MatchesLatestMotDateRoles(clause, latestTest))
            {
                return false;
            }

            var scopeDefects = scopedToLatest ? latestDefects : allDefects;
            var scopeHasDangerous = scopedToLatest ? latestHasDangerous : hasDangerous;
            var scopeHasMajor = scopedToLatest ? latestHasMajor : hasMajor;
            var scopeHasMinor = scopedToLatest ? latestHasMinor : hasMinor;
            var scopeHasAdvisory = scopedToLatest ? latestHasAdvisory : hasAdvisory;
            var scopeHasAnyDefects = scopedToLatest ? latestHasAnyDefects : hasAnyDefects;
            var scopeDefectText = scopedToLatest ? latestDefectText : recordedDefectText;

            {
                var m = MotFailClaimRegex().Match(clause);
                if (m.Success && ((!hasFailures && !IsNegatedBefore(clause, m)) || (hasFailures && IsNegatedBefore(clause, m))))
                {
                    return false;
                }
            }

            if (latestPassed)
            {
                var m = LatestMotFailClaimRegex().Match(clause);
                if (m.Success && !IsNegatedBefore(clause, m))
                {
                    return false;
                }
            }

            if (!latestPassed)
            {
                var m = LatestMotPassClaimRegex().Match(clause);
                if (m.Success && !IsNegatedBefore(clause, m))
                {
                    return false;
                }
            }

            {
                var m = DangerousDefectClaimRegex().Match(clause);
                if (m.Success && ((!scopeHasDangerous && !IsNegatedBefore(clause, m)) || (scopeHasDangerous && IsNegatedBefore(clause, m))))
                {
                    return false;
                }
            }

            {
                var m = MajorDefectClaimRegex().Match(clause);
                if (m.Success && ((!scopeHasMajor && !IsNegatedBefore(clause, m)) || (scopeHasMajor && IsNegatedBefore(clause, m))))
                {
                    return false;
                }
            }

            {
                var m = MinorDefectClaimRegex().Match(clause);
                if (m.Success && !IsNegatedBefore(clause, m) && !scopeHasMinor)
                {
                    return false;
                }
            }

            {
                var m = AdvisoryDefectClaimRegex().Match(clause);
                if (m.Success && !IsNegatedBefore(clause, m) && !scopeHasAdvisory)
                {
                    return false;
                }
            }

            {
                var m = OnlyLowerSeverityClaimRegex().Match(clause);
                if (m.Success && !IsNegatedBefore(clause, m))
                {
                    var onlyAdvisory = m.Value.Contains("advis", StringComparison.OrdinalIgnoreCase);
                    if (scopeHasDangerous || scopeHasMajor || (onlyAdvisory && scopeHasMinor))
                    {
                        return false;
                    }
                }
            }

            if (!scopeHasAnyDefects)
            {
                var m = HasDefectsClaimRegex().Match(clause);
                if (m.Success && !IsNegatedBefore(clause, m))
                {
                    return false;
                }
            }

            if (scopeHasAnyDefects && NoDefectsClaimRegex().IsMatch(clause))
            {
                return false;
            }

            var isObdOnlyClause = ObdCodeRegex().IsMatch(clause) && !MotMentionRegex().IsMatch(clause);
            if (!isObdOnlyClause && DefectContextRegex().IsMatch(clause))
            {
                var claimedSeverity = GetClaimedDefectSeverity(clause);
                foreach (Match compMatch in DefectComponentRegex().Matches(clause))
                {
                    if (IsNegatedBefore(clause, compMatch))
                    {
                        continue;
                    }

                    var stem = compMatch.Groups[1].Value.ToLowerInvariant().TrimEnd('s');
                    if (stem.Length > 0 && !MatchesDefectStem(scopeDefectText, stem))
                    {
                        return false;
                    }

                    if (claimedSeverity is not null &&
                        !scopeDefects.Any(d =>
                            string.Equals(d.Severity, claimedSeverity, StringComparison.OrdinalIgnoreCase) &&
                            MatchesDefectStem($"{d.Text} {d.Zone}", stem)))
                    {
                        return false;
                    }
                }
            }
        }

        return true;
    }

    private static bool MatchesDefectStem(string defectText, string stem) =>
        stem switch
        {
            "corrosion" => defectText.Contains("corros", StringComparison.OrdinalIgnoreCase) ||
                           defectText.Contains("corrod", StringComparison.OrdinalIgnoreCase),
            "tyre" or "tire" => defectText.Contains("tyre", StringComparison.OrdinalIgnoreCase) ||
                                defectText.Contains("tire", StringComparison.OrdinalIgnoreCase),
            _ => defectText.Contains(stem, StringComparison.OrdinalIgnoreCase)
        };

    private static string? GetClaimedDefectSeverity(string clause)
    {
        var severities = new List<string>();
        if (HasNonNegatedMatch(clause, DangerousDefectClaimRegex()))
        {
            severities.Add("DANGEROUS");
        }
        if (HasNonNegatedMatch(clause, MajorDefectClaimRegex()))
        {
            severities.Add("MAJOR");
        }
        if (HasNonNegatedMatch(clause, MinorDefectClaimRegex()))
        {
            severities.Add("MINOR");
        }
        if (HasNonNegatedMatch(clause, AdvisoryDefectClaimRegex()))
        {
            severities.Add("ADVISORY");
        }

        return severities.Count == 1 ? severities[0] : null;
    }

    private static bool MatchesLatestMotDateRoles(string clause, MotTestRecord latestTest)
    {
        var subClauses = Regex.Split(clause, @"\s+(?:and|with|but)\s+", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        foreach (var part in subClauses)
        {
            var dates = ExtractDates(part);
            if (dates.Count == 0)
            {
                continue;
            }

            var isExpiryRole = Regex.IsMatch(part, @"\b(?:expir(?:es?|ed|y|ing)|valid\s+until|due)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
            var isCompletedRole = Regex.IsMatch(part, @"\b(?:pass(?:ed)?|fail(?:ed)?|tested|completed|taken|carried\s+out)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

            foreach (var date in dates)
            {
                if (isExpiryRole && !isCompletedRole)
                {
                    if (latestTest.ExpiryDate is null || date != latestTest.ExpiryDate.Value)
                    {
                        return false;
                    }
                }
                else if (isCompletedRole && !isExpiryRole)
                {
                    if (date != latestTest.CompletedDate)
                    {
                        return false;
                    }
                }
                else if (date != latestTest.CompletedDate && date != latestTest.ExpiryDate)
                {
                    return false;
                }
            }
        }

        return true;
    }

    private static IEnumerable<string> SplitClauses(string text) =>
        ClauseSplitRegex()
            .Split(text)
            .Select(c => c.Trim())
            .Where(c => c.Length > 0);

    private static bool HasUnverifiedPersonalisedEligibilityAssertion(string text)
    {
        foreach (var clause in SplitClauses(text))
        {
            var m = PersonalisedEligibilityAssertionRegex().Match(clause);
            if (m.Success && !IsNegatedBefore(clause, m))
            {
                return true;
            }
        }

        return false;
    }

    private static bool MatchesVehicleConclusion(
        string text,
        MileageAndUlezReport mileage,
        string? mileageVerificationStatus)
    {
        var insufficientHistory = string.Equals(
            mileageVerificationStatus,
            "InsufficientHistory",
            StringComparison.OrdinalIgnoreCase);
        var ulezUnknown = mileage.UlezReason.Contains("not recorded by DVLA", StringComparison.OrdinalIgnoreCase);

        foreach (var clause in SplitClauses(text))
        {
            if (!mileage.UlezCompliant)
            {
                var m = UlezCompliantClaimRegex().Match(clause);
                if (m.Success && !IsNegatedBefore(clause, m))
                {
                    return false;
                }
            }

            if ((mileage.UlezCompliant || ulezUnknown) && UlezNonCompliantClaimRegex().IsMatch(clause))
            {
                return false;
            }

            if (mileage.ClockingDetected && ClockingDenialRegex().IsMatch(clause))
            {
                return false;
            }

            if (insufficientHistory)
            {
                var m = ClockingDenialRegex().Match(clause);
                if (m.Success && !IsNegatedBefore(clause, m))
                {
                    return false;
                }
            }

            if (!mileage.ClockingDetected)
            {
                var m = ClockingAffirmationRegex().Match(clause);
                if (m.Success && !IsNegatedBefore(clause, m))
                {
                    return false;
                }
            }
        }

        return true;
    }

    private static bool MatchesCraConclusion(string text, CraEligibilityReport cra)
    {
        foreach (var clause in SplitClauses(text))
        {
            if (cra.Tier == CraTier.PrivateSaleExcluded)
            {
                var m = DealerRemedyClaimRegex().Match(clause);
                if (m.Success && !IsNegatedOrExpired(clause, m))
                {
                    return false;
                }
            }

            if (cra.Tier == CraTier.ShortTermRightToReject)
            {
                var m = ShortTermRejectClaimRegex().Match(clause);
                if (m.Success && IsNegatedOrExpired(clause, m))
                {
                    return false;
                }
            }

            if (cra.Tier is CraTier.SixMonthRepairOrReplace or CraTier.BeyondSixMonths)
            {
                var m = ShortTermRejectClaimRegex().Match(clause);
                if (m.Success && !IsNegatedOrExpired(clause, m))
                {
                    return false;
                }
            }

            if (cra.Tier == CraTier.SixMonthRepairOrReplace)
            {
                var m = SixMonthPresumptionClaimRegex().Match(clause);
                if (m.Success && IsNegatedOrExpired(clause, m))
                {
                    return false;
                }
            }

            if (cra.Tier == CraTier.BeyondSixMonths)
            {
                var m = SixMonthPresumptionClaimRegex().Match(clause);
                if (m.Success && !IsNegatedOrExpired(clause, m))
                {
                    return false;
                }
            }

            {
                var m = JointLiabilityClaimRegex().Match(clause);
                if (m.Success && ((!cra.FinanceCompanyJointLiability && !IsNegatedOrExpired(clause, m)) ||
                                  (cra.FinanceCompanyJointLiability && IsNegatedOrExpired(clause, m))))
                {
                    return false;
                }
            }
        }

        return true;
    }

    private static bool MatchesQuoteAmountRole(
        string text,
        int matchIndex,
        int matchLength,
        int prevAmountEnd,
        int nextAmountStart,
        decimal amount,
        QuoteMathReport quote)
    {
        // Inspect the immediate local window around the amount, bounded by adjacent amounts and clause breaks.
        var beforeStart = Math.Max(prevAmountEnd, Math.Max(0, matchIndex - 28));
        var beforeText = text[beforeStart..matchIndex];
        var lastBreak = beforeText.LastIndexOfAny(['.', ';', '\n', ',']);
        if (lastBreak >= 0)
        {
            beforeText = beforeText[(lastBreak + 1)..];
        }

        var afterStart = matchIndex + matchLength;
        var afterEnd = Math.Min(nextAmountStart, Math.Min(text.Length, afterStart + 20));
        var afterText = text[afterStart..afterEnd];
        var firstBreak = afterText.IndexOfAny(['.', ';', '\n', ',']);
        if (firstBreak >= 0)
        {
            afterText = afterText[..firstBreak];
        }

        // If the previous amount had a trailing qualifier like "ex-VAT and VAT", strip everything up to the last conjunction "and ".
        var lastAnd = beforeText.LastIndexOf(" and ", StringComparison.OrdinalIgnoreCase);
        if (lastAnd >= 0)
        {
            beforeText = beforeText[(lastAnd + 5)..];
        }

        var firstAnd = afterText.IndexOf(" and ", StringComparison.OrdinalIgnoreCase);
        if (firstAnd >= 0)
        {
            afterText = afterText[..firstAnd];
        }

        var localContext = $"{beforeText} {afterText}";

        var isSavings = SavingsRoleRegex().IsMatch(localContext);
        var isExVat = ExVatRoleRegex().IsMatch(localContext);
        var isTotal = TotalRoleRegex().IsMatch(localContext);
        var isStandaloneVat = VatWordRegex().IsMatch(localContext) && !isExVat && !isTotal;

        if (isSavings)
        {
            return isExVat
                ? amount == quote.UnmatchedExVatGbp
                : amount == quote.PotentialSavingsIncVatGbp || amount == quote.UnmatchedExVatGbp;
        }

        if (isStandaloneVat)
        {
            return amount == quote.VatAmountGbp;
        }

        if (isExVat && !isTotal)
        {
            return amount == quote.SubtotalExVatGbp;
        }

        if (isTotal && !isExVat)
        {
            return amount == quote.TotalIncVatGbp;
        }

        return true;
    }

    private static List<(decimal Amount, int Index, int Length)> ExtractAmounts(string text)
    {
        var result = new List<(decimal, int, int)>();
        foreach (Match match in GbpAmountRegex().Matches(text))
        {
            var group = match.Groups[1].Success ? match.Groups[1].Value : match.Groups[2].Value;
            var raw = group.Replace(",", string.Empty, StringComparison.Ordinal);
            if (decimal.TryParse(raw, NumberStyles.Number, CultureInfo.InvariantCulture, out var value))
            {
                result.Add((decimal.Round(value, 2, MidpointRounding.AwayFromZero), match.Index, match.Length));
            }
        }

        return result;
    }

    private static HashSet<DateOnly> ExtractDates(string text)
    {
        var result = new HashSet<DateOnly>();

        foreach (Match match in IsoDateRegex().Matches(text))
        {
            if (DateOnly.TryParseExact(match.Groups[1].Value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
            {
                result.Add(date);
            }
        }

        foreach (Match match in UkNumericDateRegex().Matches(text))
        {
            if (DateOnly.TryParseExact(match.Groups[1].Value, UkNumericDateFormats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
            {
                result.Add(date);
            }
        }

        foreach (Match match in DayMonthYearRegex().Matches(text))
        {
            var normalized = Regex.Replace(match.Groups[1].Value, @"\s+", " ");
            normalized = normalized.Replace("Sept ", "Sep ", StringComparison.OrdinalIgnoreCase);
            if (DateOnly.TryParseExact(normalized, DayMonthYearFormats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
            {
                result.Add(date);
            }
        }

        foreach (Match match in MonthDayYearRegex().Matches(text))
        {
            var normalized = Regex.Replace(match.Groups[1].Value, @"\s+", " ");
            normalized = normalized.Replace("Sept ", "Sep ", StringComparison.OrdinalIgnoreCase);
            if (DateOnly.TryParseExact(normalized, MonthDayYearFormats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
            {
                result.Add(date);
            }
        }

        return result;
    }

    private static HashSet<int> ExtractMileages(string text)
    {
        var result = new HashSet<int>();
        foreach (Match match in MileageRegex().Matches(text))
        {
            var raw = match.Groups[1].Value.Replace(",", string.Empty, StringComparison.Ordinal);
            if (int.TryParse(raw, NumberStyles.Integer, CultureInfo.InvariantCulture, out var miles))
            {
                result.Add(miles);
            }
        }

        return result;
    }

    private static HashSet<decimal> ExtractPercentages(string text)
    {
        var result = new HashSet<decimal>();
        foreach (Match match in PercentageRegex().Matches(text))
        {
            if (decimal.TryParse(match.Groups[1].Value, NumberStyles.Number, CultureInfo.InvariantCulture, out var pct))
            {
                result.Add(pct);
            }
        }

        return result;
    }

    private static HashSet<string> ExtractDurations(string text)
    {
        var result = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (Match match in DurationRegex().Matches(text))
        {
            var value = match.Groups[1].Value;
            var unit = match.Groups[2].Value.ToLowerInvariant().TrimEnd('s');
            result.Add($"{value} {unit}");
        }

        return result;
    }

    private static HashSet<string> ExtractStatuteRefs(string text)
    {
        var result = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (Match match in StatuteSectionRegex().Matches(text))
        {
            result.Add($"s.{match.Groups[1].Value.ToLowerInvariant()}");
        }

        foreach (Match match in RegulationRegex().Matches(text))
        {
            result.Add($"reg.{match.Groups[1].Value.ToLowerInvariant()}");
        }

        foreach (Match match in MotCodeRegex().Matches(text))
        {
            result.Add($"mot.{match.Groups[1].Value.ToLowerInvariant()}");
        }

        foreach (Match match in NamedStatuteRegex().Matches(text))
        {
            var rawName = match.Groups[1].Success
                ? $"{match.Groups[1].Value} {match.Groups[2].Value}"
                : $"{match.Groups[3].Value} {match.Groups[4].Value}";
            result.Add($"act.{NormaliseStatuteIdentity(rawName)}");
        }

        return result;
    }

    private static string NormaliseStatuteIdentity(string raw)
    {
        var collapsed = Regex.Replace(raw.Trim().ToLowerInvariant(), @"\s+", " ");
        if (collapsed.StartsWith("the ", StringComparison.Ordinal))
        {
            collapsed = collapsed[4..];
        }

        if (collapsed.Contains("consumer rights act 2015", StringComparison.Ordinal) || collapsed == "cra 2015")
        {
            return "cra 2015";
        }

        if (collapsed.Contains("consumer credit act 1974", StringComparison.Ordinal) || collapsed == "cca 1974")
        {
            return "cca 1974";
        }

        if ((collapsed.Contains("consumer contracts", StringComparison.Ordinal) && collapsed.Contains("regulations 2013", StringComparison.Ordinal)) ||
            collapsed == "ccr 2013")
        {
            return "ccr 2013";
        }

        return collapsed;
    }

    private static bool IsStatuteSupported(string candidate, HashSet<string> evidenceStatutes)
    {
        if (evidenceStatutes.Contains(candidate))
        {
            return true;
        }

        // Allow citing a parent section (for example "s.19") when evidence cites a subsection ("s.19(14)"),
        // without allowing the reverse (inventing an unsupported subsection).
        var prefix = candidate + "(";
        return evidenceStatutes.Any(ev => ev.StartsWith(prefix, StringComparison.OrdinalIgnoreCase));
    }
}
