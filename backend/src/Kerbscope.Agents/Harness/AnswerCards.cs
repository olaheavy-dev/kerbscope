using System.Globalization;
using System.Text.RegularExpressions;
using Kerbscope.Core.Models;
using static System.FormattableString;

namespace Kerbscope.Agents.Harness;

/// <summary>The car that an answer is about, as the records write it. The page puts the name in plain case.</summary>
public sealed record AnswerCar(string RegistrationNumber, int? YearOfManufacture, string Make, string Model);

/// <summary>One MOT item: the tester's own words, then its grade and dates when the title does not say them.</summary>
public sealed record AnswerItem(string Text, string? Note);

/// <summary>
/// One fact in plain words. <see cref="Tone"/> is one of <see cref="AnswerTones"/>. A line with no title is a sentence
/// that stands as it is, such as a passage from a source.
/// </summary>
public sealed record AnswerLine(string Id, string Tone, string? Title, string? Text, IReadOnlyList<AnswerItem> Items);

/// <summary>
/// The facts of an answer about a car, for the page to draw. It says what <see cref="AgentRunResult.Summary"/> says,
/// with dates in words, each fact once and each source once (#373). The AI still reads the summary's sentences.
/// </summary>
public sealed record AnswerCard(string? Intro, AnswerCar? Car, IReadOnlyList<AnswerLine> Lines, string? Sources);

/// <summary>The same names as AnswerTone in the page. Clear is only for "checked and good".</summary>
public static class AnswerTones
{
    public const string Clear = "clear";
    public const string Attention = "attention";
    public const string Warning = "warning";
    public const string Neutral = "neutral";
}

/// <summary>What the tools returned in one run. A null value was not read.</summary>
public sealed record AnswerRecords
{
    public DvlaVehicleRecord? Vehicle { get; init; }
    public string VehicleSource { get; init; } = string.Empty;
    public MileageAndUlezReport? Report { get; init; }
    public string ReportVehicleSource { get; init; } = string.Empty;
    public string ReportMotSource { get; init; } = string.Empty;
    public int? Readings { get; init; }
    public string? MileageGap { get; init; }
    public DvsaMotProfile? Profile { get; init; }
    public string MotSource { get; init; } = string.Empty;
}

/// <summary>
/// Writes the card. Every word is ours or a record's. Two facts share a line only when both are in the answer, because
/// the AI may leave out an ordinary fact.
/// </summary>
public static partial class AnswerCards
{
    /// <summary>
    /// Null when the answer is not about a car, or shows no fact. The page then shows the summary.
    /// </summary>
    /// <param name="shown">The facts of the answer, in its order.</param>
    /// <param name="intro">What the summary says before the facts, for a draft letter.</param>
    public static AnswerCard? Build(IReadOnlyList<AnswerFact> shown, AnswerRecords records, DateOnly today, string? intro = null)
    {
        if (shown.Count == 0 || (records.Vehicle is null && records.Report is null && records.Profile is null))
        {
            return null;
        }

        var writer = new Writer(records, today, shown.Select(f => f.Id).ToHashSet(StringComparer.Ordinal));
        var car = records.Vehicle is { } v
            ? new AnswerCar(RecordText.Clean(v.RegistrationNumber), v.YearOfManufacture, RecordText.Clean(v.Make), RecordText.Clean(v.Model))
            : null;
        return new AnswerCard(intro, car, [.. shown.SelectMany(writer.Lines)], writer.Sources());
    }

    private static string InWords(DateOnly date) => date.ToString("d MMMM yyyy", CultureInfo.InvariantCulture);

    /// <summary>Our own sentences from the verifiers write a date as 2026-03-14.</summary>
    private static string DatesInWords(string text) => RecordDate().Replace(
        text, m => InWords(DateOnly.ParseExact(m.Value, "yyyy-MM-dd", CultureInfo.InvariantCulture)));

    private static string Sentences(params string?[] sentences) => AnswerFacts.JoinRecorded(" ", sentences);

    private static string Capital(string text) => text.Length == 0 ? text : char.ToUpperInvariant(text[0]) + text[1..];

    private static bool Same(string? a, string b) => string.Equals(a?.Trim(), b, StringComparison.OrdinalIgnoreCase);

    [GeneratedRegex(@"\b\d{4}-\d{2}-\d{2}\b")]
    private static partial Regex RecordDate();

    private sealed class Writer(AnswerRecords records, DateOnly today, HashSet<string> shown)
    {
        private readonly MotTestRecord[] _tests = records.Profile is { } profile ? AnswerFacts.OldestFirst(profile) : [];

        private MotTestRecord? Latest => _tests.LastOrDefault();

        /// <summary>The readings stand on the line of the mileage check when both are shown.</summary>
        private bool JoinsReadings => Shows(AnswerFacts.VehicleMileage) && Shows(AnswerFacts.MotProgression);

        private bool JoinsTaxAndUlez =>
            Shows(AnswerFacts.VehicleIdentity) && Shows(AnswerFacts.VehicleUlez) &&
            records.Report?.UlezStatus == UlezStatus.Compliant &&
            Identity() is { Tone: AnswerTones.Clear };

        public IEnumerable<AnswerLine> Lines(AnswerFact fact) => fact.Id switch
        {
            AnswerFacts.VehicleIdentity when records.Vehicle is not null => JoinsTaxAndUlez ? TaxAndUlez(fact.Id) : [Identity()!],
            AnswerFacts.VehicleUlez when records.Report is not null => JoinsTaxAndUlez ? TaxAndUlez(fact.Id) : [Ulez()],
            AnswerFacts.VehicleMileage when records.Report is not null => [Mileage()],
            AnswerFacts.MotProgression => JoinsReadings
                ? []
                : [Line(fact.Id, AnswerTones.Neutral, "Mileage at the MOT tests", $"{string.Join(", and ", FirstAndLast())}.")],
            AnswerFacts.MotLatest => LatestTest(),
            AnswerFacts.MotDefects => [Items()],
            _ => [Line(fact.Id, AnswerTones.Neutral, null, fact.Text)]
        };

        /// <summary>Each source once. Only a record that is not live says so.</summary>
        public string? Sources()
        {
            var fromDvsa = Parts(
                (records.Profile is not null && (Shows(AnswerFacts.MotLatest) || Shows(AnswerFacts.MotDefects)), "MOT"),
                ((records.Readings is not null && Shows(AnswerFacts.VehicleMileage)) || Shows(AnswerFacts.MotProgression), "mileage"));
            var fromDvla = Parts(
                (records.Vehicle is not null, "car"),
                (Shows(AnswerFacts.VehicleIdentity), "tax"),
                (Shows(AnswerFacts.VehicleUlez), "emissions"));
            var motKind = Kind(records.Profile is null ? records.ReportMotSource : records.MotSource);
            var carKind = Kind(records.Vehicle is null ? records.ReportVehicleSource : records.VehicleSource);
            string?[] kinds = [.. fromDvsa is null ? (string?[])[] : [motKind], .. fromDvla is null ? (string?[])[] : [carKind]];
            var allAlike = kinds.Distinct().Count() == 1;

            return Sentences(
                fromDvsa is null ? null : $"{fromDvsa} from DVSA{Mark(motKind)}.",
                fromDvla is null ? null : $"{fromDvla} from DVLA{Mark(carKind)}.",
                kinds.Contains("sample data") ? "Sample data, not a real car." : null,
                kinds.Contains("test data") && allAlike ? "Test data, not a real record." : null) is { Length: > 0 } text ? text : null;

            // "Not known" always stands beside its own source. The others only when the two records differ.
            string Mark(string? kind) => kind is null || (allAlike && kind != "source not known") ? string.Empty : $" ({kind})";
        }

        private static string? Kind(string source) => source switch
        {
            "live-production" or "live" => null,
            "mock" => "sample data",
            "live-uat" => "test data",
            _ => "source not known"
        };

        private static string? Parts(params (bool Is, string Name)[] parts)
        {
            var names = parts.Where(p => p.Is).Select(p => p.Name).ToArray();
            return names.Length == 0
                ? null
                : Capital(names.Length == 1 ? names[0] : $"{string.Join(", ", names[..^1])} and {names[^1]}");
        }

        private bool Shows(string id) => shown.Contains(id);

        private static AnswerLine Line(string id, string tone, string? title, string? text, params AnswerItem[] items) =>
            new(id, tone, title, string.IsNullOrEmpty(text) ? null : text, items);

        private IEnumerable<AnswerLine> TaxAndUlez(string id)
        {
            // The line stands where the first of the two facts stands.
            var first = shown.First(s => s is AnswerFacts.VehicleIdentity or AnswerFacts.VehicleUlez);
            return id == first
                ? [Line(AnswerFacts.VehicleIdentity, AnswerTones.Clear, "Taxed, and meets the ULEZ standard", Sentences(Identity()!.Text, records.Report!.UlezReason))]
                : [];
        }

        private AnswerLine? Identity()
        {
            if (records.Vehicle is not { } vehicle)
            {
                return null;
            }

            var tax = RecordText.Clean(vehicle.TaxStatus);
            var (taxTone, title) = tax.ToUpperInvariant() switch
            {
                "TAXED" => (AnswerTones.Clear, "Taxed"),
                "SORN" => (AnswerTones.Attention, "Off the road (SORN)"),
                "UNTAXED" or "NOT TAXED FOR ON ROAD USE" => (AnswerTones.Attention, "Not taxed"),
                "" or "UNKNOWN" => (AnswerTones.Neutral, "Tax status not known"),
                _ => (AnswerTones.Neutral, $"DVLA gives the tax status as “{tax}”")
            };

            var status = RecordText.Clean(vehicle.MotStatus);
            var isValid = Same(status, "Valid");
            var isOver = isValid && vehicle.MotExpiryDate < today;
            // The line about the latest test gives this date too. After a pass, it also says that the MOT is valid.
            var isOnTestLine = Shows(AnswerFacts.MotLatest) && vehicle.MotExpiryDate is not null && Latest?.ExpiryDate == vehicle.MotExpiryDate;
            var givesDate = vehicle.MotExpiryDate is not null && !isOnTestLine;
            var date = vehicle.MotExpiryDate is { } day ? InWords(day) : string.Empty;
            var lastDay = givesDate ? $"DVLA gives its last day as {date}." : null;
            const string notValid = "DVLA says that the MOT is not valid";

            if (Same(status, "Not valid"))
            {
                var text = taxTone == AnswerTones.Clear
                    ? Sentences(lastDay, $"{title}.", Description())
                    : Sentences($"{notValid}.", lastDay, Description());
                return Line(AnswerFacts.VehicleIdentity, AnswerTones.Warning, taxTone == AnswerTones.Clear ? notValid : title, text);
            }

            var mot = status.ToUpperInvariant() switch
            {
                "VALID" when isOver => givesDate ? $"DVLA says that the MOT ran out on {date}." : null,
                "VALID" when givesDate => $"DVLA says that the MOT is valid until {date}.",
                "VALID" => isOnTestLine && AnswerFacts.IsPass(Latest!) ? null : "DVLA says that the MOT is valid.",
                "NO DETAILS HELD BY DVLA" => Sentences("DVLA has no details of an MOT.", lastDay),
                "" or "UNKNOWN" => Sentences("DVLA does not give the MOT status.", lastDay),
                _ => Sentences($"DVLA gives the MOT status as “{status}”.", lastDay)
            };
            // Green only when every fact on the line is good, and DVSA's last test does not say something else.
            var isGood = isValid && !isOver && (Latest is null || AnswerFacts.IsPass(Latest));
            var tone = taxTone == AnswerTones.Clear && !isGood ? AnswerTones.Neutral : taxTone;
            return Line(
                AnswerFacts.VehicleIdentity,
                tone,
                title,
                tone == AnswerTones.Clear ? Sentences(Description(), mot) : Sentences(mot, Description()));
        }

        /// <summary>"Silver, petrol, Euro 6." The Euro number is left out when the ULEZ line gives it.</summary>
        private string? Description()
        {
            var vehicle = records.Vehicle!;
            var colour = RecordText.Clean(vehicle.Colour).ToLowerInvariant();
            var fuel = RecordText.Clean(vehicle.FuelType).ToLowerInvariant();
            var euro = RecordText.Clean(vehicle.EuroStatus);
            euro = euro.StartsWith("Euro ", StringComparison.OrdinalIgnoreCase) ? $"Euro {euro[5..]}" : string.Empty;
            var isSaid = Shows(AnswerFacts.VehicleUlez) && records.Report?.UlezReason.Contains($"{euro} ", StringComparison.OrdinalIgnoreCase) == true;
            var words = AnswerFacts.JoinRecorded(
                ", ",
                colour == "unknown" ? null : colour,
                fuel switch { "unknown" => null, "electricity" => "electric", _ => fuel },
                isSaid ? null : euro);
            return words.Length == 0 ? null : $"{Capital(words)}.";
        }

        private AnswerLine Ulez()
        {
            var reason = records.Report!.UlezReason;
            var (tone, title, text) = records.Report.UlezStatus switch
            {
                UlezStatus.Compliant => (AnswerTones.Clear, "Meets the ULEZ standard", reason),
                UlezStatus.NotCompliant => (AnswerTones.Warning, "Does not meet the ULEZ standard", reason),
                UlezStatus.ProbablyCompliant or UlezStatus.ProbablyNotCompliant =>
                    (AnswerTones.Neutral, "ULEZ: an estimate", $"DVLA gives no emissions standard. {reason}"),
                _ => (AnswerTones.Neutral, "ULEZ not known", reason)
            };
            return Line(AnswerFacts.VehicleUlez, tone, title, RecordText.Clean(text));
        }

        private AnswerLine Mileage()
        {
            const string id = AnswerFacts.VehicleMileage;
            if (records.Readings is not { } readings)
            {
                return Line(id, AnswerTones.Neutral, "Mileage could not be checked because no MOT history was available", null);
            }

            var count = readings == 0 ? "No readings on record" : AnswerFacts.Count(readings, "reading", "readings");
            var report = records.Report!;
            if (report.ClockingDetected)
            {
                var drops = report.ClockingFlags.Select(f => DatesInWords(f).Replace("The mileage went down from ", "From ", StringComparison.Ordinal));
                var text = Sentences([.. drops, $"We compared {count}."]);
                return Line(id, AnswerTones.Warning, "The mileage went down between tests", Sentences(text, ReadingsNotIn(text)));
            }

            var both = JoinsReadings ? $"{string.Join(", and ", FirstAndLast())}." : null;
            return records.MileageGap is { } gap
                ? Line(id, AnswerTones.Neutral, Capital(gap), Sentences($"{count}.", both))
                : Line(id, AnswerTones.Clear, $"No mileage drop in {count}", both);
        }

        private MotTestRecord[] Read() => [.. _tests.Where(t => t.OdometerAvailable)];

        private string[] FirstAndLast() =>
            Read() is { Length: > 1 } read ? [Reading(read[0], " miles"), Reading(read[^1], " miles")] : [];

        private static string Reading(MotTestRecord test, string miles) =>
            Invariant($"{test.OdometerMiles:N0}{miles} on {InWords(test.CompletedDate)}");

        /// <summary>The first and the last reading, when the sentence about a drop does not give them.</summary>
        private string? ReadingsNotIn(string text)
        {
            if (!JoinsReadings || Read() is not { Length: > 1 } read)
            {
                return null;
            }

            return Sentences(Missing("first", read[0]), Missing("last", read[^1]));

            string? Missing(string which, MotTestRecord test) => text.Contains(Reading(test, string.Empty), StringComparison.Ordinal)
                ? null
                : Invariant($"The {which} reading is {test.OdometerMiles:N0} miles, on {InWords(test.CompletedDate)}.");
        }

        private IEnumerable<AnswerLine> LatestTest()
        {
            const string id = AnswerFacts.MotLatest;
            if (records.Profile?.Recall is RecallStatus.Outstanding)
            {
                yield return Line("mot.recall", AnswerTones.Warning, "DVSA's record shows a safety recall that still needs fixing", null);
            }

            if (Latest is not { } latest)
            {
                yield return Line(id, AnswerTones.Neutral, records.Profile is null ? "MOT history could not be checked" : "No MOT tests recorded", null);
                yield break;
            }

            var day = InWords(latest.CompletedDate);
            var result = RecordText.Clean(latest.Result);
            var passed = AnswerFacts.IsPass(latest);
            var failedOn = passed ? AnswerFacts.FailsSinceEarlierPass(_tests) : [];
            var isOver = latest.ExpiryDate < today;
            var isDoubted = isOver || Same(records.Vehicle?.MotStatus, "Not valid");
            var (tone, title) = result.ToUpperInvariant() switch
            {
                "PASS" or "PASSED" => (
                    failedOn.Length > 0 ? AnswerTones.Attention : isDoubted ? AnswerTones.Neutral : AnswerTones.Clear,
                    $"Passed the last MOT, on {day}"),
                "FAIL" or "FAILED" => (AnswerTones.Warning, $"Failed the last MOT, on {day}"),
                "" or "UNKNOWN" => (AnswerTones.Neutral, $"The last MOT, on {day}, has no result on record"),
                _ => (AnswerTones.Neutral, $"The last MOT, on {day}, has the result “{result}”")
            };
            var failed = failedOn switch
            {
                [] => null,
                [var only] when only == latest.CompletedDate => "It failed earlier that day, then passed a retest.",
                _ => $"Before that, it failed on {Days(failedOn)}."
            };
            var until = latest.ExpiryDate is { } date
                ? isOver ? $"It ran out on {InWords(date)}."
                : passed && !isDoubted ? $"Valid until {InWords(date)}."
                : $"DVSA gives its last day as {InWords(date)}."
                : null;
            var givesMiles = latest.OdometerAvailable && !Shows(AnswerFacts.MotProgression);

            yield return Line(id, tone, title, Sentences(
                failed,
                until,
                givesMiles ? Invariant($"{latest.OdometerMiles:N0} miles.") : null,
                $"{AnswerFacts.Count(_tests.Length, "test", "tests")} on record."));
        }

        private AnswerLine Items()
        {
            const string id = AnswerFacts.MotDefects;
            var newestFirst = _tests.Reverse().ToArray();
            var (picked, leftOut) = AnswerFacts.PickDefects(newestFirst);
            if (picked.Count == 0)
            {
                var isGood = Latest is { } last && AnswerFacts.IsPass(last) && !_tests.Any(t => t.Defects.Count > 0);
                return Line(id, isGood ? AnswerTones.Clear : AnswerTones.Neutral, AnswerFacts.NoDefects(newestFirst), null);
            }

            var groups = picked
                .GroupBy(x => AnswerFacts.ItemWords(x.Defect), StringComparer.Ordinal)
                .Select(g => (Words: g.Key, Records: g
                    .GroupBy(x => (Date: x.Test.CompletedDate, Grade: Grade(x.Defect)))
                    // A fail and its retest on one day can both list an item. That is one item, not two.
                    .Select(r => (r.Key.Date, r.Key.Grade, Times: r.GroupBy(x => x.Test, ReferenceEqualityComparer.Instance).Max(t => t.Count())))
                    .OrderBy(r => r.Date)
                    .ToArray()))
                .ToArray();
            var isSeriousNow = !AnswerFacts.IsPass(Latest!) && Latest!.Defects.Any(d => d.Note is null && !AnswerFacts.IsMinor(d) && !Same(d.Severity, "PRS"));
            var tone = isSeriousNow ? AnswerTones.Warning : AnswerTones.Attention;
            var newest = picked.Max(x => x.Test.CompletedDate);
            var isOneDay = leftOut == 0 && groups.All(g =>
                g.Records[^1].Date == newest && g.Records.All(r => r.Grade == g.Records[0].Grade));
            if (!isOneDay)
            {
                return Line(id, tone, "Recorded MOT items", leftOut > 0 ? AnswerFacts.LeftOutWords(leftOut) : null, [
                    .. groups.Select(g => new AnswerItem(
                        g.Words,
                        Capital(string.Join(", ", g.Records.Select(r => $"{r.Grade} on {OnDay(r.Date, r.Times)}"))) + "."))
                ]);
            }

            string[] grades = [.. groups.Select(g => g.Records[0].Grade).Distinct()];
            var counted = grades.Length == 1 ? Counted(grades[0]) : null;
            var (one, many) = counted ?? ("MOT item", "MOT items");
            // The same words can stand twice in one test, and each time counts.
            var count = groups.Sum(g => g.Records[^1].Times);
            var title = $"{AnswerFacts.Count(count, one, many)} on {InWords(newest)}";
            return Line(id, tone, title, null, [
                .. groups.Select(g => new AnswerItem(g.Words, Sentences(
                    counted is null ? $"{Capital(g.Records[0].Grade)}." : null,
                    g.Records[^1].Times == 1 ? null : $"Recorded {HowOften(g.Records[^1].Times)} in this test.",
                    g.Records.Length == 1 ? null : $"Also on {Listed(g.Records[..^1].Select(r => OnDay(r.Date, r.Times)))}.") is { Length: > 0 } note ? note : null))
            ]);
        }

        /// <summary>The car window says "Not graded" too, for a record with no grade.</summary>
        private static string Grade(MotDefect defect) =>
            AnswerFacts.SeverityInWords(RecordText.Clean(defect.Severity)) is { Length: > 0 } grade && grade != "unknown" ? grade : "not graded";

        /// <summary>The words of a title that name the grade. Null for any other grade, which then stands beside its item.</summary>
        private static (string One, string Many)? Counted(string grade) => grade switch
        {
            "advisory" => ("advisory", "advisories"),
            "minor" or "major" or "dangerous" => ($"{grade} fault", $"{grade} faults"),
            "fixed at the test station" => ("fault fixed at the test station", "faults fixed at the test station"),
            _ => null
        };

        private static string OnDay(DateOnly date, int times) =>
            times == 1 ? InWords(date) : $"{InWords(date)} ({HowOften(times)} in that test)";

        private static string HowOften(int times) => times == 2 ? "twice" : Invariant($"{times} times");

        private static string Days(DateOnly[] dates) => Listed(dates.Select(InWords));

        private static string Listed(IEnumerable<string> names)
        {
            string[] all = [.. names];
            return all.Length == 1 ? all[0] : $"{string.Join(", ", all[..^1])} and {all[^1]}";
        }
    }
}
