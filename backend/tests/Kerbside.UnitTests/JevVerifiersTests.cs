using Kerbside.Core.Models;
using Kerbside.Core.Verifiers;
using Kerbside.Infrastructure.Providers;

namespace Kerbside.UnitTests;

public sealed class JevVerifiersTests
{
    [Fact]
    public async Task CleanFiestaPassesUlezWithZeroClocking()
    {
        var provider = new MockVehicleDataProvider();
        var vehicle = await provider.LookupVehicleAsync("yp17 krb");
        var mot = await provider.GetMotHistoryAsync("yp17 krb");

        Assert.NotNull(vehicle);
        var report = JevVerifiers.VerifyMileageAndUlez(mot, vehicle.FuelType, vehicle.EuroStatus);

        Assert.True(report.UlezCompliant);
        Assert.False(report.ClockingDetected);
        Assert.Empty(report.ClockingFlags);
        Assert.InRange(report.AverageAnnualMiles, 8000, 10000);
    }

    [Fact]
    public async Task ClockedEuro5DieselIsFlaggedForBothClockingAndUlez()
    {
        var provider = new MockVehicleDataProvider();
        var vehicle = await provider.LookupVehicleAsync("MK15 CLK");
        var mot = await provider.GetMotHistoryAsync("MK15 CLK");

        Assert.NotNull(vehicle);
        var report = JevVerifiers.VerifyMileageAndUlez(mot, vehicle.FuelType, vehicle.EuroStatus);

        Assert.False(report.UlezCompliant);
        Assert.True(report.ClockingDetected);
        Assert.Single(report.ClockingFlags);
    }

    [Fact]
    public void QuoteMathVerifiesTwentyPercentVatAndUnmatchedSavings()
    {
        var items = new List<QuoteLineItem>
        {
            new("Front brake discs and pads", 220m, true),
            new("Nearside front suspension bush", 195m, true),
            new("Brake fluid and coolant flush", 285m, false)
        };

        var report = JevVerifiers.VerifyQuoteMath(items);

        Assert.Equal(700m, report.SubtotalExVatGbp);
        Assert.Equal(140m, report.VatAmountGbp);
        Assert.Equal(840m, report.TotalIncVatGbp);
        Assert.Equal(285m, report.UnmatchedExVatGbp);
        Assert.Equal(342m, report.PotentialSavingsIncVatGbp);
    }

    [Fact]
    public void CraEligibilityAllowsThirtyDayRejectWithPcpJointLiability()
    {
        var report = JevVerifiers.VerifyCraEligibility(
            new DateOnly(2026, 11, 26),
            new DateOnly(2026, 12, 14),
            SellerType.Dealer,
            PaymentMethod.PcpFinance);

        Assert.Equal(CraTier.ShortTermRightToReject, report.Tier);
        Assert.Equal(18, report.DaysSincePurchase);
        Assert.Equal(12, report.DaysRemainingInCurrentWindow);
        Assert.True(report.FinanceCompanyJointLiability);
    }

    [Fact]
    public void CraEligibilityStrictlyExcludesPrivateSales()
    {
        var report = JevVerifiers.VerifyCraEligibility(
            new DateOnly(2026, 12, 1),
            new DateOnly(2026, 12, 10),
            SellerType.Private,
            PaymentMethod.Cash);

        Assert.Equal(CraTier.PrivateSaleExcluded, report.Tier);
        Assert.False(report.FinanceCompanyJointLiability);
    }

    [Fact]
    public void PcpVerifierCalculatesTrueTotalPayable()
    {
        var report = JevVerifiers.VerifyPcpDeal(4000m, 389m, 48, 14200m, 898m);

        Assert.Equal(18672m, report.TotalMonthlyPaymentsGbp);
        Assert.Equal(36872m, report.TrueTotalPayableGbp);
        Assert.Equal(898m, report.OptionalAddOnsGbp);
    }
}
