using System.Globalization;
using Kerbside.Core.Models;

namespace Kerbside.Agents.Harness;

/// <summary>One checked fact: a fixed id, a sentence written by our code, and whether it must be shown.</summary>
public sealed record AnswerFact(string Id, string Text, bool AlwaysShow);

/// <summary>
/// Turns tool results into the sentences an answer is built from. The AI only chooses ids, so every
/// word a person reads comes from here or from a labelled source passage.
/// </summary>
public static class AnswerFacts
{
    private const string QuoteTotals = "quote.totals";
    private const string RightsWindow = "rights.window";
    private const string VehicleIdentity = "vehicle.identity";
    private const string VehicleMileage = "vehicle.mileage";
    private const string VehicleUlez = "vehicle.ulez";
    private const string MotLatest = "mot.latest";
    private const string MotProgression = "mot.progression";
    private const string MotDefects = "mot.defects";
    private const string ObdCode = "obd.code";
    private const string SourcePrefix = "source.";

    private const int MaxPassages = 2;
    private const int DefectLimit = 6;

    /// <summary>Every id there is, in the order warnings are shown.</summary>
    public static IReadOnlyList<string> AllIds { get; } = Array.AsReadOnly(
    [
        QuoteTotals,
        RightsWindow,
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

    public static AnswerFact FromQuote(QuoteMathReport report) => new(
        QuoteTotals,
        Invariant($"Subtotal £{report.SubtotalExVatGbp:F2} ex-VAT, VAT £{report.VatAmountGbp:F2}, Total £{report.TotalIncVatGbp:F2} inc-VAT (potential savings £{report.PotentialSavingsIncVatGbp:F2} inc-VAT on unmatched items)."),
        AlwaysShow: true);

    public static AnswerFact FromRights(CraEligibilityReport report) =>
        new(RightsWindow, $"{report.StatutoryCitation}: {report.Summary}", AlwaysShow: true);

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

        return new AnswerFact(
            VehicleIdentity,
            $"DVLA ({source}): {details}, tax status {vehicle.TaxStatus}, MOT status {vehicle.MotStatus}{expiry}.",
            AlwaysShow: !taxedAndValid);
    }

    /// <summary>A null <paramref name="readingsInHistory"/> means no MOT history was read.</summary>
    public static IReadOnlyList<AnswerFact> FromMileage(
        MileageAndUlezReport report,
        int? readingsInHistory,
        string vehicleSource,
        string motSource)
    {
        var usableReadings = readingsInHistory ?? 0;
        var readings = Count(usableReadings, "reading", "readings");
        var enough = usableReadings >= 2;
        var mileage = report.ClockingDetected
            ? $"the mileage went down between tests ({readings}). {string.Join(" ", report.ClockingFlags)}".TrimEnd()
            : enough
                ? $"the mileage did not go down between tests ({readings})."
                : $"there are not enough mileage readings to compare ({readings}).";
        var sentence = readingsInHistory is null
            ? "Mileage could not be checked because no MOT history was available."
            : $"DVSA ({motSource}) mileage check: {mileage}";

        return
        [
            new AnswerFact(
                VehicleMileage,
                sentence,
                AlwaysShow: report.ClockingDetected || !enough),
            new AnswerFact(
                VehicleUlez,
                $"DVLA ({vehicleSource}) ULEZ check: {report.UlezReason}",
                AlwaysShow: !report.UlezCompliant)
        ];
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
        var car = name.Length == 0 ? $"DVSA ({source}): " : $"DVSA ({source}): {name}, ";
        if (profile.Tests.Count == 0)
        {
            return [new AnswerFact(MotLatest, $"{car}no MOT tests recorded.", AlwaysShow: true)];
        }

        var oldestFirst = profile.Tests
            .OrderBy(t => t.CompletedAtUtc ?? new DateTimeOffset(t.CompletedDate.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero))
            .ToArray();
        var latest = oldestFirst[^1];
        var passed = latest.Result.ToUpperInvariant() is "PASS" or "PASSED";
        var odometer = latest.OdometerAvailable ? Invariant($", {latest.OdometerMiles:N0} mi") : string.Empty;
        var expiry = latest.ExpiryDate is { } date ? Invariant($", expires {date:yyyy-MM-dd}") : string.Empty;
        var tests = Count(oldestFirst.Length, "MOT test", "MOT tests");

        var facts = new List<AnswerFact>
        {
            new(
                MotLatest,
                Invariant($"{car}{tests}. Latest test: {latest.CompletedDate:yyyy-MM-dd}, {ResultInWords(latest.Result)}{odometer}{expiry}."),
                AlwaysShow: !passed)
        };

        var readings = oldestFirst.Where(t => t.OdometerAvailable).ToArray();
        if (readings.Length >= 2)
        {
            var first = readings[0];
            var last = readings[^1];
            facts.Add(new AnswerFact(
                MotProgression,
                Invariant($"DVSA ({source}) mileage progression: {first.OdometerMiles:N0} mi ({first.CompletedDate:yyyy-MM-dd}) to {last.OdometerMiles:N0} mi ({last.CompletedDate:yyyy-MM-dd})."),
                AlwaysShow: false));
        }

        facts.Add(DefectFact(oldestFirst.Reverse(), source));
        return facts;
    }

    /// <summary>The lookup of one fault code, if it ran, then each code in the question that was not looked up.</summary>
    public static AnswerFact FromObd(string? lookupSentence, params IReadOnlyList<string> notChecked) => new(
        ObdCode,
        JoinRecorded(" ", [lookupSentence, .. notChecked.Select(code => $"Fault code {code} was not checked.")]),
        AlwaysShow: true);

    public static IReadOnlyList<AnswerFact> FromPassages(
        IReadOnlyList<(string SectionRef, string Title, string Content, string CanonicalUrl, string Licence)> passages) =>
    [
        .. passages.Take(MaxPassages).Select((p, i) => new AnswerFact(
            Invariant($"{SourcePrefix}{i + 1}"),
            $"{p.SectionRef} [{p.Licence}] ({p.Title}): {p.Content}",
            AlwaysShow: false))
    ];

    /// <summary>
    /// Every item more serious than a minor or an advisory is listed. Minor items and advisories only
    /// fill the space left up to the limit, newest first, and the sentence says how many were left out.
    /// </summary>
    private static AnswerFact DefectFact(IEnumerable<MotTestRecord> newestFirst, string source)
    {
        var all = newestFirst.SelectMany(t => t.Defects.Select(d => (t.CompletedDate, Defect: d))).ToArray();
        if (all.Length == 0)
        {
            return new AnswerFact(MotDefects, $"DVSA ({source}): No MOT defects or advisories recorded.", AlwaysShow: false);
        }

        var serious = all.Where(x => !IsMinor(x.Defect)).ToArray();
        var minor = all.Where(x => IsMinor(x.Defect)).ToArray();
        var shownMinor = minor.Take(Math.Max(0, DefectLimit - serious.Length)).ToArray();

        var items = serious.Concat(shownMinor).Select(x => Invariant(
            $"{x.CompletedDate:yyyy-MM-dd} ({SeverityInWords(x.Defect.Severity)}): {x.Defect.Text.TrimEnd('.', ' ')}"));
        var text = $"DVSA ({source}): Recorded MOT items: {string.Join("; ", items)}.";

        var leftOut = minor.Length - shownMinor.Length;
        if (leftOut > 0)
        {
            text += leftOut == 1
                ? " 1 more minor item or advisory is not shown."
                : Invariant($" {leftOut} more minor items or advisories are not shown.");
        }

        return new AnswerFact(MotDefects, text, AlwaysShow: true);
    }

    private static bool IsMinor(MotDefect defect) => defect.Severity.ToUpperInvariant() is "ADVISORY" or "MINOR";

    /// <summary>
    /// DVSA's severity labels in lower case. PRS is "Pass after Rectification at Station", a defect put
    /// right at the test station before the result was recorded:
    /// https://www.gov.uk/guidance/mot-testing-guide/abbreviations-and-definitions
    /// </summary>
    private static string SeverityInWords(string severity) =>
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

    private static string Count(int count, string one, string many) =>
        Invariant($"{count} {(count == 1 ? one : many)}");

    private static string JoinRecorded(string separator, params string?[] values) =>
        string.Join(separator, values.Where(v => !string.IsNullOrWhiteSpace(v)));

    private static string Invariant(FormattableString text) => FormattableString.Invariant(text);
}
