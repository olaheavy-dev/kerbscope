using Kerbscope.Agents.Harness;
using Kerbscope.Core.Models;
using Kerbscope.Core.Rag;
using Kerbscope.MCP;

namespace Kerbscope.UnitTests;

public sealed class AnswerFactsTests
{
    private static readonly string[] ExpectedIds =
    [
        "quote.totals", "rights.window", "rights.lender", "vehicle.identity", "vehicle.mileage", "vehicle.ulez",
        "mot.latest", "mot.progression", "mot.defects", "obd.code", "source.1", "source.2"
    ];

    [Fact]
    public void AllIds_ListsTheTwelveIdsInTableOrder() => Assert.Equal(ExpectedIds, AnswerFacts.AllIds);

    [Fact]
    public void Quote_StatesTheFiguresAndIsAlwaysShown()
    {
        var fact = AnswerFacts.FromQuote(new QuoteMathReport(220m, 44m, 264m, 100m, 120m));

        Assert.Equal("quote.totals", fact.Id);
        Assert.Equal(
            "Subtotal £220.00 ex-VAT, VAT £44.00, Total £264.00 inc-VAT (potential savings £120.00 inc-VAT on unmatched items).",
            fact.Text);
        Assert.True(fact.AlwaysShow);
    }

    [Fact]
    public void Rights_UsesTheReportCitationAndSummaryUnchanged()
    {
        var fact = AnswerFacts.FromRights(new CraEligibilityReport(
            CraTier.ShortTermRightToReject, 10, 20, CreditCardLiability.NotCreditCard,
            "Consumer Rights Act 2015 s.9, s.20 & s.22", "Day 10 of 30: the report summary."));

        Assert.Equal("rights.window", fact.Id);
        Assert.Equal("Consumer Rights Act 2015 s.9, s.20 & s.22: Day 10 of 30: the report summary.", fact.Text);
        Assert.True(fact.AlwaysShow);
    }

    [Theory]
    [InlineData(PaymentMethod.CreditCard, CreditCardLiability.Applies,
        "You paid by credit card and the cash price was over £100 and not more than £30,000, so the card provider can be jointly liable with the dealer for a breach of contract or misrepresentation (Consumer Credit Act 1974 s.75).")]
    [InlineData(PaymentMethod.CreditCard, CreditCardLiability.DependsOnPrice,
        "You paid by credit card. The card provider can be jointly liable with the dealer, but only if the cash price was over £100 and not more than £30,000 (Consumer Credit Act 1974 s.75).")]
    [InlineData(PaymentMethod.CreditCard, CreditCardLiability.OutsideLimits,
        "Section 75 of the Consumer Credit Act 1974 does not cover this purchase, because the cash price was not over £100 or was more than £30,000. The card provider may still be responsible for what the dealer told you before you bought the car (s.56), and you can ask it about a chargeback.")]
    [InlineData(PaymentMethod.HpFinance, CreditCardLiability.NotCreditCard,
        "On HP or PCP finance, what the dealer told you before you signed can count as said on the finance provider's behalf (Consumer Credit Act 1974 s.56). Check your agreement to see who supplied the vehicle.")]
    [InlineData(PaymentMethod.PcpFinance, CreditCardLiability.NotCreditCard,
        "On HP or PCP finance, what the dealer told you before you signed can count as said on the finance provider's behalf (Consumer Credit Act 1974 s.56). Check your agreement to see who supplied the vehicle.")]
    public void Lender_SaysWhatThePaymentMethodMeans(PaymentMethod payment, CreditCardLiability liability, string text) =>
        Assert.Equal(new AnswerFact("rights.lender", text, true), AnswerFacts.FromLender(Rights(liability), payment));

    [Theory]
    [InlineData(PaymentMethod.Cash, CreditCardLiability.NotCreditCard)]
    [InlineData(PaymentMethod.CreditCard, null)]
    [InlineData(PaymentMethod.HpFinance, null)]
    public void Lender_HasNoSentenceForCashOrAPrivateSale(PaymentMethod payment, CreditCardLiability? liability) =>
        Assert.Null(AnswerFacts.FromLender(Rights(liability), payment));

    [Theory]
    [InlineData("Taxed", "Valid", false)]
    [InlineData("TAXED", "valid", false)]
    [InlineData("SORN", "Valid", true)]
    [InlineData("Untaxed", "Valid", true)]
    [InlineData("Taxed", "Not valid", true)]
    public void VehicleIdentity_IsAlwaysShownUnlessTaxedAndValid(string tax, string mot, bool alwaysShow)
    {
        var fact = AnswerFacts.FromVehicle(Vehicle(tax, mot), "mock");

        Assert.Equal("vehicle.identity", fact.Id);
        Assert.Equal(
            $"DVLA (sample data): 2017 FORD FIESTA, colour BLUE, PETROL, EURO 6, tax status {tax}, MOT status {mot} (expires 2027-03-13).",
            fact.Text);
        Assert.Equal(alwaysShow, fact.AlwaysShow);
    }

    [Fact]
    public void VehicleIdentity_LeavesOutValuesThatAreNotRecorded()
    {
        var vehicle = Vehicle("Taxed", "Valid") with { YearOfManufacture = null, EuroStatus = "", MotExpiryDate = null };

        Assert.Equal(
            "DVLA: FORD FIESTA, colour BLUE, PETROL, tax status Taxed, MOT status Valid.",
            AnswerFacts.FromVehicle(vehicle, "live-production").Text);
    }

    [Theory]
    [InlineData("UNKNOWN")]
    [InlineData("Unknown")]
    [InlineData("")]
    [InlineData(null)]
    public void VehicleIdentity_LeavesOutAColourDvlaDoesNotHave(string? colour)
    {
        var fact = AnswerFacts.FromVehicle(Vehicle("Taxed", "Valid") with { Colour = colour! }, "mock");

        Assert.StartsWith("DVLA (sample data): 2017 FORD FIESTA, PETROL, EURO 6,", fact.Text, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(3, null, "DVSA (sample data) mileage check: the mileage did not go down between tests (3 readings).", false)]
    [InlineData(2, null, "DVSA (sample data) mileage check: the mileage did not go down between tests (2 readings).", false)]
    [InlineData(2, "the newest MOT has no mileage reading", "DVSA (sample data) mileage check: the newest MOT has no mileage reading (2 readings).", true)]
    [InlineData(1, "there are not enough mileage readings to compare", "DVSA (sample data) mileage check: there are not enough mileage readings to compare (1 reading).", true)]
    [InlineData(0, "there are not enough mileage readings to compare", "DVSA (sample data) mileage check: there are not enough mileage readings to compare (0 readings).", true)]
    public void Mileage_SaysWhatTheReadingsShow(int readings, string? gap, string text, bool alwaysShow)
    {
        var fact = AnswerFacts.FromMileage(Mileage(), readings, gap, "mock", "mock")[0];

        Assert.Equal("vehicle.mileage", fact.Id);
        Assert.Equal(text, fact.Text);
        Assert.Equal(alwaysShow, fact.AlwaysShow);
    }

    [Fact]
    public void Mileage_SaysWhenNoHistoryWasRead()
    {
        var fact = AnswerFacts.FromMileage(Mileage(), null, null, "mock", "mock")[0];

        Assert.Equal("Mileage could not be checked because no MOT history was available.", fact.Text);
        Assert.True(fact.AlwaysShow);
    }

    [Fact]
    public void Mileage_SaysWhenItWentDownAndGivesTheRecordedDrop()
    {
        var report = Mileage() with
        {
            ClockingDetected = true,
            ClockingFlags = ["The mileage went down from 82,400 on 2023-06-12 to 58,900 on 2024-06-18."]
        };

        var fact = AnswerFacts.FromMileage(report, 2, null, "mock", "live")[0];

        Assert.Equal(
            "DVSA mileage check: The mileage went down from 82,400 on 2023-06-12 to 58,900 on 2024-06-18. We compared 2 readings.",
            fact.Text);
        Assert.True(fact.AlwaysShow);
    }

    [Theory]
    [InlineData(UlezStatus.Compliant, false)]
    [InlineData(UlezStatus.NotCompliant, true)]
    [InlineData(UlezStatus.Unknown, true)]
    public void Ulez_UsesTheReportReasonUnchanged(UlezStatus status, bool alwaysShow)
    {
        var report = Mileage() with { UlezStatus = status, UlezReason = "The reason from the report." };

        var facts = AnswerFacts.FromMileage(report, 3, null, "live-uat", "mock");

        Assert.Equal(["vehicle.mileage", "vehicle.ulez"], facts.Select(f => f.Id));
        Assert.Equal("DVLA (test data) ULEZ check: The reason from the report.", facts[1].Text);
        Assert.Equal(alwaysShow, facts[1].AlwaysShow);
    }

    [Theory]
    [InlineData("PASSED", "passed", false)]
    [InlineData("PASS", "passed", false)]
    [InlineData("passed", "passed", false)]
    public void LatestMot_AcceptsPassAndPassed(string result, string words, bool alwaysShow)
    {
        var latest = AnswerFacts.FromMot(Profile(Test(2025, result, 54_120)), "mock")[0];

        Assert.Equal("mot.latest", latest.Id);
        Assert.Equal(
            $"DVSA (sample data): FORD FIESTA, 1 MOT test. Latest test: 2025-03-14, {words}, 54,120 miles, expires 2026-03-13.",
            latest.Text);
        Assert.Equal(alwaysShow, latest.AlwaysShow);
    }

    [Theory]
    [InlineData("FAILED", "failed")]
    [InlineData("FAIL", "failed")]
    [InlineData("UNKNOWN", "result not recorded")]
    [InlineData("ABANDONED", "result recorded as ABANDONED")]
    public void LatestMot_IsAlwaysShownWhenNotAPass(string result, string words)
    {
        var latest = AnswerFacts.FromMot(Profile(Test(2024, "PASSED", 45_080), Test(2025, result, 54_120)), "live")[0];

        Assert.Equal(
            $"DVSA: FORD FIESTA, 2 MOT tests. Latest test: 2025-03-14, {words}, 54,120 miles, expires 2026-03-13.",
            latest.Text);
        Assert.True(latest.AlwaysShow);
    }

    [Fact]
    public void LatestMot_LeavesOutMileageAndExpiryThatAreNotRecorded()
    {
        var test = Test(2025, "FAILED", 0) with { OdometerAvailable = false, ExpiryDate = null };
        var profile = Profile(test) with { Model = "" };

        Assert.Equal(
            "DVSA (sample data): FORD Unknown model, 1 MOT test. Latest test: 2025-03-14, failed.",
            AnswerFacts.FromMot(profile, "mock")[0].Text);
    }

    [Fact]
    public void Mot_SaysWhenThereAreNoTests()
    {
        var fact = Assert.Single(AnswerFacts.FromMot(Profile(), "mock"));

        Assert.Equal("mot.latest", fact.Id);
        Assert.Equal("DVSA (sample data): FORD FIESTA, no MOT tests recorded.", fact.Text);
        Assert.True(fact.AlwaysShow);
    }

    [Fact]
    public void Mot_SaysWhenHistoryWasNotChecked()
    {
        var fact = Assert.Single(AnswerFacts.FromMot(null, "unconfigured"));

        Assert.Equal("mot.latest", fact.Id);
        Assert.Equal("MOT history could not be checked.", fact.Text);
        Assert.True(fact.AlwaysShow);
    }

    [Fact]
    public void Progression_RunsFromTheFirstToTheLastUsableReading()
    {
        var unreadable = Test(2026, "PASSED", 0) with { OdometerAvailable = false };
        var profile = Profile(unreadable, Test(2025, "PASSED", 54_120), Test(2023, "PASSED", 36_210));

        var fact = AnswerFacts.FromMot(profile, "mock").Single(f => f.Id == "mot.progression");

        Assert.Equal("DVSA (sample data) mileage progression: 36,210 miles (2023-03-14) to 54,120 miles (2025-03-14).", fact.Text);
        Assert.False(fact.AlwaysShow);
    }

    [Fact]
    public void Progression_NeedsTwoUsableReadings() =>
        Assert.DoesNotContain(AnswerFacts.FromMot(Profile(Test(2025, "PASSED", 1)), "mock"), f => f.Id == "mot.progression");

    [Fact]
    public void Mot_SaysWhenNoDefectsAreRecorded()
    {
        var fact = Defects(Test(2025, "PASSED", 1));

        Assert.Equal("DVSA (sample data): No MOT defects or advisories recorded.", fact.Text);
        Assert.False(fact.AlwaysShow);
    }

    [Fact]
    public void Defects_AreListedSeriousFirstThenNewestAndAlwaysShown()
    {
        var fact = Defects(
            Test(2024, "FAILED", 1, new MotDefect("Sill corroded.", "MAJOR", "chassis_underbody")),
            Test(2025, "PASSED", 2,
                new MotDefect("Disc worn", "ADVISORY", "front_left_brake"),
                new MotDefect("Lamp aim", "MINOR", "front_lights")));

        Assert.Equal(
            "DVSA (sample data): Recorded MOT items: 2024-03-14 (major): Sill corroded; 2025-03-14 (advisory): Disc worn; 2025-03-14 (minor): Lamp aim.",
            fact.Text);
        Assert.True(fact.AlwaysShow);
    }

    [Theory]
    [InlineData(7, "1 more minor item or advisory is not shown.")]
    [InlineData(8, "2 more minor items or advisories are not shown.")]
    public void Defects_SayHowManyWereLeftOut(int advisories, string note)
    {
        var fact = Defects(Test(2025, "PASSED", 1, Advisories(advisories)));

        Assert.Contains("Advisory 6", fact.Text, StringComparison.Ordinal);
        Assert.DoesNotContain("Advisory 7", fact.Text, StringComparison.Ordinal);
        Assert.EndsWith(note, fact.Text, StringComparison.Ordinal);
    }

    [Fact]
    public void Defects_AlwaysShowAnOldDangerousItem()
    {
        var fact = Defects(
            Test(2023, "FAILED", 1, new MotDefect("Brake pipe leaking", "DANGEROUS", "front_left_brake")),
            Test(2025, "PASSED", 2, Advisories(6)));

        Assert.Contains("2023-03-14 (dangerous): Brake pipe leaking", fact.Text, StringComparison.Ordinal);
        Assert.Contains("Advisory 5", fact.Text, StringComparison.Ordinal);
        Assert.DoesNotContain("Advisory 6", fact.Text, StringComparison.Ordinal);
        Assert.EndsWith("1 more minor item or advisory is not shown.", fact.Text, StringComparison.Ordinal);
    }

    [Fact]
    public void Defects_NeverCutSeriousItemsEvenPastSix()
    {
        var serious = Enumerable.Range(1, 7).Select(i => new MotDefect($"Serious {i}", "MAJOR", "body")).ToArray();

        var fact = Defects(Test(2025, "FAILED", 1, [.. serious, new MotDefect("Small thing", "ADVISORY", "body")]));

        Assert.Contains("Serious 7", fact.Text, StringComparison.Ordinal);
        Assert.DoesNotContain("Small thing", fact.Text, StringComparison.Ordinal);
        Assert.EndsWith("1 more minor item or advisory is not shown.", fact.Text, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("Stop lamp not working (4.3.1 (a) (ii))", "Stop lamp not working")]
    [InlineData("Headlamp aim too high. (1.8)", "Headlamp aim too high")]
    [InlineData("Front tyre tread low (2.5)", "Front tyre tread low (2.5)")]
    [InlineData("Tyre worn (1.6m)", "Tyre worn (1.6m)")]
    [InlineData("Oil leak (engine)", "Oil leak (engine)")]
    public void AnMotItemLeavesOutTheRuleNumber(string text, string shown) =>
        Assert.Equal(
            $"DVSA (sample data): Recorded MOT items: 2025-03-14 (major): {shown}.",
            Defects(Test(2025, "FAILED", 1, new MotDefect(text, "MAJOR", "general"))).Text);

    [Fact]
    public void AFailAndAPassOnTheSameDayAreBothNamed()
    {
        var latest = AnswerFacts.FromMot(Profile(Test(2025, "FAILED", 1), Test(2025, "PASSED", 1)), "mock")[0];

        Assert.EndsWith(" It failed its MOT on 2025-03-14, then passed a retest that day.", latest.Text, StringComparison.Ordinal);
        Assert.True(latest.AlwaysShow);
    }

    [Fact]
    public void EveryFailSinceTheLastPassIsNamedWithItsDate()
    {
        var latest = AnswerFacts.FromMot(Profile(Test(2022, "FAILED", 1), Test(2023, "PASSED", 1), Test(2024, "FAILED", 1), Test(2025, "PASSED", 1)), "mock")[0];

        Assert.EndsWith(" It failed its MOT on 2024-03-14, then passed on 2025-03-14.", latest.Text, StringComparison.Ordinal);
        Assert.True(latest.AlwaysShow);
        Assert.DoesNotContain("failed", AnswerFacts.FromMot(Profile(Test(2023, "FAILED", 1), Test(2024, "PASSED", 1), Test(2025, "PASSED", 1)), "mock")[0].Text, StringComparison.Ordinal);
    }

    [Fact]
    public void SeveralFailsAreListedInOrder()
    {
        var latest = AnswerFacts.FromMot(
            Profile(Test(2022, "FAILED", 1), Test(2023, "FAILED", 1), Test(2025, "FAILED", 1), Test(2025, "PASSED", 1)), "mock")[0];

        Assert.EndsWith(" It failed its MOT on 2022-03-14, 2023-03-14 and 2025-03-14, then passed on 2025-03-14.", latest.Text, StringComparison.Ordinal);
    }

    [Fact]
    public void AUlezEstimateIsNeverCalledADvlaCheck()
    {
        var report = new MileageAndUlezReport(UlezStatus.ProbablyCompliant, "Probably meets it.", false, [], 0);

        var fact = AnswerFacts.FromMileage(report, 2, null, "live", "live").Single(f => f.Id == "vehicle.ulez");

        Assert.Equal("ULEZ estimate, because DVLA gives no emissions standard: Probably meets it.", fact.Text);
        Assert.True(fact.AlwaysShow);
    }

    [Fact]
    public void TestersNotesAreNotListedAsMotItems()
    {
        var note = new MotDefect("Undertray fitted", "ADVISORY", "general", TesterNote.PartNotSeen);

        Assert.Equal("DVSA (sample data): No MOT faults recorded, only notes from the tester.", Defects(Test(2025, "PASSED", 1, note)).Text);
        Assert.DoesNotContain("Undertray", Defects(Test(2025, "PASSED", 1, note, new MotDefect("Disc worn", "ADVISORY", "brakes"))).Text, StringComparison.Ordinal);
    }

    [Fact]
    public void Defects_PutPrsIntoPlainWords()
    {
        var fact = Defects(Test(2025, "PASSED", 1, new MotDefect("Stop lamp not working", "PRS", "rear_lights")));

        Assert.Equal(
            "DVSA (sample data): Recorded MOT items: 2025-03-14 (fixed at the test station): Stop lamp not working.",
            fact.Text);
        Assert.True(fact.AlwaysShow);
    }

    [Theory]
    [InlineData(1, "DVSA (sample data): 1 MOT test. Latest test: 2025-03-14, passed, 54,120 miles, expires 2026-03-13.")]
    [InlineData(0, "DVSA (sample data): no MOT tests recorded.")]
    public void LatestMot_LeavesOutAMakeAndModelThatAreNotRecorded(int tests, string text)
    {
        var profile = Profile([.. Enumerable.Range(0, tests).Select(_ => Test(2025, "PASSED", 54_120))]) with
        {
            Make = "",
            Model = ""
        };

        Assert.Equal(text, AnswerFacts.FromMot(profile, "mock")[0].Text);
    }

    [Fact]
    public void Obd_KeepsTheSentenceAndIsAlwaysShown() =>
        Assert.Equal(
            new AnswerFact("obd.code", "Fault code P9999 is not in Kerbscope's list of fault codes.", true),
            AnswerFacts.FromObd("Fault code P9999 is not in Kerbscope's list of fault codes."));

    [Fact]
    public void Passages_AreLabelledWithSectionAndLicenceAndNeverForced()
    {
        var facts = AnswerFacts.FromPassages(
        [
            Hit("CRA 2015 s.22", "Statutes", "Time limit", "First passage."),
            Hit("MOT 1.1.14", "MotManual", "Brake discs", "Second passage.") with { ShortWords = [new PassageWords(null, "Second, in short.", [], null)] },
            Hit("MOT 8.2.2", "MotManual", "Emissions", "Third passage.")
        ]);

        Assert.Equal(
            [
                ("source.1", "CRA 2015 s.22 [OGL-3.0] (Time limit): First passage.", false),
                ("source.2", "MOT 1.1.14 [OGL-3.0] (Brake discs): Second passage.", false)
            ],
            facts.Select(f => (f.Id, f.Text, f.AlwaysShow)));
    }

    // The AI reads the full rule. The person reads the short words, and the licence by its name (#539).
    [Fact]
    public void Passages_ShowTheirShortWordsAndTheLicenceByName()
    {
        var facts = AnswerFacts.FromPassages(
        [
            Hit("CRA 2015 s.22", "Statutes", "Time limit", "First passage."),
            Hit("PLAYBOOK-02", "Playbooks", "Repair quotes", "Second passage.", licence: "kerbscope-curated") with { ShortWords = [new PassageWords("One", "Second, in short.", [], null), new PassageWords("Two", "And this.", [], null)], Where = "Not in [Wales](https://example.test/w)." }
        ]);

        Assert.Equal(
            "CRA 2015 s.22 (Time limit), Open Government Licence v3.0: First passage.\nPLAYBOOK-02 (Repair quotes): One: Second, in short. Two: And this. Not in Wales.",
            FactSelection.Join(facts));
        Assert.Equivalent(
            new[]
            {
                new GuidePassage("source.1", [new PassageWords(null, "First passage.", [], null)], null, null, Citation("CRA 2015 s.22", "Time limit", "OGL-3.0")),
                new GuidePassage("source.2", [new PassageWords("One", "Second, in short.", [], null), new PassageWords("Two", "And this.", [], null)], "Second passage.", "Not in [Wales](https://example.test/w).", Citation("PLAYBOOK-02", "Repair quotes", "kerbscope-curated"))
            },
            facts.Select(f => f.Guide),
            strict: true);
    }

    private static RagCitation Citation(string sectionRef, string title, string licence) => new(sectionRef, title, "https://example.test", licence);

    internal static KnowledgeHitDto Hit(
        string sectionRef, string collection, string title, string content, string licence = "OGL-3.0") =>
        new(sectionRef, collection, title, content, 1, Citation(sectionRef, title, licence), null);

    private static DvlaVehicleRecord Vehicle(string tax, string mot) => new(
        "YP17KRI", "FORD", "FIESTA", 2017, "BLUE", "PETROL", 998, 99, "EURO 6", tax, mot, "hatchback",
        MotExpiryDate: new DateOnly(2027, 3, 13));

    private static CraEligibilityReport Rights(CreditCardLiability? liability) => new(
        CraTier.ShortTermRightToReject, 10, 20, liability, "Citation", "Summary.");

    private static MileageAndUlezReport Mileage() => new(UlezStatus.Compliant, "Reason.", false, [], 9000);

    private static MotTestRecord Test(int year, string result, int miles, params MotDefect[] defects) => new(
        $"T{year}", new DateOnly(year, 3, 14), result, miles, defects, new DateOnly(year + 1, 3, 13));

    [Theory]
    [InlineData(RecallStatus.Outstanding, true)]
    [InlineData(RecallStatus.NoneOutstanding, false)]
    [InlineData(RecallStatus.Unknown, false)]
    [InlineData(null, false)]
    public void Mot_AlwaysTellsOfARecallThatStillNeedsFixing(RecallStatus? recall, bool isTold)
    {
        var tested = Profile(new MotTestRecord("1", new DateOnly(2026, 3, 1), "PASSED", 1000, []));
        foreach (var profile in new[] { tested, Profile() })
        {
            var latest = AnswerFacts.FromMot(profile with { Recall = recall }, "live")[0];

            Assert.Equal(isTold, latest.Text.EndsWith("It also shows a safety recall on this car that still needs fixing.", StringComparison.Ordinal));
            Assert.Equal(isTold || profile.Tests.Count == 0, latest.AlwaysShow);
        }
    }

    private static DvsaMotProfile Profile(params MotTestRecord[] tests) => new("YP17KRI", "FORD", "FIESTA", tests);

    private static MotDefect[] Advisories(int count) =>
        [.. Enumerable.Range(1, count).Select(i => new MotDefect($"Advisory {i}", "ADVISORY", "body"))];

    private static AnswerFact Defects(params MotTestRecord[] tests) =>
        AnswerFacts.FromMot(Profile(tests), "mock").Single(f => f.Id == "mot.defects");

    [Theory]
    [InlineData("live-production", "DVLA: ")]
    [InlineData("live-uat", "DVLA (test data): ")]
    [InlineData("mock", "DVLA (sample data): ")]
    [InlineData("unconfigured", "DVLA (source not known): ")]
    public void OnlyARecordThatIsNotLiveSaysSo(string source, string start) =>
        Assert.StartsWith(start, AnswerFacts.FromVehicle(Vehicle("Taxed", "Valid"), source).Text, StringComparison.Ordinal);
}
