using System.Globalization;
using System.ComponentModel;
using System.Reflection;
using System.Text.Json;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.Infrastructure.Rag;
using Kerbscope.MCP;

namespace Kerbscope.UnitTests;

public sealed class McpToolsTests
{
    private sealed class FixedTimeProvider(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => utcNow;
    }

    private static (UkVehicleDataMcpTools DataTools, CarVerifierMcpTools VerifierTools) CreateMockTools(TimeProvider? timeProvider = null)
    {
        var mockProvider = new MockVehicleDataProvider();
        var dvlaOpts = new DvlaVesOptions();
        var dvsaOpts = new DvsaMotOptions();
        var knowledgeStore = new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));

        var dataTools = new UkVehicleDataMcpTools(mockProvider, mockProvider, dvlaOpts, dvsaOpts, knowledgeStore, timeProvider);
        var verifierTools = new CarVerifierMcpTools(mockProvider, mockProvider, dvlaOpts, dvsaOpts, timeProvider);
        return (dataTools, verifierTools);
    }

    [Fact]
    public void EveryAllowedTool_IsOfferedToOtherAiApps()
    {
        var offered = McpServerToolRegistry.BuildAllowedTools(new McpOptions()).Select(t => t.ProtocolTool.Name);

        Assert.Equal(McpOptions.DefaultAllowedTools.Order(), offered.Order());
    }

    [Fact]
    public async Task VerifyPcpDeal_GivesTheSumsOrNamesTheWrongFigure()
    {
        var (_, tools) = CreateMockTools();

        var good = await tools.VerifyPcpDealAsync(
            2000m, 295m, 48, 6500m, dealerContributionGbp: 500m, feeAtEndGbp: 10m,
            cashPriceGbp: 18000m, printedTotalGbp: 23170m, paymentsMade: 22, paymentsMissed: 2);

        Assert.Null(good.Error);
        Assert.Equal(23170m, good.Report!.TotalPayableGbp);
        Assert.Equal(2595m, good.Report.EarlyEnd.MayOweGbp);

        var bad = await tools.VerifyPcpDealAsync(1500m, -315m, 48, 0m);

        Assert.Null(bad.Report);
        Assert.Equal("MonthlyPaymentGbp: Enter an amount of 0 or more, such as 295 or 295.50.", bad.Error);
    }

    [Fact]
    public async Task DvlaVesLookup_ReturnsVehicleWithOglLicenceAndSerializesNullError()
    {
        var (dataTools, _) = CreateMockTools();

        var result = await dataTools.DvlaVesLookupAsync("yp17 kri");
        Assert.True(result.Found);
        Assert.NotNull(result.Vehicle);
        Assert.Equal("FORD", result.Vehicle.Make);
        Assert.Equal("mock", result.Source);
        Assert.Contains("Open Government Licence v3.0", result.Licence);
        Assert.Null(result.Error);

        // Course MCP tip: structured results must explicitly include "Error": null when serialized.
        var json = JsonSerializer.Serialize(result);
        Assert.Contains("\"Error\":null", json);

        var missing = await dataTools.DvlaVesLookupAsync("ZZ99 ZZZ");
        Assert.False(missing.Found);
        Assert.Null(missing.Vehicle);
        Assert.Equal("We could not find that number plate. Check it and try again.", missing.Error);
    }

    [Fact]
    public async Task DvsaMotHistory_ReturnsTestsInMockModeAndFailsExplicitlyWhenUnconfigured()
    {
        var (dataTools, _) = CreateMockTools();
        var ok = await dataTools.DvsaMotHistoryAsync("YP17 KRI");
        Assert.True(ok.Found);
        Assert.True(ok.TestCount >= 2);
        Assert.Equal("mock", ok.Source);
        Assert.Null(ok.Error);

        var partialDvlaOpts = new DvlaVesOptions { ProductionApiKey = "live-key" };
        var emptyDvsaOpts = new DvsaMotOptions();
        var knowledgeStore = new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));
        var unconfiguredTools = new UkVehicleDataMcpTools(
            new UnconfiguredDvlaVesClient(),
            new UnconfiguredDvsaMotClient(),
            partialDvlaOpts,
            emptyDvsaOpts,
            knowledgeStore);

        var unconfigured = await unconfiguredTools.DvsaMotHistoryAsync("YP17 KRI");
        Assert.False(unconfigured.Found);
        Assert.Equal("unconfigured", unconfigured.Source);
        Assert.Contains("not configured", unconfigured.Error);
    }

    [Fact]
    public async Task LookupObdCode_ReturnsStandardSourceAndGroundedMotEvidenceOnlyWhenBackedByCorpus()
    {
        var (dataTools, _) = CreateMockTools();

        var p0420 = await dataTools.LookupObdCodeAsync(" p0420 ");
        Assert.True(p0420.Found);
        Assert.NotNull(p0420.Entry);
        Assert.Equal("P0420", p0420.Entry.Code);
        Assert.Contains("Catalyst", p0420.Entry.Description);
        Assert.Equal(ObdCodeCatalog.StandardAttribution, p0420.Entry.StandardSource);
        Assert.Null(p0420.MotEvidence);
        Assert.Null(p0420.Error);

        var p2002 = await dataTools.LookupObdCodeAsync("P2002");
        Assert.True(p2002.Found);
        Assert.NotNull(p2002.Entry);
        Assert.Equal("MOT 8.2.2", p2002.Entry.MotManualSectionRef);
        Assert.NotNull(p2002.MotEvidence);
        Assert.Equal("MOT 8.2.2", p2002.MotEvidence.SectionRef);
        Assert.Equal("OGL-3.0", p2002.MotEvidence.Citation.Licence);
        Assert.Contains("gov.uk", p2002.MotEvidence.Citation.CanonicalUrl);
        Assert.Null(p2002.Error);

        var unknown = await dataTools.LookupObdCodeAsync("P9999");
        Assert.False(unknown.Found);
        Assert.Null(unknown.Entry);
        Assert.Null(unknown.MotEvidence);
        Assert.Contains("P9999", unknown.Error);
    }

    [Fact]
    public async Task SearchUkKnowledge_ReturnsGroundedOglCitations()
    {
        var (dataTools, _) = CreateMockTools();

        var result = await dataTools.SearchUkKnowledgeAsync("short term right to reject 30 days", topK: 3);
        Assert.Null(result.Error);
        Assert.NotEmpty(result.Hits);
        Assert.All(result.Hits, hit => Assert.False(string.IsNullOrWhiteSpace(hit.Citation.Title)));
    }

    /// <summary>"Missing" is also how people say that an engine runs badly. The rule on the filter needs the filter.</summary>
    [Theory]
    [InlineData("my diesel is missing", false)]
    [InlineData("diesel with a missing exhaust", false)]
    [InlineData("is a missing exhaust an MOT fail", false)]
    [InlineData("the dpf is missing", true)]
    [InlineData("emissions equipment missing on my car", true)]
    [InlineData("catalytic converter removed MOT fail?", true)]
    [InlineData("someone removed the particulate filter", true)]
    [InlineData("smoke from my diesel, and something is missing", true)]
    [InlineData("diesel failed on emissions", true)]
    [InlineData("What does MOT 8.2.2 say about a missing one?", true)]
    public async Task SearchUkKnowledge_GivesTheRuleOnTheDieselFilterOnlyWhenTheQuestionNamesIt(string question, bool isFound)
    {
        var (dataTools, _) = CreateMockTools();
        var hits = (await dataTools.SearchUkKnowledgeAsync(question)).Hits;

        Assert.Equal(isFound, hits.Any(hit => hit.SectionRef == "MOT 8.2.2"));
        // Nothing worse takes its place.
        Assert.True(isFound || hits.Count == 0);
    }

    [Fact]
    public async Task SearchForOtherAgents_HasNoMarkdown()
    {
        var (dataTools, _) = CreateMockTools();

        foreach (var question in new[] { "MOT 5.2.3 tyre", "MOT 8.2.2 dpf removed", "Does my car meet the ULEZ standard?", "What does section 75 say?" })
        {
            var json = JsonSerializer.Serialize(await dataTools.SearchForOtherAgentsAsync(question, topK: 10));

            Assert.Contains("https://", json, StringComparison.Ordinal);
            Assert.DoesNotContain("](http", json, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task SearchUkKnowledge_GivesTheShortWordsOfThePartBesideTheFullText()
    {
        var (dataTools, _) = CreateMockTools();

        var tyre = (await dataTools.SearchUkKnowledgeAsync("There is a bulge in my tyre", topK: 1)).Hits.Single();
        var law = (await dataTools.SearchUkKnowledgeAsync("What does section 22 say?", topK: 1)).Hits.Single();

        Assert.StartsWith("A lump, bulge or tear is Dangerous", Assert.Single(tyre.ShortWords!).Words, StringComparison.Ordinal);
        Assert.StartsWith("DVSA MOT Inspection Manual Section 5.2.3", tyre.Content, StringComparison.Ordinal);
        Assert.Equal(["How long", "If you ask for a repair"], law.ShortWords!.Select(part => part.Title));
    }

    // The rates of vehicle tax change each April. Then the amounts stop by themselves, and the other words stay (#539).
    // To renew them, read https://www.gov.uk/vehicle-tax-rate-tables and change uk-rules/vehicle-tax-ved.md and this test.
    [Theory]
    [InlineData("2027-03-31T22:59:59Z", true)]
    [InlineData("2027-03-31T23:00:00Z", false)] // Midnight in the UK, on summer time.
    [InlineData("2028-01-01T12:00:00Z", false)]
    public async Task SearchUkKnowledge_StopsTheTaxAmountsAfterTheirLastDay(string now, bool shows)
    {
        var clock = new FixedClock(DateTimeOffset.Parse(now, CultureInfo.InvariantCulture));
        var (dataTools, _) = CreateMockTools(clock);

        foreach (var question in new[] { "How much is the road tax?", "What is the Expensive Car Supplement?" })
        {
            var tax = (await dataTools.SearchUkKnowledgeAsync(question, topK: 1)).Hits.Single();

            Assert.Equal("UK-VED-V149", tax.SectionRef);
            Assert.Equal(shows, tax.ShortWords![0].Words.EndsWith(" Until 31 March 2027, the standard rate is £200 a year, and the extra is £440 a year.", StringComparison.Ordinal));
            Assert.Equal(shows, string.Join(' ', tax.ShortWords).Contains("£440", StringComparison.Ordinal));
        }
    }

    [Fact]
    public async Task SearchUkKnowledge_GivesTheOfficialPagesOfThePart()
    {
        var (dataTools, _) = CreateMockTools();

        var complaint = (await dataTools.SearchUkKnowledgeAsync("The garage ignores my complaint, can the Motor Ombudsman help?", topK: 1)).Hits.Single();
        Assert.Equal("https://www.themotorombudsman.org/consumers/make-a-complaint/", complaint.Citation.CanonicalUrl);
        Assert.Equal(["The business has not signed up? Get free advice.", null], complaint.ShortWords!.Select(part => part.FreeAdvice));
        Assert.Equal("https://www.financial-ombudsman.org.uk/consumers/how-to-complain", Assert.Single(complaint.ShortWords![1].Links).Url);

        var zone = (await dataTools.SearchUkKnowledgeAsync("Does my petrol car meet the ULEZ standard?", topK: 1)).Hits.Single();
        Assert.Equal(["www.gov.uk", "tfl.gov.uk", "vehicleemissionscheck.service.gov.scot"], zone.ShortWords!.SelectMany(part => part.Links).Select(link => new Uri(link.Url).Host));
    }

    [Fact]
    public async Task VerifyMileageAndUlez_CatchesClockingAndVerifiesCleanHistory()
    {
        var (_, verifierTools) = CreateMockTools();

        var clocked = await verifierTools.VerifyMileageAndUlezAsync("MK15 CLI");
        Assert.True(clocked.Found);
        Assert.Equal("ClockingFlagged", clocked.MileageVerificationStatus);
        Assert.NotNull(clocked.Report);
        Assert.True(clocked.Report.ClockingDetected);
        Assert.False(clocked.Report.UlezCompliant);

        var clean = await verifierTools.VerifyMileageAndUlezAsync("YP17 KRI");
        Assert.True(clean.Found);
        Assert.Equal("NoDropFound", clean.MileageVerificationStatus);
        Assert.NotNull(clean.Report);
        Assert.False(clean.Report.ClockingDetected);
        Assert.True(clean.Report.UlezCompliant);
    }

    [Theory]
    [InlineData("FOCUS", UlezStatus.ProbablyNotCompliant)]
    [InlineData("TRANSIT CUSTOM", UlezStatus.Unknown)]
    public async Task TheUlezEstimateUsesTheModelFromTheMotRecord(string motModel, UlezStatus expected)
    {
        var provider = new NoEuroStatusProvider(motModel);
        var tools = new CarVerifierMcpTools(provider, provider, new DvlaVesOptions(), new DvsaMotOptions());

        var result = await tools.VerifyMileageAndUlezAsync("AB12 CDE");

        Assert.Equal(expected, result.Report!.UlezStatus);
    }

    [Theory]
    [InlineData("2026-03-14 2026-03-14", "InsufficientHistory", "the mileage readings are too close together to show a pattern")]
    [InlineData("2024-03-14 2025-03-14 2026-03-14x", "InsufficientHistory", "the newest MOT has no mileage reading")]
    [InlineData("2025-03-14 2026-03-14", "NoDropFound", null)]
    [InlineData("2026-03-14 2026-03-14-", "ClockingFlagged", null)]
    [InlineData(null, "NotChecked", null)]
    public async Task TheMileageStatusGivesAReasonOnlyWhenReadingsCannotBeCompared(string? days, string status, string? gap)
    {
        // An "x" marks a test with no reading, and a last "-" a lower one. Null means no MOT history.
        var tests = days?.Split(' ')
            .Select(day => new MotTestRecord(
                day,
                DateOnly.Parse(day[..10], CultureInfo.InvariantCulture),
                "PASSED",
                day.Length > 10 && day[10] == '-' ? 30_000 : 40_000,
                [],
                OdometerAvailable: !day.EndsWith('x')))
            .ToArray();
        var provider = new NoEuroStatusProvider("FOCUS", tests, hasProfile: tests is not null);
        var tools = new CarVerifierMcpTools(provider, provider, new DvlaVesOptions(), new DvsaMotOptions());

        var result = await tools.VerifyMileageAndUlezAsync("AB12 CDE");

        Assert.Equal(status, result.MileageVerificationStatus);
        Assert.Equal(gap, result.MileageGap);
    }

    private sealed class NoEuroStatusProvider(
        string motModel, IReadOnlyList<MotTestRecord>? tests = null, bool hasProfile = true) : IDvlaVesClient, IDvsaMotClient
    {
        public Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default) =>
            Task.FromResult<DvlaVehicleRecord?>(new(
                registrationNumber, "FORD", "Unknown", 2013, "BLUE", "DIESEL", 1598, 120, "Unknown", "Taxed", "Valid", "unknown",
                MonthOfFirstRegistration: "2013-09"));

        public Task<IReadOnlyList<MotTestRecord>> GetMotHistoryAsync(string registrationNumber, CancellationToken ct = default) =>
            Task.FromResult(tests ?? []);

        public Task<DvsaMotProfile?> GetVehicleMotProfileAsync(string registrationNumber, CancellationToken ct = default) =>
            Task.FromResult<DvsaMotProfile?>(hasProfile ? new(registrationNumber, "FORD", motModel, tests ?? []) : null);
    }

    [Fact]
    public async Task VerifyQuoteMath_CalculatesTwentyPercentVatAndRejectsNegativeAmounts()
    {
        var (_, verifierTools) = CreateMockTools();

        var items = new List<QuoteLineItem>
        {
            new("Front brake discs and pads", 220m, true),
            new("Unmatched coolant flush", 145m, false)
        };

        var result = await verifierTools.VerifyQuoteMathAsync(items);
        Assert.Null(result.Error);
        Assert.NotNull(result.Report);
        Assert.Equal(365m, result.Report.SubtotalExVatGbp);
        Assert.Equal(73m, result.Report.VatAmountGbp);
        Assert.Equal(438m, result.Report.TotalIncVatGbp);
        Assert.Equal(174m, result.Report.PotentialSavingsIncVatGbp);

        var invalid = await verifierTools.VerifyQuoteMathAsync([new("Bad item", -10m, true)]);
        Assert.Null(invalid.Report);
        Assert.NotNull(invalid.Error);
    }

    [Fact]
    public async Task VerifyCraEligibility_AppliesThirtyDayRuleAndPrivateSaleExclusion()
    {
        var fixedClock = new FixedTimeProvider(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero));
        var (_, verifierTools) = CreateMockTools(fixedClock);

        var dealerPcp = await verifierTools.VerifyCraEligibilityAsync(
            "2026-12-01", "2026-12-15", SellerType.Dealer, PaymentMethod.PcpFinance);
        Assert.Null(dealerPcp.Error);
        Assert.NotNull(dealerPcp.Report);
        Assert.Equal(CraTier.ShortTermRightToReject, dealerPcp.Report.Tier);
        Assert.Equal(11, dealerPcp.Report.DaysRemainingInCurrentWindow);
        Assert.Equal(CreditCardLiability.NotCreditCard, dealerPcp.Report.CreditCardLiability);

        var card = await verifierTools.VerifyCraEligibilityAsync(
            "2026-12-01", "2026-12-15", SellerType.Dealer, PaymentMethod.CreditCard, 9500m);
        Assert.Equal(CreditCardLiability.Applies, card.Report!.CreditCardLiability);

        var badPrice = await verifierTools.VerifyCraEligibilityAsync(
            "2026-12-01", "2026-12-15", SellerType.Dealer, PaymentMethod.CreditCard, 0m);
        Assert.Null(badPrice.Report);
        Assert.Equal("Cash price must be greater than zero.", badPrice.Error);

        var expiredWindow = await verifierTools.VerifyCraEligibilityAsync(
            "2026-01-01", "2026-01-10", SellerType.Dealer, PaymentMethod.Cash);
        Assert.Null(expiredWindow.Error);
        Assert.NotNull(expiredWindow.Report);
        Assert.Equal(CraTier.SixMonthRepairOrReplace, expiredWindow.Report.Tier);
        Assert.Equal(0, expiredWindow.Report.DaysRemainingInCurrentWindow);
        Assert.Contains("window ended on 2026-01-31", expiredWindow.Report.Summary, StringComparison.OrdinalIgnoreCase);

        var privateSale = await verifierTools.VerifyCraEligibilityAsync(
            "2026-12-01", "2026-12-15", SellerType.Private, PaymentMethod.Cash);
        Assert.Null(privateSale.Error);
        Assert.NotNull(privateSale.Report);
        Assert.Equal(CraTier.PrivateSaleExcluded, privateSale.Report.Tier);
        Assert.Null(privateSale.Report.CreditCardLiability);

        var badDates = await verifierTools.VerifyCraEligibilityAsync(
            "2026-12-15", "2026-12-01", SellerType.Dealer, PaymentMethod.Cash);
        Assert.Null(badDates.Report);
        Assert.Contains("cannot precede", badDates.Error);

        // 2026-12-21 is tomorrow for the fixed clock.
        var futureFault = await verifierTools.VerifyCraEligibilityAsync(
            "2026-12-01", "2026-12-21", SellerType.Dealer, PaymentMethod.Cash);
        Assert.Null(futureFault.Report);
        Assert.Contains("cannot be in the future", futureFault.Error);
    }

    [Fact]
    public void McpResourcesAndOptions_PublishCapabilitiesAndValidateFailClosed()
    {
        var options = new McpOptions();
        options.Validate();

        var resources = new KerbscopeMcpResources(options);
        using var doc = JsonDocument.Parse(resources.GetCapabilities());
        Assert.Equal("Kerbscope", doc.RootElement.GetProperty("service").GetString());
        Assert.Equal("Streamable HTTP", doc.RootElement.GetProperty("transport").GetString());
        Assert.Equal(8, doc.RootElement.GetProperty("tools").GetArrayLength());

        var duplicateTools = new McpOptions { AllowedTools = ["dvla_ves_lookup", "dvla_ves_lookup"] };
        Assert.Throws<InvalidOperationException>(() => duplicateTools.Validate());

        var badUrl = new McpOptions { ServerUrl = "not-a-url" };
        Assert.Throws<InvalidOperationException>(() => badUrl.Validate());

        var unknownTool = new McpOptions { AllowedTools = ["drop_database"] };
        Assert.Throws<InvalidOperationException>(() => unknownTool.Validate());
    }

    [Fact]
    public async Task EmptyQuoteCannotGiveAZeroTotal()
    {
        var (_, tools) = CreateMockTools();
        var result = await tools.VerifyQuoteMathAsync([]);
        Assert.Null(result.Report);
        Assert.NotNull(result.Error);
    }

    [Theory]
    [InlineData("2025-02-29", "2025-03-01", "purchaseDate")]
    [InlineData("2024-02-29", "2025-02-29", "faultReportedDate")]
    public async Task ImpossibleDateNamesTheFieldWithoutGivingAdvice(string purchase, string fault, string field)
    {
        var (_, tools) = CreateMockTools();
        var result = await tools.VerifyCraEligibilityAsync(purchase, fault, SellerType.Dealer, PaymentMethod.Cash);
        Assert.Null(result.Report);
        Assert.Contains(field, result.Error, StringComparison.Ordinal);
    }

    [Fact]
    public void TheRightsCheckTellsOtherAssistantsThatARepairIsNotOnlyForDay31()
    {
        var method = typeof(CarVerifierMcpTools).GetMethod(nameof(CarVerifierMcpTools.VerifyCraEligibilityAsync))!;
        var description = method.GetCustomAttribute<DescriptionAttribute>()!.Description;

        // Section 23 has no first day, and section 19(14) counts from the day of delivery (#593).
        Assert.Contains("repair or replacement s.23", description, StringComparison.Ordinal);
        Assert.Contains("a fault within six months of the day of delivery is presumed present on that day s.19(14)", description, StringComparison.Ordinal);
        Assert.DoesNotContain("31 days", description, StringComparison.Ordinal);
    }

    private sealed class FixedClock(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }
}
