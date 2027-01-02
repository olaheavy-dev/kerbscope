using System.Globalization;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.UnitTests;

public sealed class QuoteCheckTests
{
    private static QuoteCheckLine Line(decimal amount, bool noVat = false) => new("Work", amount, noVat);

    private static QuoteCheckReport Check(
        QuoteVatMode mode, decimal? statedVat, decimal? statedTotal, params QuoteCheckLine[] lines) =>
        QuoteCheck.Check(new QuoteCheckRequest(lines, mode, statedVat, statedTotal));

    [Fact]
    public void VatAddedAtTheEnd_AddsUp()
    {
        var report = Check(QuoteVatMode.Added, 64.20m, 385.20m, Line(180m), Line(141m));

        Assert.Equal(321m, report.SubtotalExVatGbp);
        Assert.Equal(64.20m, report.VatAmountGbp);
        Assert.Equal(385.20m, report.TotalGbp);
        Assert.Equal(0m, report.TotalDifferenceGbp);
        Assert.Equal(QuoteCheckResult.Matches, report.Result);
    }

    [Theory]
    [InlineData(480, 9480)]
    [InlineData(300, -8520)]
    public void ATotalThatDoesNotMatch_ShowsTheDifference(int stated, int differenceInPence)
    {
        var report = Check(QuoteVatMode.Added, null, stated, Line(180m), Line(141m));

        Assert.Equal(differenceInPence / 100m, report.TotalDifferenceGbp);
        Assert.Null(report.VatDifferenceGbp);
        Assert.Equal(QuoteCheckResult.WrongTotal, report.Result);
    }

    [Fact]
    public void AWrongVatLine_IsFoundEvenWhenTheTotalMatches()
    {
        var report = Check(QuoteVatMode.Added, 30m, 120m, Line(100m));

        Assert.Equal(10m, report.VatDifferenceGbp);
        Assert.Equal(0m, report.TotalDifferenceGbp);
        Assert.Equal(QuoteCheckResult.WrongVat, report.Result);
    }

    [Fact]
    public void PricesWithVat_AreNotTaxedAgain()
    {
        var report = Check(QuoteVatMode.Included, 20m, 174.85m, Line(120m), Line(54.85m, noVat: true));

        Assert.Equal(154.85m, report.SubtotalExVatGbp);
        Assert.Equal(20m, report.VatAmountGbp);
        Assert.Equal(174.85m, report.TotalGbp);
        Assert.Equal(QuoteCheckResult.Matches, report.Result);
    }

    [Fact]
    public void NoVat_AddsNothing()
    {
        var report = Check(QuoteVatMode.None, null, 250m, Line(200m), Line(50m));

        Assert.Equal(0m, report.VatAmountGbp);
        Assert.Equal(250m, report.TotalGbp);
        Assert.Equal(QuoteCheckResult.Matches, report.Result);
    }

    [Fact]
    public void ALineWithoutVat_IsLeftOut()
    {
        var report = Check(QuoteVatMode.Added, null, 174.85m, Line(100m), Line(54.85m, noVat: true));

        Assert.Equal(20m, report.VatAmountGbp);
        Assert.Equal(QuoteCheckResult.Matches, report.Result);
    }

    // Three lines of 33.33: 6.666 each. Rounded for each line that is 20.01, and for the total 20.00.
    [Theory]
    [InlineData(2001, 12000)]
    [InlineData(1999, 11998)]
    [InlineData(null, 12000)]
    public void RoundingDifferences_AreNotMistakes(int? vatInPence, int totalInPence)
    {
        var report = Check(QuoteVatMode.Added, vatInPence / 100m, totalInPence / 100m, Line(33.33m), Line(33.33m), Line(33.33m));

        Assert.Equal(QuoteCheckResult.Matches, report.Result);
        Assert.Equal((vatInPence ?? 2000) / 100m, report.VatAmountGbp);
        Assert.Equal(report.SubtotalExVatGbp + report.VatAmountGbp, report.TotalGbp);
    }

    [Theory]
    [InlineData(QuoteVatMode.Added, 120.03)]
    [InlineData(QuoteVatMode.Included, 100.01)]
    [InlineData(QuoteVatMode.None, 100.01)]
    public void MoreThanRounding_IsAMistake(QuoteVatMode mode, decimal total) =>
        Assert.Equal(QuoteCheckResult.WrongTotal, Check(mode, null, total, Line(100m)).Result);

    [Fact]
    public void WhenVatIsShown_TheTotalMustAddUpToThePenny()
    {
        var lines = Enumerable.Repeat(Line(10m), 50).ToArray();

        Assert.Equal(QuoteCheckResult.WrongTotal, Check(QuoteVatMode.Added, 100m, 600.25m, lines).Result);
        Assert.Equal(QuoteCheckResult.WrongTotal, Check(QuoteVatMode.Added, 64.20m, 385.21m, Line(321m)).Result);

        // 99.99 and 20.01 make 120.00, even though our own rounding of the VAT would give 119.99.
        var report = Check(QuoteVatMode.Added, 20.01m, 119.99m, Line(33.33m), Line(33.33m), Line(33.33m));
        Assert.Equal(QuoteCheckResult.WrongTotal, report.Result);
        Assert.Equal(-0.01m, report.TotalDifferenceGbp);
    }

    [Fact]
    public void AWrongVatLine_LeadsWhenItMakesTheTotalWrongToo()
    {
        var report = Check(QuoteVatMode.Added, 74.20m, 395.20m, Line(321m));

        Assert.Equal(QuoteCheckResult.WrongVat, report.Result);
        Assert.Equal(10m, report.TotalDifferenceGbp);
    }

    [Fact]
    public void VatWithinRounding_IsNotBlamedForAWrongTotal() =>
        Assert.Equal(
            QuoteCheckResult.WrongTotal,
            Check(QuoteVatMode.Included, 20.02m, 120.01m, Line(40m), Line(40m), Line(40m)).Result);

    [Fact]
    public void ADiscountAfterVat_TakesNothingOffTheVat() =>
        Assert.Equal(
            QuoteCheckResult.Matches,
            Check(QuoteVatMode.Added, 20m, 110m, Line(100m), Line(-10m, noVat: true)).Result);

    [Fact]
    public void ADiscount_IsANegativeLine()
    {
        var report = Check(QuoteVatMode.Added, null, 108m, Line(100m), Line(-10m));

        Assert.Equal(90m, report.SubtotalExVatGbp);
        Assert.Equal(QuoteCheckResult.Matches, report.Result);
    }

    [Fact]
    public void WithoutATotal_ItSaysWhatTheTotalShouldBe()
    {
        var report = Check(QuoteVatMode.Added, null, null, Line(100m));

        Assert.Equal(120m, report.TotalGbp);
        Assert.Null(report.TotalDifferenceGbp);
        Assert.Equal(QuoteCheckResult.NoTotalGiven, report.Result);
    }

    public static TheoryData<QuoteCheckRequest, string> BadRequests => new()
    {
        { new([], QuoteVatMode.Added, null, null), "Add at least one line." },
        { new(null!, QuoteVatMode.Added, null, null), "Add at least one line." },
        { new([null!], QuoteVatMode.Added, null, null), "Each line needs a price." },
        { new([.. Enumerable.Repeat(Line(1m), 51)], QuoteVatMode.Added, null, null), "A quote can have up to 50 lines." },
        { new([new(new string('a', 201), 1m, false)], QuoteVatMode.Added, null, null), "Use up to 200 characters for each line." },
        { new([Line(1.005m)], QuoteVatMode.Added, null, null), "Use pounds and pence, such as 45.50." },
        { new([Line(100_000.01m)], QuoteVatMode.Added, null, null), "Each amount must be £100,000 or less." },
        { new([Line(10m), Line(-10.01m)], QuoteVatMode.Added, null, null), "The discounts are more than the prices." },
        { new([Line(1m)], QuoteVatMode.Added, -1m, null), "The VAT and the total cannot be less than zero." },
        { new([Line(1m)], QuoteVatMode.Added, null, -1m), "The VAT and the total cannot be less than zero." },
        { new([Line(54.85m, noVat: true), Line(-10m)], QuoteVatMode.Added, null, 44.85m), "The discounts with VAT are more than the prices with VAT. Tick the box on any discount that has no VAT." },
        { new([new("Pads", null, false)], QuoteVatMode.Added, null, null), "Each line needs a price." },
        { new([Line(1m)], null, null, null), "Say how the quote shows VAT." },
        { new([Line(1m)], (QuoteVatMode)9, null, null), "Say how the quote shows VAT." },
    };

    [Theory]
    [MemberData(nameof(BadRequests))]
    public void BadInput_IsRefusedInPlainWords(QuoteCheckRequest request, string problem) =>
        Assert.Equal(problem, QuoteCheck.Problem(request));

    [Fact]
    public void ABigDiscountAfterVat_IsAllowed()
    {
        var quote = new QuoteCheckRequest([Line(100m), Line(-110m, noVat: true)], QuoteVatMode.Added, 20m, 10m);

        Assert.Null(QuoteCheck.Problem(quote));
        Assert.Equal(QuoteCheckResult.Matches, QuoteCheck.Check(quote).Result);
    }

    /// <summary>£100,000 itself is allowed, and a penny more is not (#610).</summary>
    [Theory]
    [InlineData("99999.99", "20000.00", "119999.99")]
    [InlineData("100000", "20000.00", "120000.00")]
    [InlineData("100000.01", null, null)]
    public void TheHighestAmount_IsAllowed(string amount, string? vat, string? total)
    {
        static decimal Pounds(string text) => decimal.Parse(text, CultureInfo.InvariantCulture);
        var quote = new QuoteCheckRequest([Line(Pounds(amount))], QuoteVatMode.Added, null, null);

        if (vat is null || total is null)
        {
            Assert.Equal("Each amount must be £100,000 or less.", QuoteCheck.Problem(quote));
            return;
        }

        Assert.Null(QuoteCheck.Problem(quote));
        var report = QuoteCheck.Check(quote);
        Assert.Equal(Pounds(vat), report.VatAmountGbp);
        Assert.Equal(Pounds(total), report.TotalGbp);
    }

    [Fact]
    public void AGoodQuote_HasNoProblem() =>
        Assert.Null(QuoteCheck.Problem(new([Line(1m)], QuoteVatMode.None, null, 1m)));
}
