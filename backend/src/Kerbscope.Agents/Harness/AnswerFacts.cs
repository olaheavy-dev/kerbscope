using System.Globalization;
using System.Text.RegularExpressions;
using Kerbscope.Core.Models;
using Kerbscope.MCP;

namespace Kerbscope.Agents.Harness;

/// <summary>One checked fact: a fixed id, a sentence written by our code, and whether it must be shown.</summary>
/// <param name="Text">What the AI reads.</param>
public sealed record AnswerFact(string Id, string Text, bool AlwaysShow)
{
    /// <summary>Set when the fact is a passage of our sources.</summary>
    public GuidePassage? Guide { get; init; }

    /// <summary>What the person reads. The AI reads all of a passage, and the person first reads its short words.</summary>
    public string Shown => Guide?.Sentence ?? Text;
}

/// <summary>
/// Turns tool results into the sentences an answer is built from. The AI only chooses ids, so every
/// word a person reads comes from here or from a labelled source passage.
/// </summary>
public static partial class AnswerFacts
{
    private const string QuoteTotals = "quote.totals";
    private const string RightsWindow = "rights.window";
    private const string RightsLender = "rights.lender";
    public const string VehicleIdentity = "vehicle.identity";
    public const string VehicleMileage = "vehicle.mileage";
    public const string VehicleUlez = "vehicle.ulez";
    public const string MotLatest = "mot.latest";
    public const string MotProgression = "mot.progression";
    public const string MotDefects = "mot.defects";
    internal const string ObdCode = "obd.code";
    private const string SourcePrefix = "source.";
    internal const string FirstSource = SourcePrefix + "1";

    private const int MaxPassages = 2;
    private const int DefectLimit = 6;

    /// <summary>Every id there is, in the order warnings are shown.</summary>
    public static IReadOnlyList<string> AllIds { get; } = Array.AsReadOnly(
    [
        QuoteTotals,
        RightsWindow,
        RightsLender,
        VehicleIdentity,
        VehicleMileage,
        VehicleUlez,
        MotLatest,
        MotProgression,
        MotDefects,
        ObdCode,
        SourcePrefix + "1",
        SourcePrefix + "2"
    ]);

    /// <summary>True for a retrieved passage, which is never a checked result.</summary>
    internal static bool IsSource(string id) => id.StartsWith(SourcePrefix, StringComparison.Ordinal);

    /// <summary>Names the record. Only a record that is not live says so, because that is what a person must know.</summary>
    private static string Record(string service, string source) => source switch
    {
        "live-production" or "live" => service,
        "mock" => $"{service} (sample data)",
        "live-uat" => $"{service} (test data)",
        _ => $"{service} (source not known)"
    };

    public static AnswerFact FromQuote(QuoteMathReport report) => new(
        QuoteTotals,
        Invariant($"Subtotal £{report.SubtotalExVatGbp:F2} ex-VAT, VAT £{report.VatAmountGbp:F2}, Total £{report.TotalIncVatGbp:F2} inc-VAT (potential savings £{report.PotentialSavingsIncVatGbp:F2} inc-VAT on unmatched items)."),
        AlwaysShow: true);

    public static AnswerFact FromRights(CraEligibilityReport report) =>
        new(RightsWindow, $"{report.StatutoryCitation}: {report.Summary}", AlwaysShow: true);

    /// <summary>
    /// What paying this way means for a claim against a lender. Null for cash, and for a private sale,
    /// which the report marks by leaving the credit card state out.
    /// </summary>
    public static AnswerFact? FromLender(CraEligibilityReport report, PaymentMethod paymentMethod)
    {
        var text = (report.CreditCardLiability, paymentMethod) switch
        {
            (null, _) => null,
            (CreditCardLiability.Applies, _) =>
                "You paid by credit card and the cash price was over £100 and not more than £30,000, so the card provider can be jointly liable with the dealer for a breach of contract or misrepresentation (Consumer Credit Act 1974 s.75).",
            (CreditCardLiability.DependsOnPrice, _) =>
                "You paid by credit card. The card provider can be jointly liable with the dealer, but only if the cash price was over £100 and not more than £30,000 (Consumer Credit Act 1974 s.75).",
            (CreditCardLiability.OutsideLimits, _) =>
                "Section 75 of the Consumer Credit Act 1974 does not cover this purchase, because the cash price was not over £100 or was more than £30,000. The card provider may still be responsible for what the dealer told you before you bought the car (s.56), and you can ask it about a chargeback.",
            (_, PaymentMethod.HpFinance or PaymentMethod.PcpFinance) =>
                "On HP or PCP finance, what the dealer told you before you signed can count as said on the finance provider's behalf (Consumer Credit Act 1974 s.56). Check your agreement to see who supplied the vehicle.",
            _ => null
        };

        return text is null ? null : new AnswerFact(RightsLender, text, AlwaysShow: true);
    }

    public static AnswerFact FromVehicle(DvlaVehicleRecord vehicle, string source)
    {
        var name = JoinRecorded(" ", vehicle.YearOfManufacture?.ToString(CultureInfo.InvariantCulture), vehicle.Make, vehicle.Model);
        // The DVLA client writes "UNKNOWN" when DVLA sends no colour.
        var colour = string.IsNullOrWhiteSpace(vehicle.Colour) || string.Equals(vehicle.Colour, "Unknown", StringComparison.OrdinalIgnoreCase)
            ? null
            : $"colour {vehicle.Colour}";
        var details = JoinRecorded(", ", name, colour, vehicle.FuelType, vehicle.EuroStatus);
        var expiry = vehicle.MotExpiryDate is { } date ? Invariant($" (expires {date:yyyy-MM-dd})") : string.Empty;
        var taxedAndValid =
            string.Equals(vehicle.TaxStatus, "Taxed", StringComparison.OrdinalIgnoreCase) &&
            string.Equals(vehicle.MotStatus, "Valid", StringComparison.OrdinalIgnoreCase);

        return OneLine(new AnswerFact(
            VehicleIdentity,
            $"{Record("DVLA", source)}: {details}, tax status {vehicle.TaxStatus}, MOT status {vehicle.MotStatus}{expiry}.",
            AlwaysShow: !taxedAndValid));
    }

    /// <summary>
    /// A null <paramref name="readingsInHistory"/> means no MOT history was read. <paramref name="gap"/> is
    /// JevVerifiers.MileageGap: why the readings cannot be compared, or null when they can.
    /// </summary>
    public static IReadOnlyList<AnswerFact> FromMileage(
        MileageAndUlezReport report,
        int? readingsInHistory,
        string? gap,
        string vehicleSource,
        string motSource)
    {
        var usableReadings = readingsInHistory ?? 0;
        var readings = Count(usableReadings, "reading", "readings");
        var mileage = report.ClockingDetected
            ? report.ClockingFlags.Count > 0
                ? $"{string.Join(" ", report.ClockingFlags)} We compared {readings}."
                : $"the mileage went down between tests ({readings})."
            : gap is null
                ? $"the mileage did not go down between tests ({readings})."
                : $"{gap} ({readings}).";
        var sentence = readingsInHistory is null
            ? "Mileage could not be checked because no MOT history was available."
            : $"{Record("DVSA", motSource)} mileage check: {mileage}";

        AnswerFact[] built =
        [
            new AnswerFact(
                VehicleMileage,
                sentence,
                AlwaysShow: report.ClockingDetected || gap is not null || readingsInHistory is null),
            new AnswerFact(
                VehicleUlez,
                report.UlezStatus is UlezStatus.ProbablyCompliant or UlezStatus.ProbablyNotCompliant
                    ? $"ULEZ estimate, because {Record("DVLA", vehicleSource)} gives no emissions standard: {report.UlezReason}"
                    : $"{Record("DVLA", vehicleSource)} ULEZ check: {report.UlezReason}",
                AlwaysShow: !report.UlezCompliant)
        ];
        return [.. built.Select(OneLine)];
    }

    /// <summary>A null <paramref name="profile"/> means the history was not checked.</summary>
    public static IReadOnlyList<AnswerFact> FromMot(DvsaMotProfile? profile, string source)
    {
        if (profile is null)
        {
            return [new AnswerFact(MotLatest, "MOT history could not be checked.", AlwaysShow: true)];
        }

        // Some providers return no make or model for the history, so the sentence leaves the car out.
        var model = string.IsNullOrWhiteSpace(profile.Model) && !string.IsNullOrWhiteSpace(profile.Make)
            ? "Unknown model"
            : profile.Model;
        var name = JoinRecorded(" ", profile.Make, model);
        var car = name.Length == 0 ? $"{Record("DVSA", source)}: " : $"{Record("DVSA", source)}: {name}, ";
        // "Unknown" is the usual answer, so only a recall that is known goes into the answer.
        var hasRecall = profile.Recall is RecallStatus.Outstanding;
        var recall = hasRecall ? " It also shows a safety recall on this car that still needs fixing." : string.Empty;
        if (profile.Tests.Count == 0)
        {
            return [OneLine(new AnswerFact(MotLatest, $"{car}no MOT tests recorded.{recall}", AlwaysShow: true))];
        }

        var oldestFirst = OldestFirst(profile);
        var latest = oldestFirst[^1];
        var passed = IsPass(latest);
        var odometer = latest.OdometerAvailable ? Invariant($", {latest.OdometerMiles:N0} miles") : string.Empty;
        var expiry = latest.ExpiryDate is { } date ? Invariant($", expires {date:yyyy-MM-dd}") : string.Empty;
        var failedOn = passed ? FailsSinceEarlierPass(oldestFirst) : [];
        var failed = failedOn switch
        {
            [] => string.Empty,
            [var day] when day == latest.CompletedDate =>
                Invariant($" It failed its MOT on {day:yyyy-MM-dd}, then passed a retest that day."),
            _ => Invariant($" It failed its MOT on {ListDates(failedOn)}, then passed on {latest.CompletedDate:yyyy-MM-dd}.")
        };
        var tests = Count(oldestFirst.Length, "MOT test", "MOT tests");

        var facts = new List<AnswerFact>
        {
            new(
                MotLatest,
                Invariant($"{car}{tests}. Latest test: {latest.CompletedDate:yyyy-MM-dd}, {ResultInWords(latest.Result)}{odometer}{expiry}.{failed}{recall}"),
                AlwaysShow: !passed || failedOn.Length > 0 || hasRecall)
        };

        var readings = oldestFirst.Where(t => t.OdometerAvailable).ToArray();
        if (readings.Length >= 2)
        {
            var first = readings[0];
            var last = readings[^1];
            facts.Add(new AnswerFact(
                MotProgression,
                Invariant($"{Record("DVSA", source)} mileage progression: {first.OdometerMiles:N0} miles ({first.CompletedDate:yyyy-MM-dd}) to {last.OdometerMiles:N0} miles ({last.CompletedDate:yyyy-MM-dd})."),
                AlwaysShow: false));
        }

        facts.Add(DefectFact(oldestFirst.Reverse(), source));
        return [.. facts.Select(OneLine)];
    }

    /// <summary>
    /// A second guard for a sentence with a record's words in it. Records from DVLA and DVSA are cleaned as they come in,
    /// but the made-up cars and other providers do not pass that way.
    /// </summary>
    private static AnswerFact OneLine(AnswerFact fact) => fact with { Text = RecordText.Clean(fact.Text) };

    internal static MotTestRecord[] OldestFirst(DvsaMotProfile profile) =>
    [
        .. profile.Tests.OrderBy(t =>
            t.CompletedAtUtc ?? new DateTimeOffset(t.CompletedDate.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero))
    ];

    internal static bool IsPass(MotTestRecord test) => test.Result.ToUpperInvariant() is "PASS" or "PASSED";

    /// <summary>
    /// The days of the fails since the last pass on an earlier day than the latest test. failsBeforePass
    /// in faults.ts does the same for the car window: change both together.
    /// </summary>
    internal static DateOnly[] FailsSinceEarlierPass(MotTestRecord[] oldestFirst) =>
    [
        .. oldestFirst
            .Reverse()
            .TakeWhile(t => t.CompletedDate == oldestFirst[^1].CompletedDate || !IsPass(t))
            .Where(t => t.Result.ToUpperInvariant() is "FAIL" or "FAILED")
            .Select(t => t.CompletedDate)
            .Distinct()
            .Order()
    ];

    private static string ListDates(DateOnly[] dates)
    {
        var days = dates.Select(d => Invariant($"{d:yyyy-MM-dd}")).ToArray();
        return days.Length == 1 ? days[0] : $"{string.Join(", ", days[..^1])} and {days[^1]}";
    }

    /// <summary>The lookup of one fault code, if it ran, then each code in the question that was not looked up.</summary>
    public static AnswerFact FromObd(string? lookupSentence, params IReadOnlyList<string> notChecked) => new(
        ObdCode,
        JoinRecorded(" ", [lookupSentence, .. notChecked.Select(code => $"Fault code {code} was not checked.")]),
        AlwaysShow: true);

    public static IReadOnlyList<AnswerFact> FromPassages(IReadOnlyList<KnowledgeHitDto> passages) =>
    [
        .. passages.Take(MaxPassages).Select((p, i) => FromPassage(Invariant($"{SourcePrefix}{i + 1}"), p))
    ];

    private static AnswerFact FromPassage(string id, KnowledgeHitDto hit) =>
        // The AI only chooses, so it reads what search read, on one line. The end of a long rule would cost more on each call.
        new(id, $"{hit.SectionRef} [{hit.Citation.Licence}] ({hit.Title}): {hit.SearchText ?? hit.Content}", AlwaysShow: false)
        {
            Guide = GuidePassage.From(id, hit)
        };

    /// <summary>
    /// Every item more serious than a minor or an advisory is listed. Minor items and advisories only
    /// fill the space left up to the limit, newest first, and the answer says how many were left out.
    /// A fail and its retest on one day can both list an item. That is one item, not two.
    /// </summary>
    internal static (IReadOnlyList<(MotTestRecord Test, MotDefect Defect)> Shown, int LeftOut) PickDefects(IEnumerable<MotTestRecord> newestFirst)
    {
        var all = newestFirst
            .SelectMany(t => t.Defects
                .Where(d => d.Note is null)
                .GroupBy(d => (Words: ItemWords(d), Grade: Grade(d)))
                .SelectMany(g => g.Select((d, i) => (Test: t, Defect: d, Item: (t.CompletedDate, g.Key, TimeInTest: i)))))
            .DistinctBy(x => x.Item)
            .Select(x => (x.Test, x.Defect))
            .ToArray();
        var serious = all.Where(x => !IsMinor(x.Defect)).ToArray();
        var minor = all.Where(x => IsMinor(x.Defect)).ToArray();
        var shownMinor = minor.Take(Math.Max(0, DefectLimit - serious.Length)).ToArray();
        return ([.. serious, .. shownMinor], minor.Length - shownMinor.Length);
    }

    private static AnswerFact DefectFact(IEnumerable<MotTestRecord> newestFirst, string source)
    {
        var tests = newestFirst.ToArray();
        var (shown, leftOut) = PickDefects(tests);
        if (shown.Count == 0)
        {
            return new AnswerFact(MotDefects, $"{Record("DVSA", source)}: {NoDefects(tests)}.", AlwaysShow: false);
        }

        var items = shown.Select(x => Invariant($"{x.Test.CompletedDate:yyyy-MM-dd} ({SeverityInWords(x.Defect.Severity)}): {ItemWords(x.Defect)}"));
        var text = $"{Record("DVSA", source)}: Recorded MOT items: {string.Join("; ", items)}.";
        return new AnswerFact(MotDefects, leftOut > 0 ? $"{text} {LeftOutWords(leftOut)}" : text, AlwaysShow: true);
    }

    internal static string NoDefects(IEnumerable<MotTestRecord> tests) => tests.Any(t => t.Defects.Count > 0)
        ? "No MOT faults recorded, only notes from the tester"
        : "No MOT defects or advisories recorded";

    internal static string LeftOutWords(int leftOut) => leftOut == 1
        ? "1 more minor item or advisory is not shown."
        : Invariant($"{leftOut} more minor items or advisories are not shown.");

    /// <summary>The car window says "Not graded" too, for a record with no grade.</summary>
    internal static string Grade(MotDefect defect) =>
        SeverityInWords(RecordText.Clean(defect.Severity)) is { Length: > 0 } grade && grade != "unknown" ? grade : "not graded";

    /// <summary>The tester's own words, on one line.</summary>
    public static string ItemWords(MotDefect defect) => WithoutRuleNumber(RecordText.Clean(defect.Text)).TrimEnd('.', ' ');

    /// <summary>
    /// Leaves out the MOT manual's rule number, such as "(4.1.1 (a) (ii))". The page does the same in
    /// frontend/src/lib/vehicles/faults.ts: change both together.
    /// </summary>
    private static string WithoutRuleNumber(string text)
    {
        var match = RuleNumber().Match(text);
        return !match.Success || match.Index == 0 || (match.Groups["short"].Success && Measured().IsMatch(text))
            ? text
            : text[..match.Index];
    }

    [GeneratedRegex(@"\s*\((?:(?<short>\d+\.\d+)|\d+(?:\.\d+)+[a-ln-z]?(?:\s*\([a-z]+\))*)\)\s*\.?\s*$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex RuleNumber();

    /// <summary>"Tread low (2.5)" is a measurement, not rule 2.5.</summary>
    [GeneratedRegex(@"\b(?:tread|depth|pressure|mm)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Measured();

    internal static bool IsMinor(MotDefect defect) => defect.Severity.ToUpperInvariant() is "ADVISORY" or "MINOR";

    /// <summary>
    /// DVSA's severity labels in lower case. PRS is "Pass after Rectification at Station", a defect put
    /// right at the test station before the result was recorded:
    /// https://www.gov.uk/guidance/mot-testing-guide/abbreviations-and-definitions
    /// </summary>
    internal static string SeverityInWords(string severity) =>
        string.Equals(severity, "PRS", StringComparison.OrdinalIgnoreCase)
            ? "fixed at the test station"
            : severity.ToLowerInvariant();

    private static string ResultInWords(string result) => result.ToUpperInvariant() switch
    {
        "PASS" or "PASSED" => "passed",
        "FAIL" or "FAILED" => "failed",
        "UNKNOWN" => "result not recorded",
        _ => $"result recorded as {result}"
    };

    internal static string Count(int count, string one, string many) =>
        Invariant($"{count} {(count == 1 ? one : many)}");

    internal static string JoinRecorded(string separator, params string?[] values) =>
        string.Join(separator, values.Where(v => !string.IsNullOrWhiteSpace(v)));

    private static string Invariant(FormattableString text) => FormattableString.Invariant(text);
}
