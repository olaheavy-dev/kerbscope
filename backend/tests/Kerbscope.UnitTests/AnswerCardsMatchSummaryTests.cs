using System.Globalization;
using System.Text.RegularExpressions;
using Kerbscope.Agents.Harness;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.UnitTests;

/// <summary>
/// The card says what the summary says (#373). Many made-up records, with every kind of grade, result, status, date and
/// source. The test reads the card back into facts, and compares them with the sentences of the summary.
/// </summary>
public sealed partial class AnswerCardsMatchSummaryTests
{
    private static readonly DateOnly Today = new(2026, 12, 29);

    private static readonly string[] Grades =
        ["ADVISORY", "advisory", "MINOR", "MAJOR", "DANGEROUS", "PRS", "FAIL", "UNKNOWN", "", "USER ENTERED", "NEW-TYPE 2"];

    [Fact]
    public void NoFactOfTheSummaryIsMissingFromTheCard()
    {
        var problems = new List<string>();
        var cards = 0;
        foreach (var records in EveryItem().Concat(EveryStatus()).Concat(EverySource()))
        {
            var facts = Facts(records);
            // All the facts, each one alone, and each one left out, as the AI may do.
            var choices = new[] { facts }
                .Concat(facts.Select(f => (IReadOnlyList<AnswerFact>)[f]))
                .Concat(facts.Select(f => (IReadOnlyList<AnswerFact>)[.. facts.Except([f])]))
                .Where(c => c.Count > 0);
            foreach (var shown in choices)
            {
                cards++;
                var card = AnswerCards.Build(shown, records, Today)!;
                var words = Words(card);
                problems.AddRange(Missing(shown, card, words).Select(p => $"{p}\n  summary: {string.Join("\n    ", shown.Select(f => f.Text))}\n  card: {words}"));
            }
        }

        Assert.True(cards > 5_000, $"Only {cards} cards.");
        Assert.True(problems.Count == 0, $"{problems.Count} facts are missing, such as:\n{string.Join('\n', problems.DistinctBy(p => p.Split('\n')[0]).Take(12))}");
    }

    private static IEnumerable<string> Missing(IReadOnlyList<AnswerFact> shown, AnswerCard card, string words)
    {
        foreach (var fact in shown)
        {
            var text = fact.Text;
            if (fact.Id == AnswerFacts.MotDefects)
            {
                var expected = SummaryItem().Matches(text)
                    .Select(m => $"{InWords(m.Groups["date"].Value)}: {Graded(m.Groups["grade"].Value)}: {m.Groups["words"].Value}")
                    .Order(StringComparer.Ordinal);
                var read = ItemsOf(card.Lines.Single(l => l.Id == AnswerFacts.MotDefects)).Order(StringComparer.Ordinal).ToArray();
                if (!expected.SequenceEqual(read))
                {
                    yield return $"MOT items: the card says [{string.Join("; ", read)}]";
                }
            }

            foreach (var figure in Figures(text).Where(f => !words.Contains(f, StringComparison.Ordinal)))
            {
                yield return $"{fact.Id}: {figure}";
            }

            foreach (var (isSaid, anyOf) in Statuses(fact).Where(s => s.IsSaid && !s.AnyOf.Any(w => words.Contains(w, StringComparison.OrdinalIgnoreCase))))
            {
                yield return $"{fact.Id}: {string.Join(" or ", anyOf)} ({isSaid})";
            }

            foreach (Match source in Source().Matches(text))
            {
                var service = source.Groups["service"].Value;
                var kind = source.Groups["kind"].Value;
                if (card.Sources?.Contains($"from {service}", StringComparison.Ordinal) != true ||
                    !card.Sources.Contains(kind, StringComparison.OrdinalIgnoreCase))
                {
                    yield return $"{fact.Id}: {source.Value}";
                }
            }
        }
    }

    /// <summary>What each status in a sentence of the summary may read as on the card.</summary>
    private static IEnumerable<(bool IsSaid, string[] AnyOf)> Statuses(AnswerFact fact)
    {
        bool Says(string words) => fact.Text.Contains(words, StringComparison.OrdinalIgnoreCase);
        return fact.Id switch
        {
            AnswerFacts.VehicleIdentity =>
            [
                (Says("tax status Taxed"), ["|Taxed", " Taxed."]),
                (Says("tax status SORN"), ["SORN"]),
                (Says("tax status Untaxed"), ["Not taxed"]),
                (Says("tax status Odd tax"), ["Odd tax"]),
                (Says("MOT status Valid"), ["MOT valid", "Valid until", "ran out on"]),
                (Says("MOT status Not valid"), ["DVLA says that the MOT is not valid"]),
                (Says("MOT status Unknown"), ["DVLA does not give the MOT status"]),
                (Says("MOT status No details"), ["DVLA has no details of an MOT"]),
                (Says("MOT status Odd mot"), ["Odd mot"])
            ],
            AnswerFacts.MotLatest =>
            [
                (Says(", passed"), ["Passed the last MOT"]),
                (Says(", failed"), ["Failed the last MOT"]),
                (Says("result not recorded"), ["has no result on record"]),
                (Says("result recorded as ABANDONED"), ["ABANDONED"]),
                (Says("It failed its MOT"), ["it failed"]),
                (Says("safety recall"), ["safety recall"])
            ],
            AnswerFacts.VehicleMileage =>
            [
                (Says("did not go down"), ["No mileage drop"]),
                (Says("mileage went down"), ["mileage went down"]),
                (Says("not enough"), ["not enough"])
            ],
            _ => []
        };
    }

    /// <summary>Reads the MOT items back from the card: one for each record, with its date, grade and words.</summary>
    private static IEnumerable<string> ItemsOf(AnswerLine line)
    {
        var title = Title().Match(line.Title!);
        var counted = 0;
        foreach (var (text, note) in line.Items)
        {
            if (!title.Success)
            {
                foreach (Match record in GradeOnDate().Matches(note!))
                {
                    foreach (var _ in Enumerable.Range(0, Times(record.Groups["times"].Value)))
                    {
                        yield return $"{record.Groups["date"].Value}: {Graded(record.Groups["grade"].Value)}: {text}";
                    }
                }

                continue;
            }

            var sentences = (note ?? string.Empty).Split(". ").Select(s => s.TrimEnd('.')).ToArray();
            var grade = title.Groups["what"].Value switch
            {
                "advisory" or "advisories" => "advisory",
                "minor fault" or "minor faults" => "minor",
                "major fault" or "major faults" => "major",
                "dangerous fault" or "dangerous faults" => "dangerous",
                "fault fixed at the test station" or "faults fixed at the test station" => "fixed at the test station",
                _ => sentences[0]
            };
            var times = sentences.Select(s => Recorded().Match(s)).Where(m => m.Success).Select(m => int.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture)).SingleOrDefault(1);
            counted += times;
            var days = Enumerable.Repeat(title.Groups["date"].Value, times).Concat(
                sentences.Where(s => s.StartsWith("Also on ", StringComparison.Ordinal))
                    .SelectMany(s => DayTimes().Matches(s))
                    .SelectMany(m => Enumerable.Repeat(m.Groups["date"].Value, Times(m.Groups["times"].Value))));
            foreach (var day in days)
            {
                yield return $"{day}: {Graded(grade)}: {text}";
            }
        }

        if (title.Success && counted != int.Parse(title.Groups["count"].Value, CultureInfo.InvariantCulture))
        {
            yield return $"the title counts {title.Groups["count"].Value}, not {counted}";
        }

        static int Times(string times) => times.Length == 0 ? 1 : int.Parse(times, CultureInfo.InvariantCulture);
    }

    /// <summary>No grade and "unknown" both read "not graded", as in the car window.</summary>
    private static string Graded(string grade) => grade.ToLowerInvariant() is "" or "unknown" ? "not graded" : grade.ToLowerInvariant();

    /// <summary>Each grade alone, and each two grades, in every way that they can meet.</summary>
    private static IEnumerable<AnswerRecords> EveryItem()
    {
        foreach (var one in Grades)
        {
            foreach (var other in Grades)
            {
                MotDefect a = new("Disc worn", one, "b"), b = new("Lamp out", other, "l"), again = new("Disc worn", other, "b");
                foreach (var result in (string[])["PASSED", "FAILED"])
                {
                    yield return Records(Test(2026, result, 9, a));
                    yield return Records(Test(2026, result, 9, a, b));
                    yield return Records(Test(2026, result, 9, a, again));
                    yield return Records(Test(2026, result, 9, a, a, b));
                    yield return Records(Test(2025, "PASSED", 5, again), Test(2026, result, 9, a));
                    yield return Records(Test(2024, "PASSED", 4, a, a), Test(2025, "PASSED", 5, again), Test(2026, result, 9, a, a));
                    yield return Records(Test(2025, "PASSED", 5, b), Test(2026, result, 9, a));
                    yield return Records(Test(2026, "FAILED", 8, a), Test(2026, result, 9, again));
                    yield return Records(Test(2026, result, 9, [a, .. Enumerable.Range(1, 7).Select(i => new MotDefect($"Item {(char)('a' + i)}", other, "b"))]));
                }
            }
        }
    }

    private static IEnumerable<AnswerRecords> EveryStatus()
    {
        DateOnly?[] dates = [null, new DateOnly(2027, 3, 13), new DateOnly(2027, 5, 1), new DateOnly(2026, 3, 1)];
        foreach (var tax in (string[])["Taxed", "SORN", "Untaxed", "Unknown", "Odd tax"])
        foreach (var mot in (string[])["Valid", "Not valid", "Unknown", "No details held by DVLA", "Odd mot"])
        foreach (var dvlaDate in dates)
        foreach (var dvsaDate in dates)
        foreach (var result in (string[])["PASSED", "FAILED", "UNKNOWN", "ABANDONED"])
        {
            var records = Records(Test(2025, "FAILED", 5), Test(2026, result, 9) with { ExpiryDate = dvsaDate });
            yield return records with
            {
                Vehicle = records.Vehicle! with { TaxStatus = tax, MotStatus = mot, MotExpiryDate = dvlaDate },
                Profile = records.Profile! with { Recall = dvsaDate is null ? RecallStatus.Outstanding : records.Profile.Recall }
            };
        }
    }

    private static IEnumerable<AnswerRecords> EverySource()
    {
        string[] kinds = ["live-production", "live-uat", "mock", "odd"];
        foreach (var dvla in kinds)
        foreach (var dvsa in kinds)
        foreach (var tests in (MotTestRecord[][])[[], [Test(2026, "PASSED", 9)], [Test(2025, "PASSED", 9), Test(2026, "PASSED", 5)]])
        {
            yield return Records(tests) with { VehicleSource = dvla, ReportVehicleSource = dvla, MotSource = dvsa, ReportMotSource = dvsa };
        }
    }

    private static string InWords(string date) =>
        DateOnly.ParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture).ToString("d MMMM yyyy", CultureInfo.InvariantCulture);

    private static IEnumerable<string> Figures(string text) =>
    [
        .. RawDate().Matches(text).Select(m => InWords(m.Value)),
        .. Number().Matches(RawDate().Replace(text, " ")).Select(m => m.Value).Where(figure => figure != "0")
    ];

    private static string Words(AnswerCard card) => string.Join('\n', [
        $"{card.Car!.YearOfManufacture}",
        .. card.Lines.Select(l => $"|{l.Title}| {l.Text} {string.Join("; ", l.Items.Select(i => $"{i.Text} ({i.Note})"))}"),
        card.Sources]);

    private static IReadOnlyList<AnswerFact> Facts(AnswerRecords records) => FactSelection.InOrder(
    [
        AnswerFacts.FromVehicle(records.Vehicle!, records.VehicleSource),
        .. AnswerFacts.FromMileage(records.Report!, records.Readings, records.MileageGap, records.ReportVehicleSource, records.ReportMotSource),
        .. AnswerFacts.FromMot(records.Profile, records.MotSource)
    ]);

    private static AnswerRecords Records(params MotTestRecord[] tests)
    {
        var vehicle = new DvlaVehicleRecord(
            "YP17 KRI", "FORD", "FIESTA", 2017, "SILVER", "PETROL", 998, 99, "EURO 6", "Taxed", "Valid", "hatchback",
            MotExpiryDate: new DateOnly(2027, 3, 13));
        return new AnswerRecords
        {
            Vehicle = vehicle,
            VehicleSource = "mock",
            Report = JevVerifiers.VerifyMileageAndUlez(tests, vehicle),
            ReportVehicleSource = "mock",
            ReportMotSource = "mock",
            Readings = tests.Count(t => t.OdometerAvailable),
            MileageGap = JevVerifiers.MileageGap(tests),
            Profile = new DvsaMotProfile("YP17KRI", "FORD", "FIESTA", tests),
            MotSource = "mock"
        };
    }

    private static MotTestRecord Test(int year, string result, int miles, params MotDefect[] defects) => new(
        $"T{year}{result}{miles}", new DateOnly(year, 3, 14), result, miles * 1_000, defects, new DateOnly(year + 1, 3, 13));

    [GeneratedRegex(@"(?<date>\d{4}-\d{2}-\d{2}) \((?<grade>[^)]*)\): (?<words>[^;.]+)")]
    private static partial Regex SummaryItem();

    [GeneratedRegex(@"^(?<count>\d+) (?<what>.+) on (?<date>\d+ \w+ \d{4})$")]
    private static partial Regex Title();

    [GeneratedRegex(@"(?:^|, )(?<grade>[^,]+?) on (?<date>\d+ \w+ \d{4})(?: \((?<times>\d+) times\))?")]
    private static partial Regex GradeOnDate();

    [GeneratedRegex(@"(?<date>\d+ \w+ \d{4})(?: \((?<times>\d+) times\))?")]
    private static partial Regex DayTimes();

    [GeneratedRegex(@"^Recorded (\d+) times$")]
    private static partial Regex Recorded();

    [GeneratedRegex(@"(?<service>DVSA|DVLA)(?: \((?<kind>sample data|test data|source not known)\))?")]
    private static partial Regex Source();

    [GeneratedRegex(@"\d{4}-\d{2}-\d{2}")]
    private static partial Regex RawDate();

    [GeneratedRegex(@"\d+(?:,\d{3})*(?:\.\d+)?")]
    private static partial Regex Number();
}
