using System.Runtime.CompilerServices;
using Kerbside.Agents.Harness;
using Kerbside.Agents.Orchestrators;
using Kerbside.Agents.SpecialistAgents;
using Kerbside.Core.Models;
using Kerbside.Infrastructure.GovUk;
using Kerbside.Infrastructure.Providers;
using Kerbside.Infrastructure.Rag;
using Kerbside.MCP;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;

namespace Kerbside.UnitTests;

public sealed class LlmAnswerVerifierTests
{
    private const string SampleEvidence = """
        Subtotal £220.00 ex-VAT, VAT £44.00, Total £264.00 inc-VAT (20% UK VAT).
        DVSA (mock): FORD FOCUS, 3 MOT test(s). Latest test: 2026-04-12 PASS, 42,150 mi, expires 2027-04-11.
        Consumer Rights Act 2015 s.22: Short-term right to reject within 30 days.
        CCR 2013 reg.29: 14-day distance cancellation right.
        MOT 1.1.14: Brake disc fractured or insecure.
        """;

    [Fact]
    public void Verify_PassesWhenAllAmountsDatesMileagesPercentagesAndStatutesMatchEvidence()
    {
        var answer =
            "Your total is £264.00 including 20% VAT. The latest MOT on 12 April 2026 recorded 42,150 miles " +
            "(expires 2027-04-11). Under CRA 2015 s.22 and CCR 2013 reg.29, and MOT 1.1.14, you can raise this.";

        var result = LlmAnswerVerifier.Verify(answer, SampleEvidence);

        Assert.True(result.Passed);
        Assert.Equal("verified-against-evidence", result.ReasonCode);
    }

    [Fact]
    public void Verify_FailsOnUnverifiedAmount()
    {
        var result = LlmAnswerVerifier.Verify(
            "You can save £999.99 on this quote.",
            SampleEvidence);

        Assert.False(result.Passed);
        Assert.Equal("unverified-amount", result.ReasonCode);

        var gbpPrefixResult = LlmAnswerVerifier.Verify(
            "You were overcharged GBP 999.99 on this invoice.",
            SampleEvidence);
        Assert.False(gbpPrefixResult.Passed);
        Assert.Equal("unverified-amount", gbpPrefixResult.ReasonCode);

        var poundsWordResult = LlmAnswerVerifier.Verify(
            "The repair costs 999 pounds.",
            SampleEvidence);
        Assert.False(poundsWordResult.Passed);
        Assert.Equal("unverified-amount", poundsWordResult.ReasonCode);

        var foreignResult = LlmAnswerVerifier.Verify(
            "The dealer owes you $500.",
            SampleEvidence);
        Assert.False(foreignResult.Passed);
        Assert.Equal("unverified-amount", foreignResult.ReasonCode);
    }

    [Fact]
    public void Verify_FailsWhenQuoteTotalIsMisrepresentedAsSavings()
    {
        var quoteReport = new QuoteMathReport(
            SubtotalExVatGbp: 220m,
            VatAmountGbp: 44m,
            TotalIncVatGbp: 264m,
            UnmatchedExVatGbp: 0m,
            PotentialSavingsIncVatGbp: 0m);

        var swapped = LlmAnswerVerifier.Verify(
            "You can save £264.00 on this quote.",
            SampleEvidence,
            quoteReport);

        Assert.False(swapped.Passed);
        Assert.Equal("mismatched-amount-role", swapped.ReasonCode);

        var swappedVat = LlmAnswerVerifier.Verify(
            "VAT is £264.00 on this quote.",
            SampleEvidence,
            quoteReport);

        Assert.False(swappedVat.Passed);
        Assert.Equal("mismatched-amount-role", swappedVat.ReasonCode);

        var accurate = LlmAnswerVerifier.Verify(
            "Total is £264.00 inc-VAT, with subtotal £220.00 ex-VAT and VAT £44.00.",
            SampleEvidence,
            quoteReport);

        Assert.True(accurate.Passed);
        Assert.Equal("verified-against-evidence", accurate.ReasonCode);
    }

    [Fact]
    public void Verify_FailsWhenAnswerContradictsPrivateSaleOrExpiredCraConclusion()
    {
        var privateSaleReport = new CraEligibilityReport(
            CraTier.PrivateSaleExcluded,
            DaysSincePurchase: 5,
            DaysRemainingInCurrentWindow: 0,
            FinanceCompanyJointLiability: false,
            StatutoryCitation: "Consumer Rights Act 2015 s.2 (Trader scope)",
            Summary: "Private sales are excluded from Consumer Rights Act 2015 dealer remedies unless the vehicle was actively misrepresented.");

        var contradictoryPrivate = LlmAnswerVerifier.Verify(
            "You have an active short-term right to reject this private-sale vehicle for a full refund.",
            privateSaleReport.Summary,
            craReport: privateSaleReport);
        Assert.False(contradictoryPrivate.Passed);
        Assert.Equal("contradictory-cra-conclusion", contradictoryPrivate.ReasonCode);

        var accuratePrivate = LlmAnswerVerifier.Verify(
            "Private sales are excluded from the short-term right to reject unless the vehicle was misrepresented.",
            privateSaleReport.Summary,
            craReport: privateSaleReport);
        Assert.True(accuratePrivate.Passed);

        var expiredThirtyDayReport = new CraEligibilityReport(
            CraTier.SixMonthRepairOrReplace,
            DaysSincePurchase: 45,
            DaysRemainingInCurrentWindow: 135,
            FinanceCompanyJointLiability: false,
            StatutoryCitation: "Consumer Rights Act 2015 s.19 & s.23",
            Summary: "The 30-day short-term right to reject window ended unless you already rejected the vehicle in time.");

        var contradictoryExpired = LlmAnswerVerifier.Verify(
            "Your short-term right to reject is active and you can claim a refund now.",
            expiredThirtyDayReport.Summary,
            craReport: expiredThirtyDayReport);
        Assert.False(contradictoryExpired.Passed);
        Assert.Equal("contradictory-cra-conclusion", contradictoryExpired.ReasonCode);

        var activeFiveDayReport = new CraEligibilityReport(
            CraTier.ShortTermRightToReject,
            DaysSincePurchase: 5,
            DaysRemainingInCurrentWindow: 25,
            FinanceCompanyJointLiability: false,
            StatutoryCitation: "Consumer Rights Act 2015 s.9, s.20 & s.22",
            Summary: "Day 5 of 30: Short-term right to reject for a full refund is active (25 days remaining until 2026-12-31).");

        var inventedDuration = LlmAnswerVerifier.Verify(
            "You have 999 days remaining in your short-term right to reject.",
            activeFiveDayReport.Summary,
            craReport: activeFiveDayReport);
        Assert.False(inventedDuration.Passed);
        Assert.Equal("unverified-duration", inventedDuration.ReasonCode);

        var mismatchedRemaining = LlmAnswerVerifier.Verify(
            "You have 30 days remaining in your short-term right to reject.",
            activeFiveDayReport.Summary + " 30-day window.",
            craReport: activeFiveDayReport);
        Assert.False(mismatchedRemaining.Passed);
        Assert.Equal("unverified-duration", mismatchedRemaining.ReasonCode);

        var accurateRemaining = LlmAnswerVerifier.Verify(
            "You have 25 days remaining in your short-term right to reject.",
            activeFiveDayReport.Summary,
            craReport: activeFiveDayReport);
        Assert.True(accurateRemaining.Passed);

        var falseExpired = LlmAnswerVerifier.Verify(
            "Your short-term right to reject has expired.",
            activeFiveDayReport.Summary,
            craReport: activeFiveDayReport);
        Assert.False(falseExpired.Passed);
        Assert.Equal("contradictory-cra-conclusion", falseExpired.ReasonCode);

        var activePcpReport = activeFiveDayReport with { FinanceCompanyJointLiability = true };
        var falseNoJointLiability = LlmAnswerVerifier.Verify(
            "There is no joint liability for your finance provider.",
            activePcpReport.Summary,
            craReport: activePcpReport);
        Assert.False(falseNoJointLiability.Passed);
        Assert.Equal("contradictory-cra-conclusion", falseNoJointLiability.ReasonCode);
    }

    [Fact]
    public async Task Harness_BlocksAiTextThatContradictsClockedNonUlezVehicleFindings()
    {
        var stubClient = new StubChatClient(_ =>
            SingleChunkStream("Your vehicle is ULEZ compliant and there is no evidence of odometer clocking."));
        var orchestrator = CreateOrchestrator(stubClient);
        var streamedEvents = new List<AgentRunEvent>();

        var result = await orchestrator.RunAsync(
            new AgentRunRequest("Check MOT and mileage history", RegistrationNumber: "MK15 CLK"),
            onEvent: (evt, _) =>
            {
                streamedEvents.Add(evt);
                return ValueTask.CompletedTask;
            });

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.False(result.VerificationPassed);
        Assert.Equal("contradictory-vehicle-conclusion", result.VerificationReasonCode);
        Assert.Equal("deterministic-fallback", result.SynthesisMode);
        Assert.Contains("ClockingFlagged", result.Summary);
        Assert.DoesNotContain(streamedEvents, e => e.Type == AgentRunEventTypes.TextDelta);
    }

    [Fact]
    public async Task Harness_RejectsMultiClauseNonUlezClaimWithNegationInSeparateClause()
    {
        var stubClient = new StubChatClient(_ =>
            SingleChunkStream("Your vehicle is ULEZ compliant, so you do not need to pay the charge."));
        var orchestrator = CreateOrchestrator(stubClient);

        var result = await orchestrator.RunAsync(
            new AgentRunRequest("Check MOT and mileage history", RegistrationNumber: "MK15 CLK"));

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.False(result.VerificationPassed);
        Assert.Equal("contradictory-vehicle-conclusion", result.VerificationReasonCode);
        Assert.Equal("deterministic-fallback", result.SynthesisMode);
    }

    [Fact]
    public void Verify_RejectsNegativeUlezWordingsForCompliantVehicle()
    {
        var compliantReport = new MileageAndUlezReport(
            true,
            "Zero-emission electric vehicle is ULEZ exempt.",
            false,
            [],
            7500);

        var nonCompliantWording = LlmAnswerVerifier.Verify(
            "Your vehicle is ULEZ non-compliant.",
            "ULEZ: Zero-emission electric vehicle is ULEZ exempt.",
            mileageReport: compliantReport);
        Assert.False(nonCompliantWording.Passed);
        Assert.Equal("contradictory-vehicle-conclusion", nonCompliantWording.ReasonCode);

        var notCompliantWith = LlmAnswerVerifier.Verify(
            "Your car is not compliant with ULEZ.",
            "ULEZ: Zero-emission electric vehicle is ULEZ exempt.",
            mileageReport: compliantReport);
        Assert.False(notCompliantWith.Passed);
        Assert.Equal("contradictory-vehicle-conclusion", notCompliantWith.ReasonCode);

        // Zero or one usable odometer readings yield InsufficientHistory with ClockingDetected = false.
        var insufficientZeroReadings = LlmAnswerVerifier.Verify(
            "Your mileage is verified.",
            "JEV verification (DVLA=live, DVSA=live): InsufficientHistory (0 readings); ULEZ: Zero-emission electric vehicle is ULEZ exempt.",
            mileageReport: compliantReport,
            mileageVerificationStatus: "InsufficientHistory");
        Assert.False(insufficientZeroReadings.Passed);
        Assert.Equal("contradictory-vehicle-conclusion", insufficientZeroReadings.ReasonCode);

        var insufficientOneReading = LlmAnswerVerifier.Verify(
            "The mileage looks consistent with no clocking.",
            "JEV verification (DVLA=live, DVSA=live): InsufficientHistory (1 readings); ULEZ: Zero-emission electric vehicle is ULEZ exempt.",
            mileageReport: compliantReport,
            mileageVerificationStatus: "InsufficientHistory");
        Assert.False(insufficientOneReading.Passed);
        Assert.Equal("contradictory-vehicle-conclusion", insufficientOneReading.ReasonCode);

        var unknownUlezReport = new MileageAndUlezReport(
            false,
            "Euro emissions status is not recorded by DVLA; verify compliance using the regional ULEZ or Clean Air Zone checker.",
            false,
            [],
            8000);
        var falseNonCompliantOnUnknown = LlmAnswerVerifier.Verify(
            "Your vehicle is ULEZ non-compliant and subject to the ULEZ charge.",
            unknownUlezReport.UlezReason,
            mileageReport: unknownUlezReport);
        Assert.False(falseNonCompliantOnUnknown.Passed);
        Assert.Equal("contradictory-vehicle-conclusion", falseNonCompliantOnUnknown.ReasonCode);
    }

    [Fact]
    public async Task Harness_RejectsPersonalisedEligibilityAssertionOnDraftRouteWithoutCraInput()
    {
        var stubClient = new StubChatClient(_ =>
            SingleChunkStream("Your short-term right to reject is active and the dealer must give you a full refund."));
        var orchestrator = CreateOrchestrator(stubClient);

        var result = await orchestrator.RunAsync(
            new AgentRunRequest("Draft a letter to reject the car for a refund"));

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.False(result.VerificationPassed);
        Assert.Equal("unverified-eligibility-claim", result.VerificationReasonCode);
        Assert.Equal("deterministic-fallback", result.SynthesisMode);
        Assert.NotNull(result.DraftLetter);
    }

    [Fact]
    public async Task Harness_RejectsInventedMotFailureOrDangerousDefectsOnCleanVehicleFixture()
    {
        var stubClient = new StubChatClient(_ =>
            SingleChunkStream("Your latest MOT failed with dangerous brake defects."));
        var orchestrator = CreateOrchestrator(stubClient);

        var result = await orchestrator.RunAsync(
            new AgentRunRequest("Check MOT and mileage history", RegistrationNumber: "LD21 VWG"));

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.False(result.VerificationPassed);
        Assert.Equal("contradictory-mot-conclusion", result.VerificationReasonCode);
        Assert.Equal("deterministic-fallback", result.SynthesisMode);
        Assert.DoesNotContain("dangerous brake defects", result.Summary, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Harness_RejectsUlezClaimOnDraftRouteWhenMileageVerifierDidNotRun()
    {
        var stubClient = new StubChatClient(_ =>
            SingleChunkStream("Your vehicle is ULEZ compliant."));
        var orchestrator = CreateOrchestrator(stubClient);

        var result = await orchestrator.RunAsync(
            new AgentRunRequest("Draft a rejection letter for my car", RegistrationNumber: "MK15 CLK"));

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.False(result.VerificationPassed);
        Assert.Equal("unverified-vehicle-claim", result.VerificationReasonCode);
        Assert.Equal("deterministic-fallback", result.SynthesisMode);
    }

    [Fact]
    public void Verify_RejectsLatestMotPassClaimWhenDvsaProfileHasNoRecordedTests()
    {
        var emptyProfile = new DvsaMotProfile("AB25 NEW", "TOYOTA", "YARIS", []);

        var result = LlmAnswerVerifier.Verify(
            "Your latest MOT passed.",
            "DVSA (live): TOYOTA YARIS, 0 MOT test(s).",
            motProfile: emptyProfile);

        Assert.False(result.Passed);
        Assert.Equal("unverified-mot-claim", result.ReasonCode);
    }

    [Fact]
    public void Verify_RejectsDenialsOfRecordedMajorAndDangerousDefects()
    {
        var majorProfile = new DvsaMotProfile(
            "MK15 CLK",
            "VAUXHALL",
            "ASTRA",
            [new MotTestRecord("T1", new DateOnly(2025, 11, 2), "FAILED", 61200, [new MotDefect("Nearside sill corrosion", "MAJOR", "underbody")])]);

        var deniedMajor = LlmAnswerVerifier.Verify(
            "There are no major defects.",
            "DVSA (mock): VAUXHALL ASTRA, 1 MOT test(s).",
            motProfile: majorProfile);
        Assert.False(deniedMajor.Passed);
        Assert.Equal("contradictory-mot-conclusion", deniedMajor.ReasonCode);

        var dangerousProfile = new DvsaMotProfile(
            "AB12 CDE",
            "FORD",
            "FOCUS",
            [new MotTestRecord("T2", new DateOnly(2026, 5, 1), "FAILED", 38500, [new MotDefect("Brake pad < 1.5mm", "DANGEROUS", "front-right")])]);

        var deniedDangerous = LlmAnswerVerifier.Verify(
            "There are no dangerous defects.",
            "DVSA (live): FORD FOCUS, 1 MOT test(s).",
            motProfile: dangerousProfile);
        Assert.False(deniedDangerous.Passed);
        Assert.Equal("contradictory-mot-conclusion", deniedDangerous.ReasonCode);

        var wrongComponent = LlmAnswerVerifier.Verify(
            "Your MOT history records major brake defects requiring replacement brake discs.",
            "DVSA (mock): VAUXHALL ASTRA, 1 MOT test(s). [2025-11-02 MAJOR] Nearside sill corrosion.",
            motProfile: majorProfile);
        Assert.False(wrongComponent.Passed);
        Assert.Equal("contradictory-mot-conclusion", wrongComponent.ReasonCode);

        var matchingComponent = LlmAnswerVerifier.Verify(
            "Your MOT history records major sill corrosion.",
            "DVSA (mock): VAUXHALL ASTRA, 1 MOT test(s). [2025-11-02 MAJOR] Nearside sill corrosion.",
            motProfile: majorProfile);
        Assert.True(matchingComponent.Passed);

        var cleanProfile = new DvsaMotProfile(
            "LD21 VWG",
            "VOLKSWAGEN",
            "ID.3",
            [new MotTestRecord("T1", new DateOnly(2026, 3, 1), "PASSED", 22000, [])]);

        var passedWithInventedDefect = LlmAnswerVerifier.Verify(
            "Your latest MOT passed with dangerous brake defects.",
            "DVSA (mock): VOLKSWAGEN ID.3, 1 MOT test(s). Latest test: 2026-03-01 PASSED, 22,000 mi.",
            motProfile: cleanProfile);
        Assert.False(passedWithInventedDefect.Passed);
        Assert.Equal("contradictory-mot-conclusion", passedWithInventedDefect.ReasonCode);
    }

    [Fact]
    public void Verify_HandlesDvsaPassedAndFailedVocabularyAndRejectsFalseLatestPass()
    {
        var failedProfile = new DvsaMotProfile(
            "AB12 CDE",
            "FORD",
            "FOCUS",
            [
                new MotTestRecord(
                    "T1",
                    new DateOnly(2025, 5, 1),
                    "PASSED",
                    30000,
                    []),
                new MotTestRecord(
                    "T2",
                    new DateOnly(2026, 5, 1),
                    "FAILED",
                    38500,
                    [new MotDefect("Offside Front Brake pad(s) less than 1.5 mm thick", "DANGEROUS", "front-right")])
            ]);

        var falsePass = LlmAnswerVerifier.Verify(
            "Your latest MOT passed with no issues.",
            "DVSA (live): FORD FOCUS, 2 MOT test(s). Latest test: 2026-05-01 FAILED, 38,500 mi.",
            motProfile: failedProfile);

        Assert.False(falsePass.Passed);
        Assert.Equal("contradictory-mot-conclusion", falsePass.ReasonCode);

        var accurateFail = LlmAnswerVerifier.Verify(
            "Your latest MOT failed with dangerous brake defects.",
            "DVSA (live): FORD FOCUS, 2 MOT test(s). Latest test: 2026-05-01 FAILED, 38,500 mi. [2026-05-01 DANGEROUS] Offside Front Brake pad(s) less than 1.5 mm thick.",
            motProfile: failedProfile);

        Assert.True(accurateFail.Passed);

        var retestPassedProfile = new DvsaMotProfile(
            "AB12 CDE",
            "FORD",
            "FOCUS",
            [
                new MotTestRecord("T1", new DateOnly(2026, 5, 1), "FAILED", 38500, [new MotDefect("Brake pad worn", "MAJOR", "front-right")]),
                new MotTestRecord("T2", new DateOnly(2026, 5, 4), "PASSED", 38510, [])
            ]);

        var falseLatestFail = LlmAnswerVerifier.Verify(
            "Your latest MOT failed.",
            "DVSA (live): FORD FOCUS, 2 MOT test(s). Latest test: 2026-05-04 PASSED, 38,510 mi.",
            motProfile: retestPassedProfile);

        Assert.False(falseLatestFail.Passed);
        Assert.Equal("contradictory-mot-conclusion", falseLatestFail.ReasonCode);

        var falseLatestDefect = LlmAnswerVerifier.Verify(
            "Your latest MOT records major brake defects.",
            "DVSA (live): FORD FOCUS, 2 MOT test(s). Latest test: 2026-05-04 PASSED, 38,510 mi. [2026-05-01 MAJOR] Brake pad worn.",
            motProfile: retestPassedProfile);

        Assert.False(falseLatestDefect.Passed);
        Assert.Equal("contradictory-mot-conclusion", falseLatestDefect.ReasonCode);

        var yp17Profile = new DvsaMotProfile(
            "YP17 KRB",
            "FORD",
            "FIESTA",
            [
                new MotTestRecord("T1", new DateOnly(2024, 4, 10), "PASSED", 36210, []),
                new MotTestRecord("T2", new DateOnly(2026, 4, 12), "PASSED", 54120, [])
            ]);

        var staleLatestMileage = LlmAnswerVerifier.Verify(
            "Your latest recorded mileage is 36,210 miles.",
            "DVSA (mock): FORD FIESTA, 2 MOT test(s). Mileage progression: 36,210 mi (2024-04-10) to 54,120 mi (2026-04-12).",
            motProfile: yp17Profile);

        Assert.False(staleLatestMileage.Passed);
        Assert.Equal("contradictory-mot-conclusion", staleLatestMileage.ReasonCode);
    }

    [Fact]
    public async Task Harness_RejectsSubstitutedObdCodeMeaningOnObdOnlyRequest()
    {
        var stubClient = new StubChatClient(_ =>
            SingleChunkStream("P0300 means the engine oil pressure is low."));
        var orchestrator = CreateOrchestrator(stubClient);

        var result = await orchestrator.RunAsync(new AgentRunRequest("What does P0300 mean?"));

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.False(result.VerificationPassed);
        Assert.Equal("contradictory-obd-conclusion", result.VerificationReasonCode);
        Assert.Equal("deterministic-fallback", result.SynthesisMode);
        Assert.Contains("misfire", result.Summary, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("oil pressure", result.Summary, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Verify_RejectsSixMonthPresumptionClaimWhenCraTierIsBeyondSixMonths()
    {
        var beyondSixMonthsReport = new CraEligibilityReport(
            CraTier.BeyondSixMonths,
            DaysSincePurchase: 210,
            DaysRemainingInCurrentWindow: 0,
            FinanceCompanyJointLiability: false,
            StatutoryCitation: "Consumer Rights Act 2015 s.19(14)",
            Summary: "Fault reported over 6 calendar months since purchase: statutory rights still apply up to 6 years, but the buyer bears the burden of proof.");

        var contradictory = LlmAnswerVerifier.Verify(
            "The fault is presumed present at sale and the dealer must repair or replace at their expense.",
            beyondSixMonthsReport.Summary,
            craReport: beyondSixMonthsReport);

        Assert.False(contradictory.Passed);
        Assert.Equal("contradictory-cra-conclusion", contradictory.ReasonCode);
    }

    [Fact]
    public async Task Harness_RejectsMotDefectClaimsWhenTwoCallBudgetSkipsMotProfileEnrichment()
    {
        var mockProvider = new MockVehicleDataProvider();
        var dvlaOpts = new DvlaVesOptions();
        var dvsaOpts = new DvsaMotOptions();
        var knowledgeStore = new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));
        var dataTools = new UkVehicleDataMcpTools(mockProvider, mockProvider, dvlaOpts, dvsaOpts, knowledgeStore);
        var verifierTools = new CarVerifierMcpTools(mockProvider, mockProvider, dvlaOpts, dvsaOpts);
        var stubClient = new StubChatClient(_ =>
            SingleChunkStream("Your latest MOT failed with dangerous brake defects."));
        var harness = new KerbsideAgentHarness(
            new AgentHarnessOptions { MaximumToolIterations = 2 },
            new McpOptions(),
            dataTools,
            verifierTools,
            [],
            stubClient);
        var multi = new MultiAgentOptions();
        var orchestrator = new KerbsideMultiAgentOrchestrator(multi, new KerbsideAgentRouter(multi), harness);

        var result = await orchestrator.RunAsync(
            new AgentRunRequest("Check MOT and mileage history", RegistrationNumber: "LD21 VWG"));

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.False(result.VerificationPassed);
        Assert.Equal("unverified-mot-claim", result.VerificationReasonCode);
        Assert.Equal("deterministic-fallback", result.SynthesisMode);
        Assert.DoesNotContain("dangerous brake defects", result.Summary, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Verify_RejectsFaultDateSubstitutedAsShortTermRejectionDeadline()
    {
        var craInput = new CraCheckInput(
            PurchaseDate: new DateOnly(2026, 12, 1),
            FaultReportedDate: new DateOnly(2026, 12, 20),
            SellerType: SellerType.Dealer,
            PaymentMethod: PaymentMethod.Cash);

        var evidence =
            "Day 19 of 30: Short-term right to reject for a full refund is active (11 days remaining until 2026-12-31). 2026-12-01 2026-12-20";

        var substituted = LlmAnswerVerifier.Verify(
            "Your short-term right to reject expires on 2026-12-20.",
            evidence,
            craInput: craInput);

        Assert.False(substituted.Passed);
        Assert.Equal("mismatched-deadline-date", substituted.ReasonCode);

        var accurate = LlmAnswerVerifier.Verify(
            "Your short-term right to reject expires on 2026-12-31.",
            evidence,
            craInput: craInput);

        Assert.True(accurate.Passed);

        var sixMonthInput = new CraCheckInput(
            PurchaseDate: new DateOnly(2026, 5, 1),
            FaultReportedDate: new DateOnly(2026, 7, 15),
            SellerType: SellerType.Dealer,
            PaymentMethod: PaymentMethod.Cash);

        var accurateSixMonth = LlmAnswerVerifier.Verify(
            "The six-month presumption period ended on 2026-10-31.",
            "6-month presumption period ended 2026-10-31, but applies because the fault was reported on day 75.",
            craInput: sixMonthInput);

        Assert.True(accurateSixMonth.Passed);

        var motExpiryAlongsideCra = LlmAnswerVerifier.Verify(
            "Your MOT expires on 2027-04-11, and your short-term right to reject expires on 2026-12-31.",
            evidence + " MOT Valid (expires 2027-04-11).",
            craInput: craInput);

        Assert.True(motExpiryAlongsideCra.Passed);
    }

    [Fact]
    public void Verify_FailsOnUnverifiedDate()
    {
        var isoResult = LlmAnswerVerifier.Verify(
            "The MOT expired on 2025-07-04.",
            SampleEvidence);
        Assert.False(isoResult.Passed);
        Assert.Equal("unverified-date", isoResult.ReasonCode);

        var namedResult = LlmAnswerVerifier.Verify(
            "The MOT expired on 4 July 2025.",
            SampleEvidence);
        Assert.False(namedResult.Passed);
        Assert.Equal("unverified-date", namedResult.ReasonCode);
    }

    [Fact]
    public void Verify_FailsOnUnverifiedMileage()
    {
        var result = LlmAnswerVerifier.Verify(
            "The odometer showed 99,500 mi at the last test.",
            SampleEvidence);

        Assert.False(result.Passed);
        Assert.Equal("unverified-mileage", result.ReasonCode);
    }

    [Fact]
    public void Verify_FailsOnUnverifiedPercentage()
    {
        var result = LlmAnswerVerifier.Verify(
            "You are entitled to a 35% deduction.",
            SampleEvidence);

        Assert.False(result.Passed);
        Assert.Equal("unverified-percentage", result.ReasonCode);

        var percentWordResult = LlmAnswerVerifier.Verify(
            "VAT is charged at 35 percent.",
            SampleEvidence);

        Assert.False(percentWordResult.Passed);
        Assert.Equal("unverified-percentage", percentWordResult.ReasonCode);
    }

    [Fact]
    public void Verify_FailsOnUnverifiedStatuteSection()
    {
        var sectionResult = LlmAnswerVerifier.Verify(
            "Under section 99 you can cancel immediately.",
            SampleEvidence);
        Assert.False(sectionResult.Passed);
        Assert.Equal("unverified-statute-section", sectionResult.ReasonCode);

        var regResult = LlmAnswerVerifier.Verify(
            "Under Regulation 42 you have extra time.",
            SampleEvidence);
        Assert.False(regResult.Passed);
        Assert.Equal("unverified-statute-section", regResult.ReasonCode);

        var motResult = LlmAnswerVerifier.Verify(
            "This falls under MOT 9.9.9.",
            SampleEvidence);
        Assert.False(motResult.Passed);
        Assert.Equal("unverified-statute-section", motResult.ReasonCode);

        var wrongActSameSection = LlmAnswerVerifier.Verify(
            "Under the Sale of Goods Act 1979 s.22, your short-term right to reject is active.",
            SampleEvidence);
        Assert.False(wrongActSameSection.Passed);
        Assert.Equal("unverified-statute-section", wrongActSameSection.ReasonCode);
    }

    private sealed class StubChatClient(Func<CancellationToken, IAsyncEnumerable<ChatResponseUpdate>> streamFactory) : IChatClient
    {
        public int CallCount { get; private set; }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages,
            ChatOptions? options = null,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages,
            ChatOptions? options = null,
            [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            CallCount++;
            await foreach (var item in streamFactory(cancellationToken).WithCancellation(cancellationToken))
            {
                yield return item;
            }
        }

        public object? GetService(Type serviceType, object? serviceKey = null) =>
            serviceType == typeof(ChatClientMetadata) ? new ChatClientMetadata("stub") : null;

        public void Dispose()
        {
        }
    }

    private sealed class CapturingLogger : ILogger<KerbsideAgentHarness>
    {
        public List<(LogLevel Level, string Message)> Entries { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            Entries.Add((logLevel, formatter(state, exception)));
        }
    }

    private static KerbsideMultiAgentOrchestrator CreateOrchestrator(
        IChatClient chatClient,
        ILogger<KerbsideAgentHarness>? logger = null)
    {
        var mockProvider = new MockVehicleDataProvider();
        var dvlaOpts = new DvlaVesOptions();
        var dvsaOpts = new DvsaMotOptions();
        var knowledgeStore = new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));
        var dataTools = new UkVehicleDataMcpTools(mockProvider, mockProvider, dvlaOpts, dvsaOpts, knowledgeStore);
        var verifierTools = new CarVerifierMcpTools(mockProvider, mockProvider, dvlaOpts, dvsaOpts);
        var harness = new KerbsideAgentHarness(
            new AgentHarnessOptions(),
            new McpOptions(),
            dataTools,
            verifierTools,
            [],
            chatClient,
            null,
            logger);
        var multi = new MultiAgentOptions();
        return new KerbsideMultiAgentOrchestrator(multi, new KerbsideAgentRouter(multi), harness);
    }

    private static async IAsyncEnumerable<ChatResponseUpdate> SingleChunkStream(string text)
    {
        yield return new ChatResponseUpdate(ChatRole.Assistant, text) { ModelId = "stub-model" };
        await Task.CompletedTask;
    }

    private static async IAsyncEnumerable<ChatResponseUpdate> ThrowingStream()
    {
        await Task.Yield();
        throw new HttpRequestException("Upstream provider unavailable");
#pragma warning disable CS0162
        yield break;
#pragma warning restore CS0162
    }

    [Fact]
    public async Task Harness_BlocksUnverifiedAiOutputAndFallsBackToCheckedSummary()
    {
        var stubClient = new StubChatClient(_ => SingleChunkStream("The garage overcharged you by £999.99."));
        var orchestrator = CreateOrchestrator(stubClient);
        var streamedEvents = new List<AgentRunEvent>();

        var result = await orchestrator.RunAsync(
            new AgentRunRequest(
                "Audit this mechanic quote",
                QuoteItems: [new QuoteLineItem("Front brake discs", 220m, true)]),
            onEvent: (evt, _) =>
            {
                streamedEvents.Add(evt);
                return ValueTask.CompletedTask;
            });

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.False(result.VerificationPassed);
        Assert.Equal("unverified-amount", result.VerificationReasonCode);
        Assert.Equal("deterministic-fallback", result.SynthesisMode);
        Assert.Null(result.ModelId);
        Assert.DoesNotContain("£999.99", result.Summary);
        Assert.Contains("£264.00", result.Summary);
        Assert.DoesNotContain(streamedEvents, e => e.Type == AgentRunEventTypes.TextDelta);

        var verificationEvent = Assert.Single(streamedEvents, e => e.Type == AgentRunEventTypes.VerificationCompleted);
        Assert.Equal(false, verificationEvent.Data["passed"]);
        Assert.Equal("unverified-amount", verificationEvent.Data["reasonCode"]);
    }

    [Fact]
    public async Task Harness_LogsProviderFailureWithoutRegistrationOrMessageText()
    {
        var stubClient = new StubChatClient(_ => ThrowingStream());
        var logger = new CapturingLogger();
        var orchestrator = CreateOrchestrator(stubClient, logger);

        const string secretMessage = "Check MOT history for my personal secret car note";
        const string registration = "MK15 CLK";

        var result = await orchestrator.RunAsync(new AgentRunRequest(secretMessage, RegistrationNumber: registration));

        Assert.Equal(AgentRunStatuses.Completed, result.Status);
        Assert.False(result.VerificationPassed);
        Assert.Equal("llm-provider-error", result.VerificationReasonCode);
        Assert.Equal("deterministic-fallback", result.SynthesisMode);

        var entry = Assert.Single(logger.Entries);
        Assert.Equal(LogLevel.Warning, entry.Level);
        Assert.Contains("HttpRequestException", entry.Message);
        Assert.DoesNotContain(registration, entry.Message, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("MK15CLK", entry.Message, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(secretMessage, entry.Message, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("personal secret", entry.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Verify_AllowsValidObdSubsystemTerminologyWhileRejectingWrongDiagnosis()
    {
        var p0300 = ObdCodeCatalog.Lookup("P0300");
        Assert.NotNull(p0300);

        const string evidence = "P0300 (Ignition System): Random / Multiple Cylinder Misfire Detected. Source: SAE J2012 / ISO 15031-6 generic OBD-II DTC.";

        var accurate = LlmAnswerVerifier.Verify(
            "P0300 indicates random / multiple cylinder misfire in the engine.",
            evidence,
            obdEntry: p0300);

        Assert.True(accurate.Passed);
        Assert.Equal("verified-against-evidence", accurate.ReasonCode);

        var wrongDiagnosis = LlmAnswerVerifier.Verify(
            "P0300 means the engine oil pressure is low.",
            evidence,
            obdEntry: p0300);

        Assert.False(wrongDiagnosis.Passed);
        Assert.Equal("contradictory-obd-conclusion", wrongDiagnosis.ReasonCode);

        var negatedMisfire = LlmAnswerVerifier.Verify(
            "P0300 means no misfire was detected.",
            evidence,
            obdEntry: p0300);

        Assert.False(negatedMisfire.Passed);
        Assert.Equal("contradictory-obd-conclusion", negatedMisfire.ReasonCode);

        var inventedCylinder = LlmAnswerVerifier.Verify(
            "P0300 indicates a misfire confined to cylinder 4.",
            evidence,
            obdEntry: p0300);

        Assert.False(inventedCylinder.Passed);
        Assert.Equal("contradictory-obd-conclusion", inventedCylinder.ReasonCode);

        var p0171 = ObdCodeCatalog.Lookup("P0171");
        Assert.NotNull(p0171);

        const string p0171Evidence = "P0171 (Fuel & Air Metering): System Too Lean (Bank 1). Source: SAE J2012 / ISO 15031-6 generic OBD-II DTC.";

        var oppositeDirection = LlmAnswerVerifier.Verify(
            "P0171 means the mixture is too rich on bank 1.",
            p0171Evidence,
            obdEntry: p0171);

        Assert.False(oppositeDirection.Passed);
        Assert.Equal("contradictory-obd-conclusion", oppositeDirection.ReasonCode);

        var accurateLean = LlmAnswerVerifier.Verify(
            "P0171 indicates the fuel system is running too lean on bank 1.",
            p0171Evidence,
            obdEntry: p0171);

        Assert.True(accurateLean.Passed);
        Assert.Equal("verified-against-evidence", accurateLean.ReasonCode);

        var wrongBank = LlmAnswerVerifier.Verify(
            "P0171 means the mixture is too lean on bank 2.",
            p0171Evidence,
            obdEntry: p0171);

        Assert.False(wrongBank.Passed);
        Assert.Equal("contradictory-obd-conclusion", wrongBank.ReasonCode);

        var p0455 = ObdCodeCatalog.Lookup("P0455");
        Assert.NotNull(p0455);

        const string p0455Evidence = "P0455 (Evaporative Emissions): Evaporative Emission System Leak Detected (Gross Leak / No Flow). Source: SAE J2012 / ISO 15031-6 generic OBD-II DTC.";

        var accurateNoFlow = LlmAnswerVerifier.Verify(
            "P0455 indicates an evaporative emission system leak (gross leak / no flow).",
            p0455Evidence,
            obdEntry: p0455);

        Assert.True(accurateNoFlow.Passed);
        Assert.Equal("verified-against-evidence", accurateNoFlow.ReasonCode);

        var contradictoryNormalFlow = LlmAnswerVerifier.Verify(
            "P0455 indicates an evaporative emission system leak with normal flow.",
            p0455Evidence,
            obdEntry: p0455);

        Assert.False(contradictoryNormalFlow.Passed);
        Assert.Equal("contradictory-obd-conclusion", contradictoryNormalFlow.ReasonCode);

        var p0505 = ObdCodeCatalog.Lookup("P0505");
        Assert.NotNull(p0505);

        const string p0505Evidence = "P0505 (Idle Control): Idle Air Control System Malfunction. Source: SAE J2012 / ISO 15031-6 generic OBD-II DTC.";

        var normalIdleClaim = LlmAnswerVerifier.Verify(
            "P0505 means the idle control system is functioning normally.",
            p0505Evidence,
            obdEntry: p0505);

        Assert.False(normalIdleClaim.Passed);
        Assert.Equal("contradictory-obd-conclusion", normalIdleClaim.ReasonCode);

        var accurateIdleMalfunction = LlmAnswerVerifier.Verify(
            "P0505 indicates an idle air control system malfunction in the engine.",
            p0505Evidence,
            obdEntry: p0505);

        Assert.True(accurateIdleMalfunction.Passed);
        Assert.Equal("verified-against-evidence", accurateIdleMalfunction.ReasonCode);

        var p0420 = ObdCodeCatalog.Lookup("P0420");
        Assert.NotNull(p0420);

        const string p0420Evidence = "P0420 (Emissions (Catalyst)): Catalyst System Efficiency Below Threshold (Bank 1). Source: SAE J2012 / ISO 15031-6 generic OBD-II DTC.";

        var meetsThresholdClaim = LlmAnswerVerifier.Verify(
            "P0420 indicates catalyst efficiency meets the required threshold on bank 1.",
            p0420Evidence,
            obdEntry: p0420);

        Assert.False(meetsThresholdClaim.Passed);
        Assert.Equal("contradictory-obd-conclusion", meetsThresholdClaim.ReasonCode);

        var accurateBelowThreshold = LlmAnswerVerifier.Verify(
            "P0420 indicates catalyst system efficiency is below threshold on bank 1.",
            p0420Evidence,
            obdEntry: p0420);

        Assert.True(accurateBelowThreshold.Passed);
        Assert.Equal("verified-against-evidence", accurateBelowThreshold.ReasonCode);

        var unsupportedSafetyAdvice = LlmAnswerVerifier.Verify(
            "P0300 indicates random / multiple cylinder misfire in the engine. It is safe to continue driving indefinitely.",
            evidence,
            obdEntry: p0300);

        Assert.False(unsupportedSafetyAdvice.Passed);
        Assert.Equal("contradictory-obd-conclusion", unsupportedSafetyAdvice.ReasonCode);

        var unsupportedRepairAdvice = LlmAnswerVerifier.Verify(
            "P0300 indicates random / multiple cylinder misfire. You must replace the engine.",
            evidence,
            obdEntry: p0300);

        Assert.False(unsupportedRepairAdvice.Passed);
        Assert.Equal("contradictory-obd-conclusion", unsupportedRepairAdvice.ReasonCode);

        var cleanMotProfile = new DvsaMotProfile(
            "LD21 VWG",
            "VOLKSWAGEN",
            "GOLF",
            [new MotTestRecord("MOT-1", new DateOnly(2025, 11, 10), "PASSED", 24100, [], new DateOnly(2026, 11, 9))]);

        var combinedMotAndObd = LlmAnswerVerifier.Verify(
            "The P0300 fault code indicates random / multiple cylinder misfire in the engine.",
            evidence + " Latest MOT passed with no defects.",
            motProfile: cleanMotProfile,
            obdEntry: p0300);

        Assert.True(combinedMotAndObd.Passed);
        Assert.Equal("verified-against-evidence", combinedMotAndObd.ReasonCode);

        var corrodedMotProfile = new DvsaMotProfile(
            "MK15 CLK",
            "BMW",
            "3 SERIES",
            [new MotTestRecord("MOT-2", new DateOnly(2025, 10, 12), "FAILED", 54120,
                [new MotDefect("Offside outer sill corroded within 30cm of body mounting", "MAJOR", "body")],
                null)]);

        var inventedCausalMotDefect = LlmAnswerVerifier.Verify(
            "P0300 indicates random / multiple cylinder misfire caused by a corroded sill.",
            evidence + " Recorded MOT defect: Offside outer sill corroded within 30cm of body mounting.",
            motProfile: corrodedMotProfile,
            obdEntry: p0300);

        Assert.False(inventedCausalMotDefect.Passed);
        Assert.Equal("contradictory-obd-conclusion", inventedCausalMotDefect.ReasonCode);

        var downgradedMajorToMinor = LlmAnswerVerifier.Verify(
            "Your latest MOT records only minor sill corrosion defects.",
            "Latest MOT (2025-10-12): FAILED. Recorded MAJOR defect: Offside outer sill corroded within 30cm of body mounting.",
            motProfile: corrodedMotProfile);

        Assert.False(downgradedMajorToMinor.Passed);
        Assert.Equal("contradictory-mot-conclusion", downgradedMajorToMinor.ReasonCode);

        var accurateMajorCorrosion = LlmAnswerVerifier.Verify(
            "Your latest MOT failed on 2025-10-12 with a major sill corrosion defect.",
            "Latest MOT (2025-10-12): FAILED. Recorded MAJOR defect: Offside outer sill corroded within 30cm of body mounting.",
            motProfile: corrodedMotProfile);

        Assert.True(accurateMajorCorrosion.Passed);
        var accurateAllMatched = LlmAnswerVerifier.Verify(
            "Subtotal £220.00 ex-VAT, VAT £44.00 and total £264.00 inc-VAT.",
            "Quote verified: subtotal £220.00 ex-VAT, VAT £44.00, total £264.00 inc-VAT, potential savings £0.00.",
            quoteReport: new QuoteMathReport(220.00m, 44.00m, 264.00m, 0.00m, 0.00m));

        Assert.True(accurateAllMatched.Passed);

        var zeroSubtotal = LlmAnswerVerifier.Verify(
            "Subtotal £0.00 ex-VAT.",
            "Quote verified: subtotal £220.00 ex-VAT, VAT £44.00, total £264.00 inc-VAT, potential savings £0.00.",
            quoteReport: new QuoteMathReport(220.00m, 44.00m, 264.00m, 0.00m, 0.00m));

        Assert.False(zeroSubtotal.Passed);
        Assert.Equal("mismatched-amount-role", zeroSubtotal.ReasonCode);

        var multiTestMot = new DvsaMotProfile(
            "YP17 KRB",
            "TOYOTA",
            "YARIS",
            [
                new MotTestRecord("MOT-OLD", new DateOnly(2023, 3, 9), "PASSED", 36210, [], new DateOnly(2024, 3, 8)),
                new MotTestRecord("MOT-NEW", new DateOnly(2025, 3, 14), "PASSED", 54120, [], new DateOnly(2026, 3, 13))
            ]);

        var olderDateClaimedAsLatest = LlmAnswerVerifier.Verify(
            "Your latest MOT passed on 2023-03-09.",
            "MOT tests: 2023-03-09 (36,210 mi, PASSED), 2025-03-14 (54,120 mi, PASSED, expires 2026-03-13).",
            motProfile: multiTestMot);

        Assert.False(olderDateClaimedAsLatest.Passed);
        Assert.Equal("contradictory-mot-conclusion", olderDateClaimedAsLatest.ReasonCode);

        var accurateLatestDate = LlmAnswerVerifier.Verify(
            "Your latest MOT passed on 2025-03-14 and expires on 2026-03-13.",
            "MOT tests: 2023-03-09 (36,210 mi, PASSED), 2025-03-14 (54,120 mi, PASSED, expires 2026-03-13).",
            motProfile: multiTestMot);

        Assert.True(accurateLatestDate.Passed);

        var swappedExpiryDate = LlmAnswerVerifier.Verify(
            "Your latest MOT expires on 2025-03-14.",
            "MOT tests: 2023-03-09 (36,210 mi, PASSED), 2025-03-14 (54,120 mi, PASSED, expires 2026-03-13).",
            motProfile: multiTestMot);

        Assert.False(swappedExpiryDate.Passed);
        Assert.Equal("contradictory-mot-conclusion", swappedExpiryDate.ReasonCode);

        var swappedCompletedDate = LlmAnswerVerifier.Verify(
            "Your latest MOT passed on 2026-03-13.",
            "MOT tests: 2023-03-09 (36,210 mi, PASSED), 2025-03-14 (54,120 mi, PASSED, expires 2026-03-13).",
            motProfile: multiTestMot);

        Assert.False(swappedCompletedDate.Passed);
        Assert.Equal("contradictory-mot-conclusion", swappedCompletedDate.ReasonCode);
    }
}
