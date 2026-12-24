using System.Globalization;
using System.Text.RegularExpressions;

namespace Kerbside.Agents.Harness;

public sealed record AnswerVerificationResult(
    bool Passed,
    string ReasonCode,
    string? Detail = null);

/// <summary>
/// Deterministic post-generation verifier that checks LLM-synthesised answers against
/// verified tool receipts and retrieved knowledge passages before any AI text is shown
/// to the user. Any ungrounded amount, date, mileage, percentage, or statute section
/// fails verification so the harness falls back to the deterministic tool summary.
/// </summary>
public static partial class LlmAnswerVerifier
{
    [GeneratedRegex(@"£\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)", RegexOptions.CultureInvariant)]
    private static partial Regex GbpAmountRegex();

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

    [GeneratedRegex(@"\b([0-9]+(?:\.[0-9]+)?)\s*%", RegexOptions.CultureInvariant)]
    private static partial Regex PercentageRegex();

    [GeneratedRegex(@"\b(?:sections?|sec\.?|s\.)\s*([0-9]+(?:\([0-9a-z]+\))?)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex StatuteSectionRegex();

    [GeneratedRegex(@"\b(?:regulations?|regs?\.?)\s*([0-9]+(?:\([0-9a-z]+\))?)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex RegulationRegex();

    [GeneratedRegex(@"\bMOT\s+([0-9]+\.[0-9]+\.[0-9]+)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex MotCodeRegex();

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

    public static AnswerVerificationResult Verify(string candidateText, string evidenceCorpus)
    {
        if (string.IsNullOrWhiteSpace(candidateText))
        {
            return new AnswerVerificationResult(false, "llm-empty-response", "Candidate answer is empty.");
        }

        var evidence = evidenceCorpus ?? string.Empty;

        var evidenceAmounts = ExtractAmounts(evidence);
        foreach (var amount in ExtractAmounts(candidateText))
        {
            if (!evidenceAmounts.Contains(amount))
            {
                return new AnswerVerificationResult(false, "unverified-amount", $"Amount £{amount:0.##} not found in verified evidence.");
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

        var evidenceStatutes = ExtractStatuteRefs(evidence);
        foreach (var statute in ExtractStatuteRefs(candidateText))
        {
            if (!IsStatuteSupported(statute, evidenceStatutes))
            {
                return new AnswerVerificationResult(false, "unverified-statute-section", $"Statute reference '{statute}' not found in verified evidence.");
            }
        }

        return new AnswerVerificationResult(true, "verified-against-evidence");
    }

    private static HashSet<decimal> ExtractAmounts(string text)
    {
        var result = new HashSet<decimal>();
        foreach (Match match in GbpAmountRegex().Matches(text))
        {
            var raw = match.Groups[1].Value.Replace(",", string.Empty, StringComparison.Ordinal);
            if (decimal.TryParse(raw, NumberStyles.Number, CultureInfo.InvariantCulture, out var value))
            {
                result.Add(decimal.Round(value, 2, MidpointRounding.AwayFromZero));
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

        return result;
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
