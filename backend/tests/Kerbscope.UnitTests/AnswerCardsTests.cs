using System.Globalization;
using System.Text.RegularExpressions;
using Kerbscope.Agents.Harness;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;
using Kerbscope.Infrastructure.Providers;

namespace Kerbscope.UnitTests;

/// <summary>Every line that an answer about a car can show (#373).</summary>
public sealed partial class AnswerCardsTests
{
    private static readonly DateOnly Today = new(2026, 12, 29);

    private const string Disc = "Nearside and offside front brake disc worn, pitted or scored, but not seriously weakened";
    private const string Bush = "Nearside front suspension arm pin or bush worn but not resulting in excessive movement";

    [Fact]
    public void TheApprovedAnswer()
    {
        var card = Card(Records(
            Test(2024, "PASSED", 36_210),
            Test(2025, "PASSED", 45_080, new MotDefect(Bush, "ADVISORY", "s")),
            Test(2026, "PASSED", 54_120, new MotDefect(Disc, "ADVISORY", "b"), new MotDefect(Bush, "ADVISORY", "s"))));

        Assert.Equal(new AnswerCar("YP17 KRI", 2017, "FORD", "FIESTA ZETEC"), card.Car);
        Assert.Equal(
            [
                $"mot.defects|attention|2 advisories on 14 March 2026||{Disc};{Bush} (Also on 14 March 2025.)",
                "vehicle.identity|clear|Taxed, and meets the ULEZ standard|Silver, petrol. Euro 6 petrol and petrol hybrid cars meet London's ULEZ standard, which needs Euro 4 or newer.|",
                "vehicle.mileage|clear|No mileage drop in 3 readings|36,210 miles on 14 March 2024, and 54,120 miles on 14 March 2026.|",
                "mot.latest|clear|Passed the last MOT, on 14 March 2026|Valid until 13 March 2027. 3 tests on record.|"
            ],
            card.Lines.Select(Written));
        Assert.Equal("MOT and mileage from DVSA. Car, tax and emissions from DVLA. Sample data, not a real car.", card.Sources);
    }

    [Theory]
    [InlineData("Taxed", "Valid", "clear|Taxed|Silver, petrol, Euro 6. DVLA says that the MOT is valid until 13 March 2027.")]
    [InlineData("TAXED", "valid", "clear|Taxed|Silver, petrol, Euro 6. DVLA says that the MOT is valid until 13 March 2027.")]
    [InlineData("SORN", "Valid", "attention|Off the road (SORN)|DVLA says that the MOT is valid until 13 March 2027. Silver, petrol, Euro 6.")]
    [InlineData("Untaxed", "Valid", "attention|Not taxed|DVLA says that the MOT is valid until 13 March 2027. Silver, petrol, Euro 6.")]
    [InlineData("Not taxed for on road use", "Valid", "attention|Not taxed|DVLA says that the MOT is valid until 13 March 2027. Silver, petrol, Euro 6.")]
    [InlineData("Unknown", "Valid", "neutral|Tax status not known|DVLA says that the MOT is valid until 13 March 2027. Silver, petrol, Euro 6.")]
    [InlineData("Taxed", "Not valid", "warning|DVLA says that the MOT is not valid|DVLA gives its last day as 13 March 2027. Taxed. Silver, petrol, Euro 6.")]
    [InlineData("SORN", "Not valid", "warning|Off the road (SORN)|DVLA says that the MOT is not valid. DVLA gives its last day as 13 March 2027. Silver, petrol, Euro 6.")]
    [InlineData("Taxed", "No details held by DVLA", "neutral|Taxed|DVLA has no details of an MOT. DVLA gives its last day as 13 March 2027. Silver, petrol, Euro 6.")]
    [InlineData("Taxed", "Unknown", "neutral|Taxed|DVLA does not give the MOT status. DVLA gives its last day as 13 March 2027. Silver, petrol, Euro 6.")]
    [InlineData("Taxed", "Odd", "neutral|Taxed|DVLA gives the MOT status as “Odd”. DVLA gives its last day as 13 March 2027. Silver, petrol, Euro 6.")]
    public void TaxAndMotStatus(string tax, string mot, string expected)
    {
        var line = Only(Records() with { Vehicle = Vehicle(tax, mot) }, AnswerFacts.VehicleIdentity);

        Assert.Equal($"vehicle.identity|{expected}|", Written(line));
    }

    [Fact]
    public void AMotDateThatHasPassedIsNeverCalledValid()
    {
        var records = Records(Test(2025, "PASSED", 9));

        Assert.Equal(
            "vehicle.identity|neutral|Taxed|DVLA gives the last day of the MOT as 13 March 2026. Silver, petrol, Euro 6.|",
            Written(Only(records with { Vehicle = Vehicle("Taxed", "Valid") with { MotExpiryDate = new DateOnly(2026, 3, 13) } }, AnswerFacts.VehicleIdentity)));
        Assert.Equal(
            "mot.latest|neutral|Passed the last MOT, on 14 March 2025|It ran out on 13 March 2026. 9 miles. 1 test on record.|",
            Written(Only(records, AnswerFacts.MotLatest)));
    }

    [Fact]
    public void APassIsNotGreenWhenDvlaSaysThatTheMotIsNotValid() =>
        Assert.Equal(
            AnswerTones.Neutral,
            Only(Records(Test(2026, "PASSED", 9)) with { Vehicle = Vehicle("Taxed", "Not valid") }, AnswerFacts.MotLatest).Tone);

    [Theory]
    [InlineData("FAILED", "warning|Failed the last MOT, on 14 March 2026")]
    [InlineData("FAIL", "warning|Failed the last MOT, on 14 March 2026")]
    [InlineData("UNKNOWN", "neutral|The last MOT, on 14 March 2026, has no result on record")]
    [InlineData("ABANDONED", "neutral|The last MOT, on 14 March 2026, has the result “ABANDONED”")]
    public void ALastTestThatIsNotAPass(string result, string expected)
    {
        var line = Only(Records(Test(2025, "PASSED", 1), Test(2026, result, 54_120) with { ExpiryDate = null }), AnswerFacts.MotLatest);

        Assert.Equal($"mot.latest|{expected}|54,120 miles. 2 tests on record.|", Written(line));
    }

    [Fact]
    public void AFailBeforeThePassKeepsItsDate()
    {
        var sameDay = Only(Records(Test(2026, "FAILED", 1), Test(2026, "PASSED", 1)), AnswerFacts.MotLatest);
        var earlier = Only(Records(Test(2024, "FAILED", 1), Test(2025, "FAILED", 1), Test(2026, "PASSED", 1)), AnswerFacts.MotLatest);

        Assert.StartsWith("It failed earlier that day, then passed a retest.", sameDay.Text, StringComparison.Ordinal);
        Assert.StartsWith("Before that, it failed on 14 March 2024 and 14 March 2025.", earlier.Text, StringComparison.Ordinal);
        Assert.Equal([AnswerTones.Attention, AnswerTones.Attention], [sameDay.Tone, earlier.Tone]);
    }

    [Fact]
    public void NoTestsAndNoHistoryKeepTheirWords()
    {
        Assert.Equal("mot.latest|neutral|No MOT tests recorded||", Written(Only(Records(), AnswerFacts.MotLatest)));
        Assert.Equal(
            ["mot.latest|neutral|MOT history could not be checked||", "vehicle.mileage|neutral|Mileage could not be checked because no MOT history was available||"],
            Card(Records() with { Profile = null, Readings = null }).Lines.Where(l => l.Id != "vehicle.identity").Select(Written).Order());
    }

    [Fact]
    public void ARecallHasItsOwnLineFirst()
    {
        var records = Records(Test(2026, "PASSED", 1));
        var lines = Lines(records with { Profile = records.Profile! with { Recall = RecallStatus.Outstanding } }, AnswerFacts.MotLatest);

        Assert.Equal(["mot.recall", "mot.latest"], lines.Select(l => l.Id));
        Assert.Equal("mot.recall|warning|DVSA's record shows a safety recall that still needs fixing||", Written(lines[0]));
    }

    [Theory]
    [InlineData("the newest MOT has no mileage reading", 2, "The newest MOT has no mileage reading|2 readings.")]
    [InlineData("there are not enough mileage readings to compare", 1, "There are not enough mileage readings to compare|1 reading.")]
    [InlineData("there are not enough mileage readings to compare", 0, "There are not enough mileage readings to compare|No readings on record.")]
    public void MileageThatCannotBeComparedIsNeutral(string gap, int readings, string expected) =>
        Assert.Equal(
            $"vehicle.mileage|neutral|{expected}|",
            Written(Only(Records() with { MileageGap = gap, Readings = readings }, AnswerFacts.VehicleMileage)));

    [Fact]
    public void AMileageDropGivesItsFiguresOnce()
    {
        var card = Card(Records(Test(2024, "PASSED", 82_400), Test(2025, "PASSED", 58_900), Test(2026, "PASSED", 58_904)));

        Assert.Equal(
            "vehicle.mileage|warning|The mileage went down between tests|From 82,400 on 14 March 2024 to 58,900 on 14 March 2025. We compared 3 readings. The last reading is 58,904 miles, on 14 March 2026.|",
            Written(card.Lines.Single(l => l.Id == AnswerFacts.VehicleMileage)));
    }

    [Fact]
    public void TheReadingsStandAloneWhenTheMileageCheckIsNotShown() =>
        Assert.Equal(
            "mot.progression|neutral|Mileage at the MOT tests|1 miles on 14 March 2025, and 9 miles on 14 March 2026.|",
            Written(Only(Records(Test(2025, "PASSED", 1), Test(2026, "PASSED", 9)), AnswerFacts.MotProgression)));

    [Theory]
    [InlineData(UlezStatus.Compliant, "clear|Meets the ULEZ standard|The reason.")]
    [InlineData(UlezStatus.NotCompliant, "warning|Does not meet the ULEZ standard|The reason.")]
    [InlineData(UlezStatus.Unknown, "neutral|ULEZ not known|The reason.")]
    [InlineData(UlezStatus.ProbablyCompliant, "neutral|ULEZ: an estimate|DVLA gives no emissions standard. The reason.")]
    [InlineData(UlezStatus.ProbablyNotCompliant, "neutral|ULEZ: an estimate|DVLA gives no emissions standard. The reason.")]
    public void Ulez(UlezStatus status, string expected)
    {
        var records = Records();
        var line = Only(records with { Report = records.Report! with { UlezStatus = status, UlezReason = "The reason." } }, AnswerFacts.VehicleUlez);

        Assert.Equal($"vehicle.ulez|{expected}|", Written(line));
    }

    [Fact]
    public void ItemsOfDifferentGradesOrDatesEachSayTheirOwn()
    {
        var sameDay = Only(
            Records(Test(2026, "FAILED", 1, new MotDefect("Hose damaged (1.1.12 (a))", "DANGEROUS", "b"), new MotDefect("Lamp out.", "PRS", "l"))),
            AnswerFacts.MotDefects);
        var mixed = Only(
            Records(
                Test(2024, "FAILED", 1, new MotDefect("Sill corroded", "MAJOR", "c")),
                Test(2025, "PASSED", 1, new MotDefect("Sill corroded", "ADVISORY", "c")),
                Test(2026, "PASSED", 1, new MotDefect("Disc worn", "ADVISORY", "b"))),
            AnswerFacts.MotDefects);

        Assert.Equal("mot.defects|warning|2 MOT items on 14 March 2026||Hose damaged (Dangerous.);Lamp out (Fixed at the test station.)", Written(sameDay));
        Assert.Equal(
            "mot.defects|attention|Recorded MOT items||Sill corroded (Major on 14 March 2024, advisory on 14 March 2025.);Disc worn (Advisory on 14 March 2026.)",
            Written(mixed));
    }

    [Fact]
    public void AListThatIsCutSaysSoAndCountsNothingInItsTitle()
    {
        var advisories = Enumerable.Range(1, 8).Select(i => new MotDefect($"Advisory {i}", "ADVISORY", "b")).ToArray();

        var line = Only(Records(Test(2026, "PASSED", 1, advisories)), AnswerFacts.MotDefects);

        Assert.Equal("Recorded MOT items", line.Title);
        Assert.Equal(6, line.Items.Count);
        Assert.Equal("2 more minor items or advisories are not shown.", line.Text);
    }

    [Theory]
    [InlineData("PASSED", "clear")]
    [InlineData("FAILED", "neutral")]
    public void NoItemsIsGoodNewsOnlyAfterAPass(string result, string tone)
    {
        Assert.Equal(
            $"mot.defects|{tone}|No MOT defects or advisories recorded||",
            Written(Only(Records(Test(2026, result, 1)), AnswerFacts.MotDefects)));
        Assert.Equal(
            "mot.defects|neutral|No MOT faults recorded, only notes from the tester||",
            Written(Only(Records(Test(2026, result, 1, new MotDefect("Undertray fitted", "ADVISORY", "g", TesterNote.PartNotSeen))), AnswerFacts.MotDefects)));
    }

    [Theory]
    [InlineData("live-production", "live", "MOT and mileage from DVSA. Car, tax and emissions from DVLA.")]
    [InlineData("live-uat", "live-uat", "MOT and mileage from DVSA. Car, tax and emissions from DVLA. Test data, not a real record.")]
    [InlineData("unconfigured", "live", "MOT and mileage from DVSA. Car, tax and emissions from DVLA (source not known).")]
    [InlineData("live-production", "mock", "MOT and mileage from DVSA (sample data). Car, tax and emissions from DVLA. Sample data, not a real car.")]
    public void EachSourceStandsOnce(string vehicleSource, string motSource, string expected)
    {
        var records = Records(Test(2025, "PASSED", 1), Test(2026, "PASSED", 9)) with
        {
            VehicleSource = vehicleSource,
            ReportVehicleSource = vehicleSource,
            MotSource = motSource,
            ReportMotSource = motSource
        };

        Assert.Equal(expected, Card(records).Sources);
        Assert.Equal(
            expected.Contains("(source", StringComparison.Ordinal) ? "Car and emissions from DVLA (source not known)." : null,
            vehicleSource == "unconfigured" ? Card(records, AnswerFacts.VehicleUlez).Sources : null);
    }

    [Fact]
    public void AnAnswerWithNoCarRecordHasNoCard() =>
        Assert.Null(AnswerCards.Build([new AnswerFact("quote.totals", "Total.", true)], new AnswerRecords(), Today));

    [Fact]
    public void AFactOfAnotherKindStandsAsItIs()
    {
        var code = AnswerFacts.FromObd("Fault code P9999 is not in Kerbscope's list of fault codes.");

        var card = AnswerCards.Build([code, .. Facts(Records())], Records(), Today, "Ready.")!;

        Assert.Equal(new AnswerLine(code.Id, "neutral", null, code.Text, []), card.Lines[0] with { Items = [] });
        Assert.Equal("Ready.", card.Intro);
    }

    /// <summary>
    /// The facts and figures do not change: for every sample car, and for every choice that the AI can make, each
    /// figure and each MOT item in the sentences is on the card, once, and nothing is written as a raw record.
    /// </summary>
    [Fact]
    public async Task EverySampleCarKeepsItsFactsInEveryChoice()
    {
        foreach (var plate in MockVehicleDataProvider.SamplePlates)
        {
            var records = await SampleAsync(plate);
            var facts = Facts(records);
            for (var choice = 1; choice < 1 << facts.Count; choice++)
            {
                var shown = facts.Where((_, i) => (choice & (1 << i)) != 0).ToArray();
                var card = AnswerCards.Build(shown, records, Today)!;
                var words = string.Join('\n', card.Lines.Select(Written)) + '\n' + card.Sources;
                var which = $"{plate}: {string.Join(", ", shown.Select(f => f.Id))}\n{words}";

                Assert.False(RawDate().IsMatch(words), which);
                Assert.False(words.Contains(records.Vehicle!.Make, StringComparison.Ordinal), which);
                Assert.True(card.Sources!.EndsWith("Sample data, not a real car.", StringComparison.Ordinal), which);
                foreach (var source in (string[])["from DVLA", "from DVSA", "Sample data"])
                {
                    Assert.True(words.Split(source).Length <= 2, $"{source} twice. {which}");
                }

                // The car's name stands above the lines.
                var said = words + $" {card.Car!.YearOfManufacture}";
                foreach (var figure in shown.SelectMany(f => Figures(f.Text)))
                {
                    Assert.True(said.Contains(figure, StringComparison.OrdinalIgnoreCase), $"{figure} is missing. {which}");
                }

                var tests = records.Profile!.Tests;
                foreach (var item in tests.SelectMany(t => t.Defects).Select(AnswerFacts.ItemWords).Distinct())
                {
                    var times = shown.Any(f => f.Id == AnswerFacts.MotDefects) ? 1 : 0;
                    Assert.True(words.Split(item).Length - 1 == times, $"{item} should stand {times} times. {which}");
                }
            }
        }
    }

    /// <summary>A warning keeps its place in front of every fact that is not one (decision 0006).</summary>
    [Fact]
    public async Task WarningsStayFirst()
    {
        foreach (var plate in MockVehicleDataProvider.SamplePlates)
        {
            var records = await SampleAsync(plate);
            var facts = Facts(records);
            var warnings = facts.Where(f => f.AlwaysShow).Select(f => f.Id).ToHashSet();
            var isWarning = Card(records).Lines.Select(l => l.Id == "mot.recall" || warnings.Contains(l.Id)).ToArray();

            Assert.Equal(isWarning.OrderDescending(), isWarning);
        }
    }

    private static IEnumerable<string> Figures(string text) =>
    [
        .. RawDate().Matches(text).Select(m => DateOnly.Parse(m.Value, CultureInfo.InvariantCulture)
            .ToString("d MMMM yyyy", CultureInfo.InvariantCulture)),
        .. Number().Matches(RawDate().Replace(text, " ")).Select(m => m.Value).Where(figure => figure != "0")
    ];

    private static string Written(AnswerLine line) =>
        $"{line.Id}|{line.Tone}|{line.Title}|{line.Text}|{string.Join(';', line.Items.Select(i => i.Note is null ? i.Text : $"{i.Text} ({i.Note})"))}";

    private static AnswerCard Card(AnswerRecords records, params string[] ids) =>
        AnswerCards.Build([.. Facts(records).Where(f => ids.Length == 0 || ids.Contains(f.Id))], records, Today)!;

    private static AnswerLine Only(AnswerRecords records, string id) => Lines(records, id)[^1];

    private static IReadOnlyList<AnswerLine> Lines(AnswerRecords records, string id) => Card(records, id).Lines;

    /// <summary>The facts of a run without the AI, in the order of an answer.</summary>
    private static IReadOnlyList<AnswerFact> Facts(AnswerRecords records) => FactSelection.InOrder(
    [
        AnswerFacts.FromVehicle(records.Vehicle!, records.VehicleSource),
        .. AnswerFacts.FromMileage(records.Report!, records.Readings, records.MileageGap, records.ReportVehicleSource, records.ReportMotSource),
        .. AnswerFacts.FromMot(records.Profile, records.MotSource)
    ]);

    private static AnswerRecords Records(params MotTestRecord[] tests) =>
        Of(Vehicle("Taxed", "Valid"), new DvsaMotProfile("YP17KRI", "FORD", "FIESTA ZETEC", tests));

    private static AnswerRecords Of(DvlaVehicleRecord vehicle, DvsaMotProfile profile) => new()
    {
        Vehicle = vehicle,
        VehicleSource = "mock",
        Report = JevVerifiers.VerifyMileageAndUlez(profile.Tests, vehicle),
        ReportVehicleSource = "mock",
        ReportMotSource = "mock",
        Readings = profile.Tests.Count(t => t.OdometerAvailable),
        MileageGap = JevVerifiers.MileageGap(profile.Tests),
        Profile = profile,
        MotSource = "mock"
    };

    private static async Task<AnswerRecords> SampleAsync(string plate)
    {
        var provider = new MockVehicleDataProvider();
        return Of((await provider.LookupVehicleAsync(plate))!, (await provider.GetVehicleMotProfileAsync(plate))!);
    }

    private static DvlaVehicleRecord Vehicle(string tax, string mot) => new(
        "YP17 KRI", "FORD", "FIESTA ZETEC", 2017, "SILVER", "PETROL", 998, 99, "EURO 6", tax, mot, "hatchback",
        MotExpiryDate: new DateOnly(2027, 3, 13));

    [Theory]
    [InlineData(4, 0, 4, null)]
    [InlineData(4, 2, 6, null)]
    [InlineData(6, 0, 6, null)]
    [InlineData(5, 2, 6, "1 more minor item or advisory is not shown.")]
    [InlineData(6, 3, 6, "3 more minor items or advisories are not shown.")]
    public void AnItemInAFailAndInItsRetestThatDayTakesOnePlace(int inBoth, int onlyInTheFail, int shown, string? leftOut)
    {
        MotDefect[] both = [.. Enumerable.Range(1, inBoth).Select(i => new MotDefect($"Item {i}", "ADVISORY", "b"))];
        MotDefect[] fail = [.. both, .. Enumerable.Range(1, onlyInTheFail).Select(i => new MotDefect($"Fail {i}", "ADVISORY", "b"))];
        var records = Records(Test(2026, "FAILED", 8, fail) with { TestNumber = "T1" }, Test(2026, "PASSED", 9, both) with { TestNumber = "T2" });

        var line = Only(records, AnswerFacts.MotDefects);

        Assert.Equal(shown, line.Items.Count);
        Assert.Equal(leftOut, line.Text);
        Assert.DoesNotContain(line.Items, i => (i.Note ?? string.Empty).Contains("twice", StringComparison.Ordinal));
    }

    private static MotTestRecord Test(int year, string result, int miles, params MotDefect[] defects) => new(
        $"T{year}{result}", new DateOnly(year, 3, 14), result, miles, defects, new DateOnly(year + 1, 3, 13));

    [GeneratedRegex(@"\d{4}-\d{2}-\d{2}")]
    private static partial Regex RawDate();

    [GeneratedRegex(@"\d+(?:,\d{3})*(?:\.\d+)?")]
    private static partial Regex Number();
}
