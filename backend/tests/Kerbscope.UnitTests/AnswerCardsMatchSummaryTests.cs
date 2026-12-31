using System.Globalization;
using System.Reflection;
using System.Text.RegularExpressions;
using Kerbscope.Agents.Harness;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;
using static System.FormattableString;

namespace Kerbscope.UnitTests;

/// <summary>
/// The card says what the records say, no less and no more, in the right colour (#373). For every fact that the harness
/// can make, <see cref="Expect"/> works out from the records alone which sentences the card must have. The test goes
/// through many made-up records, and through the choices that the AI can make.
/// A new fact, a new value in a sentence, or a new record fails until it has its own check here.
/// </summary>
public sealed partial class AnswerCardsMatchSummaryTests
{
    private static readonly DateOnly Today = new(2026, 12, 29);

    private static readonly string[] Grades =
        ["ADVISORY", "advisory", "MINOR", "MAJOR", "DANGEROUS", "PRS", "FAIL", "UNKNOWN", "", "NEW-TYPE 2"];

    [Fact]
    public void TheCardSaysWhatTheRecordsSay()
    {
        var problems = new Dictionary<string, string>();
        var seen = new HashSet<string>();
        var cards = 0;
        foreach (var (records, others) in EveryItem().Concat(EveryStatus()).Concat(EveryCar()).Concat(EveryMileage()).Concat(EverySource()).Concat(EveryOtherFact()))
        {
            IReadOnlyList<AnswerFact> facts = [.. Facts(records), .. others];
            seen.UnionWith(facts.Select(f => f.Id));
            foreach (var shown in Choices(facts))
            {
                cards++;
                var card = AnswerCards.Build(shown, records, Today)!;
                foreach (var problem in Compare(records, shown, card))
                {
                    problems.TryAdd(problem, $"{problem}\n  records: {string.Join("\n    ", shown.Select(f => f.Text))}\n  card: {string.Join("\n    ", card.Lines.Select(l => $"{l.Id}|{l.Tone}|{l.Title}|{l.Text}|{string.Join("; ", l.Items)}"))}\n    {card.Sources}");
                }
            }
        }

        Assert.True(problems.Count == 0, $"{problems.Count} differences, such as:\n{string.Join('\n', problems.Values.Take(8))}");
        Assert.Equal(AnswerFacts.AllIds.Order(), seen.Order());
        Assert.True(cards > 10_000, $"Only {cards} cards.");
    }

    /// <summary>A new kind of fact or record needs its own check above. Add it to these lists only with that check.</summary>
    [Fact]
    public void EveryMakerOfFactsAndEveryRecordIsKnownHere()
    {
        Assert.Equal(
            ["FromLender", "FromMileage", "FromMot", "FromObd", "FromPassages", "FromQuote", "FromRights", "FromVehicle"],
            typeof(AnswerFacts).GetMethods(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Static | BindingFlags.DeclaredOnly)
                .Where(m => m.ReturnType.IsAssignableTo(typeof(IEnumerable<AnswerFact>)) || m.ReturnType == typeof(AnswerFact))
                .Where(m => !m.IsPrivate)
                .Select(m => m.Name).Order());
        Assert.Equal(
            ["MileageGap", "MotSource", "Profile", "Readings", "Report", "ReportMotSource", "ReportVehicleSource", "Vehicle", "VehicleSource"],
            typeof(AnswerRecords).GetProperties().Select(p => p.Name).Order());
    }

    /// <summary>All the facts, each one alone, and each one left out.</summary>
    private static IEnumerable<IReadOnlyList<AnswerFact>> Choices(IReadOnlyList<AnswerFact> facts)
    {
        yield return facts;
        for (var i = 0; i < facts.Count && facts.Count > 1; i++)
        {
            yield return [facts[i]];
            yield return [.. facts.Take(i), .. facts.Skip(i + 1)];
        }
    }

    private static IEnumerable<string> Compare(AnswerRecords records, IReadOnlyList<AnswerFact> shown, AnswerCard card)
    {
        var ids = shown.Select(f => f.Id).ToHashSet();
        var vehicle = records.Vehicle!;
        if (card.Car != new AnswerCar(vehicle.RegistrationNumber, vehicle.YearOfManufacture, vehicle.Make, vehicle.Model))
        {
            yield return "the car's name";
        }

        // Each sentence of the card, with its colour. Two good facts can share a title.
        var said = card.Lines
            .SelectMany(l => Sentences(l.Title?.Replace("Taxed, and meets the ULEZ", "Taxed. Meets the ULEZ", StringComparison.Ordinal))
                .Concat(Sentences(l.Text)).Select(s => (l.Tone, Text: s)))
            .ToHashSet();
        var expected = new HashSet<(string Tone, string Text)>();
        foreach (var fact in shown)
        {
            if (!KnownSentence(fact))
            {
                yield return $"{fact.Id}: a sentence of the summary has something new in it";
            }

            if (Expect(fact, records, ids) is not { } facts)
            {
                yield return $"{fact.Id}: this test does not know this fact";
                continue;
            }

            expected.UnionWith(facts.SelectMany(f => f.Says.SelectMany(Sentences).Select(s => (f.Tone, s))));
            if (fact.Id == AnswerFacts.MotDefects && records.Profile is { } profile)
            {
                var read = ItemsOf(card.Lines.Single(l => l.Id == fact.Id)).Order(StringComparer.Ordinal).ToArray();
                if (!Items(profile).Lines.Order(StringComparer.Ordinal).SequenceEqual(read))
                {
                    yield return $"MOT items: {string.Join("; ", Items(profile).Lines)} IS NOT {string.Join("; ", read)}";
                }

                // The title is checked with the items.
                said.RemoveWhere(s => Title().IsMatch(s.Text) || s.Text == "Recorded MOT items");
                if (card.Lines.Single(l => l.Id == fact.Id).Tone != Items(profile).Tone)
                {
                    yield return $"MOT items: the colour is not {Items(profile).Tone}";
                }
            }
        }

        foreach (var (tone, text) in expected.Except(said))
        {
            yield return $"missing: {tone}: {text}";
        }

        foreach (var (tone, text) in said.Except(expected))
        {
            yield return $"not in the records: {tone}: {text}";
        }

        foreach (var problem in Sources(records, ids, card.Sources))
        {
            yield return problem;
        }
    }

    private static IEnumerable<string> Sentences(string? text) => (text ?? string.Empty).TrimEnd('.').Split(". ", StringSplitOptions.RemoveEmptyEntries);

    /// <summary>What the card must say for a fact, and in which colour. Null for a fact that this test does not know.</summary>
    private static (string Tone, string[] Says)[]? Expect(AnswerFact fact, AnswerRecords records, HashSet<string> ids) => fact.Id switch
    {
        AnswerFacts.VehicleIdentity => [Identity(records, ids)],
        AnswerFacts.VehicleUlez => [Ulez(records.Report!)],
        AnswerFacts.VehicleMileage => [Mileage(records, ids)],
        AnswerFacts.MotProgression => Progression(records, ids),
        AnswerFacts.MotLatest => [.. LatestTest(records, ids)],
        AnswerFacts.MotDefects => NoItems(records.Profile!),
        // The card gives these sentences as they are.
        "quote.totals" or "rights.window" or "rights.lender" or "obd.code" or "source.1" or "source.2" => [("neutral", [fact.Shown])],
        _ => null
    };

    private static (string, string[]) Identity(AnswerRecords records, HashSet<string> ids)
    {
        var vehicle = records.Vehicle!;
        var latest = Tests(records).LastOrDefault();
        var isPass = latest?.Result is "PASSED";
        var tax = vehicle.TaxStatus.ToUpperInvariant();
        var taxSays = tax switch
        {
            "TAXED" => "Taxed",
            "SORN" => "Off the road (SORN)",
            "UNTAXED" => "Not taxed",
            "UNKNOWN" or "" => "Tax status not known",
            _ => $"DVLA gives the tax status as “{vehicle.TaxStatus}”"
        };

        var date = vehicle.MotExpiryDate;
        var isOver = date < Today;
        // The line about the last test gives the same day.
        var isOnTestLine = ids.Contains(AnswerFacts.MotLatest) && date is not null && latest?.ExpiryDate == date;
        var lastDay = date is null || isOnTestLine ? string.Empty : $"DVLA gives its last day as {InWords(date.Value)}";
        string[] motSays = vehicle.MotStatus.ToUpperInvariant() switch
        {
            "VALID" when isOver => isOnTestLine ? [] : [$"DVLA gives the last day of the MOT as {InWords(date!.Value)}"],
            "VALID" when isOnTestLine && isPass => [],
            "VALID" when isOnTestLine || date is null => ["DVLA says that the MOT is valid"],
            "VALID" => [$"DVLA says that the MOT is valid until {InWords(date.Value)}"],
            "NOT VALID" => ["DVLA says that the MOT is not valid", lastDay],
            "NO DETAILS HELD BY DVLA" => ["DVLA has no details of an MOT", lastDay],
            "UNKNOWN" or "" => ["DVLA does not give the MOT status", lastDay],
            _ => [$"DVLA gives the MOT status as “{vehicle.MotStatus}”", lastDay]
        };

        var euro = Known(vehicle.EuroStatus).Replace("EURO", "Euro", StringComparison.Ordinal);
        var isInReason = euro.Length > 0 && ids.Contains(AnswerFacts.VehicleUlez) && records.Report!.UlezReason.Contains($"{euro} ", StringComparison.Ordinal);
        string[] looks = [Known(vehicle.Colour).ToLowerInvariant(), Known(vehicle.FuelType).ToLowerInvariant().Replace("electricity", "electric", StringComparison.Ordinal), isInReason ? string.Empty : euro];
        var look = string.Join(", ", looks.Where(l => l.Length > 0));

        var tone = vehicle.MotStatus.Equals("Not valid", StringComparison.OrdinalIgnoreCase) ? "warning"
            : tax is "SORN" or "UNTAXED" ? "attention"
            // Green needs every fact on the line to be good, and DVSA's last test must not say something else.
            : tax == "TAXED" && vehicle.MotStatus.Equals("Valid", StringComparison.OrdinalIgnoreCase) && !isOver && (latest is null || isPass) ? "clear"
            : "neutral";
        return (tone, [taxSays, .. motSays, look.Length == 0 ? look : char.ToUpperInvariant(look[0]) + look[1..]]);

        // DVLA's client writes "Unknown" for a value that DVLA does not send, so that is no fact.
        static string Known(string value) => value.Equals("Unknown", StringComparison.OrdinalIgnoreCase) ? string.Empty : value;
    }

    private static (string, string[]) Ulez(MileageAndUlezReport report) => report.UlezStatus switch
    {
        UlezStatus.Compliant => ("clear", ["Meets the ULEZ standard", report.UlezReason]),
        UlezStatus.NotCompliant => ("warning", ["Does not meet the ULEZ standard", report.UlezReason]),
        UlezStatus.Unknown => ("neutral", ["ULEZ not known", report.UlezReason]),
        UlezStatus.ProbablyCompliant or UlezStatus.ProbablyNotCompliant => ("neutral", ["ULEZ: an estimate", "DVLA gives no emissions standard", report.UlezReason]),
        _ => throw new InvalidOperationException($"This test does not know {report.UlezStatus}.")
    };

    private static (string, string[]) Mileage(AnswerRecords records, HashSet<string> ids)
    {
        if (records.Readings is not { } count)
        {
            return ("neutral", ["Mileage could not be checked because no MOT history was available"]);
        }

        var readings = count switch { 0 => "No readings on record", 1 => "1 reading", _ => Invariant($"{count} readings") };
        var read = Tests(records).Where(t => t.OdometerAvailable).ToArray();
        var drops = read.Zip(read.Skip(1)).Where(p => p.Second.OdometerMiles < p.First.OdometerMiles).ToArray();
        if (drops.Length == 0)
        {
            return records.MileageGap is { } gap
                ? ("neutral", [char.ToUpperInvariant(gap[0]) + gap[1..], readings])
                : ("clear", [$"No mileage drop in {readings}"]);
        }

        var joins = ids.Contains(AnswerFacts.MotProgression);
        return ("warning",
        [
            "The mileage went down between tests",
            .. drops.Select(p => Invariant($"From {p.First.OdometerMiles:N0} on {InWords(p.First.CompletedDate)} to {p.Second.OdometerMiles:N0} on {InWords(p.Second.CompletedDate)}")),
            $"We compared {readings}",
            joins && drops[0].First != read[0] ? Invariant($"The first reading is {read[0].OdometerMiles:N0} miles, on {InWords(read[0].CompletedDate)}") : string.Empty,
            joins && drops[^1].Second != read[^1] ? Invariant($"The last reading is {read[^1].OdometerMiles:N0} miles, on {InWords(read[^1].CompletedDate)}") : string.Empty
        ]);
    }

    private static (string, string[])[] Progression(AnswerRecords records, HashSet<string> ids)
    {
        var read = Tests(records).Where(t => t.OdometerAvailable).ToArray();
        var both = Invariant($"{read[0].OdometerMiles:N0} miles on {InWords(read[0].CompletedDate)}, and {read[^1].OdometerMiles:N0} miles on {InWords(read[^1].CompletedDate)}");
        if (!ids.Contains(AnswerFacts.VehicleMileage))
        {
            return [("neutral", ["Mileage at the MOT tests", both])];
        }

        // On the line of the mileage check. After a drop, that line gives the readings.
        return records.Report!.ClockingDetected ? [] : [(records.MileageGap is null ? "clear" : "neutral", [both])];
    }

    private static IEnumerable<(string, string[])> LatestTest(AnswerRecords records, HashSet<string> ids)
    {
        if (records.Profile is null)
        {
            yield return ("neutral", ["MOT history could not be checked"]);
            yield break;
        }

        if (records.Profile.Recall == RecallStatus.Outstanding)
        {
            yield return ("warning", ["DVSA's record shows a safety recall that still needs fixing"]);
        }

        var tests = Tests(records);
        if (tests.Length == 0)
        {
            yield return ("neutral", ["No MOT tests recorded"]);
            yield break;
        }

        var latest = tests[^1];
        var isPass = latest.Result == "PASSED";
        var day = InWords(latest.CompletedDate);
        var isOver = latest.ExpiryDate < Today;
        var isNotValid = records.Vehicle!.MotStatus == "Not valid";
        // The made-up records have no pass between a fail and the last test.
        var fails = isPass ? tests.Where(t => t.Result == "FAILED").Select(t => t.CompletedDate).Distinct().ToArray() : [];
        var title = latest.Result switch
        {
            "PASSED" => $"Passed the last MOT, on {day}",
            "FAILED" => $"Failed the last MOT, on {day}",
            "UNKNOWN" => $"The last MOT, on {day}, has no result on record",
            _ => $"The last MOT, on {day}, has the result “{latest.Result}”"
        };
        var tone = latest.Result == "FAILED" ? "warning"
            : fails.Length > 0 ? "attention"
            : isPass && !isOver && !isNotValid ? "clear"
            : "neutral";
        yield return (tone,
        [
            title,
            fails.Length == 0 ? string.Empty
                : fails is [var only] && only == latest.CompletedDate ? "It failed earlier that day, then passed a retest"
                : $"Before that, it failed on {string.Join(" and ", fails.Select(InWords))}",
            latest.ExpiryDate is not { } last ? string.Empty
                : isOver ? $"It ran out on {InWords(last)}"
                : isPass && !isNotValid ? $"Valid until {InWords(last)}"
                : $"DVSA gives its last day as {InWords(last)}",
            latest.OdometerAvailable && !ids.Contains(AnswerFacts.MotProgression) ? Invariant($"{latest.OdometerMiles:N0} miles") : string.Empty,
            tests.Length == 1 ? "1 test on record" : Invariant($"{tests.Length} tests on record")
        ]);
    }

    /// <summary>The sentences beside the items: that there are none, or how many are not in the list.</summary>
    private static (string, string[])[] NoItems(DvsaMotProfile profile)
    {
        var (lines, leftOut, tone) = Items(profile);
        return lines.Length > 0
            ? leftOut == 0 ? [] : [(tone, [leftOut == 1 ? "1 more minor item or advisory is not shown" : Invariant($"{leftOut} more minor items or advisories are not shown")])]
            : [(tone, [profile.Tests.Any(t => t.Defects.Count > 0) ? "No MOT faults recorded, only notes from the tester" : "No MOT defects or advisories recorded"])];
    }

    /// <summary>
    /// "14 March 2026: advisory: Disc worn", once for each time in one test. The same words in a fail and in its retest
    /// on that day are one item.
    /// </summary>
    private static (string[] Lines, int LeftOut, string Tone) Items(DvsaMotProfile profile)
    {
        var tests = profile.Tests.OrderBy(t => t.CompletedDate).ToArray();
        var all = tests.Reverse().SelectMany(t => t.Defects.Where(d => d.Note is null).Select(d => (Test: t, d.Text, Grade: Graded(d.Severity))))
            .GroupBy(x => (x.Test.CompletedDate, x.Text, x.Grade))
            .SelectMany(g => g.Take(g.GroupBy(x => x.Test.TestNumber).Max(t => t.Count())))
            .ToArray();
        var serious = all.Where(x => x.Grade is not ("advisory" or "minor")).ToArray();
        var minor = all.Where(x => x.Grade is "advisory" or "minor").ToArray();
        var listed = serious.Concat(minor.Take(Math.Max(0, 6 - serious.Length))).ToArray();
        var lines = listed
            .Select(x => $"{InWords(x.Test.CompletedDate)}: {x.Grade}: {x.Text}")
            .ToArray();
        var latest = tests.LastOrDefault();
        var isPass = latest?.Result == "PASSED";
        var tone = listed.Length == 0
            ? isPass && tests.All(t => t.Defects.Count == 0) ? "clear" : "neutral"
            : !isPass && latest!.Defects.Any(d => d.Note is null && Graded(d.Severity) is not ("advisory" or "minor" or "fixed at the test station")) ? "warning"
            : "attention";
        return (lines, serious.Length + minor.Length - listed.Length, tone);
    }

    /// <summary>Reads the MOT items back from the card, in the form of <see cref="Items"/>.</summary>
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
                        yield return $"{record.Groups["date"].Value}: {record.Groups["grade"].Value.ToLowerInvariant()}: {text}";
                    }
                }

                continue;
            }

            var sentences = Sentences(note).ToArray();
            var grade = title.Groups["what"].Value switch
            {
                "advisory" or "advisories" => "advisory",
                "minor fault" or "minor faults" => "minor",
                "major fault" or "major faults" => "major",
                "dangerous fault" or "dangerous faults" => "dangerous",
                "fault fixed at the test station" or "faults fixed at the test station" => "fixed at the test station",
                _ => sentences.FirstOrDefault("no grade").ToLowerInvariant()
            };
            var times = sentences.Select(s => Recorded().Match(s)).Where(m => m.Success).Select(m => Times(m.Groups["times"].Value)).SingleOrDefault(1);
            counted += times;
            var days = Enumerable.Repeat(title.Groups["date"].Value, times).Concat(
                sentences.Where(s => s.StartsWith("Also on ", StringComparison.Ordinal))
                    .SelectMany(s => DayTimes().Matches(s))
                    .SelectMany(m => Enumerable.Repeat(m.Groups["date"].Value, Times(m.Groups["times"].Value))));
            foreach (var day in days)
            {
                yield return $"{day}: {grade}: {text}";
            }
        }

        if (title.Success && counted != int.Parse(title.Groups["count"].Value, CultureInfo.InvariantCulture))
        {
            yield return $"the title counts {title.Groups["count"].Value}, not {counted}";
        }

        static int Times(string times) => times switch
        {
            "" => 1,
            "twice" => 2,
            _ => int.Parse(times.Split(' ')[0], CultureInfo.InvariantCulture)
        };
    }

    /// <summary>No grade and "unknown" both read "not graded", as in the car window.</summary>
    private static string Graded(string grade) => grade.ToLowerInvariant() switch
    {
        "" or "unknown" => "not graded",
        "prs" => "fixed at the test station",
        var other => other
    };

    /// <summary>Each source once, with what comes from it, and what kind of record it is.</summary>
    private static IEnumerable<string> Sources(AnswerRecords records, HashSet<string> ids, string? footer)
    {
        var hasHistory = records.Profile is not null;
        var expected = new Dictionary<string, (string[] Parts, string Kind)>
        {
            ["DVSA"] = (
            [
                .. hasHistory && (ids.Contains(AnswerFacts.MotLatest) || ids.Contains(AnswerFacts.MotDefects)) ? (string[])["mot"] : [],
                .. (records.Readings is not null && ids.Contains(AnswerFacts.VehicleMileage)) || ids.Contains(AnswerFacts.MotProgression) ? (string[])["mileage"] : []
            ], KindOf(records.MotSource)),
            ["DVLA"] = (
            [
                "car",
                .. ids.Contains(AnswerFacts.VehicleIdentity) ? (string[])["tax"] : [],
                .. ids.Contains(AnswerFacts.VehicleUlez) ? (string[])["emissions"] : []
            ], KindOf(records.VehicleSource))
        };
        foreach (var none in expected.Where(e => e.Value.Parts.Length == 0).Select(e => e.Key).ToArray())
        {
            expected.Remove(none);
        }

        var sentences = Sentences(footer).ToList();
        foreach (var (service, (parts, kind)) in expected)
        {
            var found = sentences.Select(s => FromSource().Match(s)).Where(m => m.Groups["service"].Value == service).ToArray();
            if (found.Length != 1 || !found[0].Groups["parts"].Value.ToLowerInvariant().Split([", ", " and "], StringSplitOptions.None).SequenceEqual(parts))
            {
                yield return $"source: {string.Join(", ", parts)} from {service}";
                continue;
            }

            sentences.Remove(found[0].Value);
            // One note can speak for every source only when they are all of that kind.
            var speaksForAll = expected.Values.All(e => e.Kind == kind) && kind != "source not known";
            var mark = found[0].Groups["kind"].Value;
            if (mark != (kind == "live" || speaksForAll ? string.Empty : kind))
            {
                yield return $"source: {service} is {kind}, and the card says \"{mark}\"";
            }
        }

        string[] notes =
        [
            .. expected.Values.Any(e => e.Kind == "sample data") ? (string[])["Sample data, not a real car"] : [],
            .. expected.Values.All(e => e.Kind == "test data") ? (string[])["Test data, not a real record"] : []
        ];
        if (!sentences.SequenceEqual(notes))
        {
            yield return $"source notes: {string.Join("; ", notes)} IS NOT {string.Join("; ", sentences)}";
        }

        static string KindOf(string source) => source switch
        {
            "live" or "live-production" => "live",
            "mock" => "sample data",
            "live-uat" => "test data",
            _ => "source not known"
        };
    }

    /// <summary>The summary's own sentence has only the values that this test knows. A new one in it needs a check here.</summary>
    private static bool KnownSentence(AnswerFact fact) => fact.Id switch
    {
        AnswerFacts.VehicleIdentity => IdentitySentence().IsMatch(fact.Text),
        AnswerFacts.VehicleUlez => UlezSentence().IsMatch(fact.Text),
        AnswerFacts.VehicleMileage => MileageSentence().IsMatch(fact.Text),
        AnswerFacts.MotLatest => LatestSentence().IsMatch(fact.Text),
        AnswerFacts.MotProgression => ProgressionSentence().IsMatch(fact.Text),
        AnswerFacts.MotDefects => ItemsSentence().IsMatch(fact.Text),
        _ => true
    };

    /// <summary>Each grade alone, and each two grades, in every way that they can meet.</summary>
    private static IEnumerable<(AnswerRecords, AnswerFact[])> EveryItem()
    {
        foreach (var one in Grades)
        foreach (var other in Grades)
        foreach (var result in (string[])["PASSED", "FAILED"])
        {
            MotDefect a = new("Disc worn", one, "b"), b = new("Lamp out", other, "l"), again = new("Disc worn", other, "b");
            yield return Records(Test(2026, result, 9, a));
            yield return Records(Test(2026, result, 9, a, b));
            yield return Records(Test(2026, result, 9, a, again));
            yield return Records(Test(2026, result, 9, a, a, a, b));
            yield return Records(Test(2025, "PASSED", 5, again), Test(2026, result, 9, a));
            yield return Records(Test(2025, "PASSED", 5, again, again), Test(2026, result, 9, a, a));
            yield return Records(Test(2025, "PASSED", 5, b), Test(2026, result, 9, a));
            // A fail and its retest on one day, also with a repeat in one of the two.
            yield return Records(Test(2026, "FAILED", 8, a), Test(2026, result, 9, again));
            yield return Records(Test(2026, "FAILED", 8, a, a, b), Test(2026, result, 9, again, b));
            // Enough items in both to pass the limit of six, if each one counted twice.
            MotDefect[] four = [.. "bcde".Select(i => new MotDefect($"Item {i}", other, "b"))];
            yield return Records(Test(2026, "FAILED", 8, four), Test(2026, result, 9, four));
            yield return Records(Test(2026, "FAILED", 8, [.. four, a]), Test(2026, result, 9, four));
            yield return Records(Test(2026, result, 9, [a, .. "bcdefgh".Select(i => new MotDefect($"Item {i}", other, "b"))]));
        }

        foreach (var note in Enum.GetValues<TesterNote>())
        foreach (var result in (string[])["PASSED", "FAILED"])
        {
            var noted = new MotDefect("Undertray fitted", "ADVISORY", "g", note);
            yield return Records(Test(2026, result, 9));
            yield return Records(Test(2026, result, 9, noted));
            yield return Records(Test(2026, result, 9, noted, new MotDefect("Disc worn", "MAJOR", "b")));
        }
    }

    /// <summary>What DVLA says about the tax and the MOT, beside each kind of last test at DVSA.</summary>
    private static IEnumerable<(AnswerRecords, AnswerFact[])> EveryStatus()
    {
        DateOnly?[] dates = [null, new DateOnly(2027, 3, 13), new DateOnly(2027, 5, 1), new DateOnly(2026, 3, 1)];
        var recalls = Enum.GetValues<RecallStatus>().Select(r => (RecallStatus?)r).Append(null).ToArray();
        var i = 0;
        foreach (var tax in (string[])["Taxed", "SORN", "Untaxed", "Unknown", "", "Odd tax"])
        foreach (var mot in (string[])["Valid", "Not valid", "Unknown", "", "No details held by DVLA", "Odd mot"])
        foreach (var dvlaDate in dates)
        foreach (var dvsaDate in dates)
        foreach (var result in (string[])["PASSED", "FAILED", "UNKNOWN", "ABANDONED"])
        {
            var (records, _) = (i++ % 3) switch
            {
                0 => Records(Test(2026, result, 9) with { ExpiryDate = dvsaDate }),
                1 => Records(Test(2025, "FAILED", 5), Test(2026, result, 9) with { ExpiryDate = dvsaDate }),
                _ => Records(Test(2026, "FAILED", 5), Test(2026, result, 9) with { ExpiryDate = dvsaDate })
            };
            yield return (records with
            {
                Vehicle = records.Vehicle! with { TaxStatus = tax, MotStatus = mot, MotExpiryDate = dvlaDate },
                Profile = records.Profile! with { Recall = recalls[i % recalls.Length] }
            }, []);
        }
    }

    private static IEnumerable<(AnswerRecords, AnswerFact[])> EveryCar()
    {
        foreach (var colour in (string[])["SILVER", "Unknown", ""])
        foreach (var fuel in (string[])["PETROL", "DIESEL", "ELECTRICITY", "HYBRID ELECTRIC", "Unknown", ""])
        foreach (var euro in (string[])["EURO 6", "EURO 3", "EURO 6 AD", "EURO VI", "Unknown", ""])
        foreach (var year in (int?[])[2017, null])
        foreach (var registered in (string?[])["2010-01", "2020-01", null])
        {
            var (records, _) = Records(Test(2026, "PASSED", 9));
            var vehicle = records.Vehicle! with { Colour = colour, FuelType = fuel, EuroStatus = euro, YearOfManufacture = year, MonthOfFirstRegistration = registered };
            yield return (records with { Vehicle = vehicle, Report = JevVerifiers.VerifyMileageAndUlez(records.Profile!.Tests, vehicle) }, []);
        }

        foreach (var status in Enum.GetValues<UlezStatus>())
        {
            var (records, _) = Records(Test(2026, "PASSED", 9));
            yield return (records with { Report = records.Report! with { UlezStatus = status, UlezReason = "The reason. And more." } }, []);
        }
    }

    private static IEnumerable<(AnswerRecords, AnswerFact[])> EveryMileage()
    {
        foreach (var miles in (int[][])[[], [5], [5, 9], [9, 5], [9, 5, 7], [3, 9, 5], [3, 9, 5, 8], [9, 7, 5]])
        {
            var tests = miles.Select((m, i) => Test(2027 - miles.Length + i, "PASSED", m)).ToArray();
            yield return Records(tests);
            if (tests.Length > 0)
            {
                yield return Records([.. tests[..^1], tests[^1] with { OdometerAvailable = false }]);
                yield return Records([.. tests[..^1], tests[^1] with { CompletedDate = new DateOnly(2026, 5, 1) }, Test(2026, "PASSED", 9)]);
            }
        }

        // The history was not read.
        var (records, _) = Records();
        yield return (records with { Profile = null, Readings = null, MileageGap = null }, []);
    }

    private static IEnumerable<(AnswerRecords, AnswerFact[])> EverySource()
    {
        string[] kinds = ["live-production", "live", "live-uat", "mock", "odd"];
        foreach (var dvla in kinds)
        foreach (var dvsa in kinds)
        foreach (var tests in (MotTestRecord[][])[[], [Test(2026, "PASSED", 9)], [Test(2025, "PASSED", 9), Test(2026, "PASSED", 5)]])
        {
            var (records, _) = Records(tests);
            yield return (records with { VehicleSource = dvla, ReportVehicleSource = dvla, MotSource = dvsa, ReportMotSource = dvsa }, []);
        }
    }

    /// <summary>Facts that are not about the car's records, beside those that are.</summary>
    private static IEnumerable<(AnswerRecords, AnswerFact[])> EveryOtherFact()
    {
        var (records, _) = Records(Test(2026, "PASSED", 9));
        var quote = AnswerFacts.FromQuote(new QuoteMathReport(100m, 20m, 120m, 50m, 60m));
        var code = AnswerFacts.FromObd("P0420 is about the catalyst.", "P9999");
        var passages = AnswerFacts.FromPassages(
        [
            AnswerFactsTests.Hit("s.9", "Statutes", "Quality", "The goods must be good."),
            AnswerFactsTests.Hit("s.20", "Statutes", "Reject", "The time is 30 days.")
        ]);
        foreach (var payment in Enum.GetValues<PaymentMethod>())
        foreach (var liability in Enum.GetValues<CreditCardLiability>())
        {
            var report = new CraEligibilityReport(CraTier.ShortTermRightToReject, 5, 25, liability, "s.22", "You can reject it.");
            var lender = AnswerFacts.FromLender(report, payment);
            yield return (records, [quote, AnswerFacts.FromRights(report), .. lender is null ? (AnswerFact[])[] : [lender], code, .. passages]);
        }
    }

    private static string InWords(DateOnly date) => date.ToString("d MMMM yyyy", CultureInfo.InvariantCulture);

    private static MotTestRecord[] Tests(AnswerRecords records) => [.. (records.Profile?.Tests ?? []).OrderBy(t => t.CompletedDate)];

    private static IReadOnlyList<AnswerFact> Facts(AnswerRecords records) => FactSelection.InOrder(
    [
        AnswerFacts.FromVehicle(records.Vehicle!, records.VehicleSource),
        .. AnswerFacts.FromMileage(records.Report!, records.Readings, records.MileageGap, records.ReportVehicleSource, records.ReportMotSource),
        .. AnswerFacts.FromMot(records.Profile, records.MotSource)
    ]);

    private static (AnswerRecords Records, AnswerFact[] Others) Records(params MotTestRecord[] tests)
    {
        var vehicle = new DvlaVehicleRecord(
            "YP17 KRI", "FORD", "FIESTA", 2017, "SILVER", "PETROL", 998, 99, "EURO 6", "Taxed", "Valid", "hatchback",
            MotExpiryDate: new DateOnly(2027, 3, 13));
        return (new AnswerRecords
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
        }, []);
    }

    private static MotTestRecord Test(int year, string result, int miles, params MotDefect[] defects) => new(
        $"T{year}{result}{miles}", new DateOnly(year, 3, 14), result, miles * 1_000, defects, new DateOnly(year + 1, 3, 13));

    private const string Mark = @"(?: \((?:sample data|test data|source not known)\))?";
    private const string Date = @"\d{4}-\d{2}-\d{2}";

    [GeneratedRegex($@"^DVLA{Mark}: (?:2017 )?FORD FIESTA(?:, colour SILVER)?(?:, (?:PETROL|DIESEL|ELECTRICITY|HYBRID ELECTRIC|Unknown))?(?:, (?:EURO \w+(?: AD)?|Unknown))?, tax status [\w ]*, MOT status [\w ]*?(?: \(expires {Date}\))?\.$")]
    private static partial Regex IdentitySentence();

    [GeneratedRegex($@"^(?:DVLA{Mark} ULEZ check|ULEZ estimate, because DVLA{Mark} gives no emissions standard): ")]
    private static partial Regex UlezSentence();

    [GeneratedRegex($@"^(?:Mileage could not be checked because no MOT history was available\.|DVSA{Mark} mileage check: (?:(?:The mileage went down from [\d,]+ on {Date} to [\d,]+ on {Date}\. )+We compared \d+ readings\.|the [a-z MOT]+ \(\d+ readings?\)\.|there are not enough mileage readings to compare \(\d+ readings?\)\.))$")]
    private static partial Regex MileageSentence();

    [GeneratedRegex($@"^(?:MOT history could not be checked\.|DVSA{Mark}: FORD FIESTA, (?:no MOT tests recorded|\d+ MOT tests?\. Latest test: {Date}, [\w ]+(?:, [\d,]+ miles)?(?:, expires {Date})?)\.(?: It failed its MOT on {Date}(?: and {Date})?, then passed (?:a retest that day|on {Date})\.)?(?: It also shows a safety recall on this car that still needs fixing\.)?)$")]
    private static partial Regex LatestSentence();

    [GeneratedRegex($@"^DVSA{Mark} mileage progression: [\d,]+ miles \({Date}\) to [\d,]+ miles \({Date}\)\.$")]
    private static partial Regex ProgressionSentence();

    [GeneratedRegex($@"^DVSA{Mark}: (?:No MOT [a-z, ]+|Recorded MOT items: {Date} \([^)]*\): [\w ]+(?:; {Date} \([^)]*\): [\w ]+)*)\.(?: \d+ more minor items? or advisor(?:y is|ies are) not shown\.)?$")]
    private static partial Regex ItemsSentence();

    [GeneratedRegex(@"^(?<count>\d+) (?<what>[a-zMOT ]+) on (?<date>\d+ \w+ \d{4})$")]
    private static partial Regex Title();

    [GeneratedRegex(@"(?:^|, )(?<grade>[^,]+?) on (?<date>\d+ \w+ \d{4})(?: \((?<times>twice|\d+ times) in that test\))?")]
    private static partial Regex GradeOnDate();

    [GeneratedRegex(@"(?<date>\d+ \w+ \d{4})(?: \((?<times>twice|\d+ times) in that test\))?")]
    private static partial Regex DayTimes();

    [GeneratedRegex(@"^Recorded (?<times>twice|\d+ times) in this test$")]
    private static partial Regex Recorded();

    [GeneratedRegex(@"^(?<parts>.+) from (?<service>DVSA|DVLA)(?: \((?<kind>[^)]+)\))?$")]
    private static partial Regex FromSource();
}
