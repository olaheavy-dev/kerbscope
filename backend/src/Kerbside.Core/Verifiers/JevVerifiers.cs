using Kerbside.Core.Models;

namespace Kerbside.Core.Verifiers;

public static class JevVerifiers
{
    public const decimal UkVatRate = 0.20m;

    public static string NormaliseRegistration(string reg) =>
        new(reg.Where(char.IsLetterOrDigit).Select(char.ToUpperInvariant).ToArray());

    public static MileageAndUlezReport VerifyMileageAndUlez(
        IReadOnlyList<MotTestRecord> motTests,
        string fuelType,
        string euroStatus)
    {
        var ordered = motTests
            .Where(t => t.OdometerAvailable)
            .OrderBy(t => t.CompletedAtUtc ?? new DateTimeOffset(t.CompletedDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc)))
            .ToList();
        var flags = new List<string>();

        for (var i = 1; i < ordered.Count; i++)
        {
            var prev = ordered[i - 1];
            var curr = ordered[i];
            if (curr.OdometerMiles < prev.OdometerMiles)
            {
                flags.Add(
                    $"Odometer dropped from {prev.OdometerMiles:N0} mi ({prev.CompletedDate:yyyy-MM-dd}) to {curr.OdometerMiles:N0} mi ({curr.CompletedDate:yyyy-MM-dd}).");
            }
        }

        var avgAnnual = 0;
        if (ordered.Count >= 2)
        {
            var days = Math.Max(1, ordered[^1].CompletedDate.DayNumber - ordered[0].CompletedDate.DayNumber);
            var delta = Math.Max(0, ordered[^1].OdometerMiles - ordered[0].OdometerMiles);
            avgAnnual = (int)Math.Round(delta * 365.25 / days);
        }

        var (ulezOk, ulezReason) = EvaluateUlez(fuelType, euroStatus);
        return new MileageAndUlezReport(ulezOk, ulezReason, flags.Count > 0, flags, avgAnnual);
    }

    private static (bool Compliant, string Reason) EvaluateUlez(string fuelType, string euroStatus)
    {
        var fuel = fuelType.Trim().ToUpperInvariant();
        var euro = euroStatus.Trim().ToUpperInvariant();

        var isPureElectric =
            fuel is "ELECTRICITY" or "ELECTRIC" ||
            (fuel.Contains("ELECTRIC", StringComparison.Ordinal) &&
             !fuel.Contains("HYBRID", StringComparison.Ordinal) &&
             !fuel.Contains("PETROL", StringComparison.Ordinal) &&
             !fuel.Contains("DIESEL", StringComparison.Ordinal) &&
             !fuel.Contains("GAS", StringComparison.Ordinal));

        if (isPureElectric)
        {
            return (true, "Zero-emission electric vehicle is ULEZ exempt.");
        }

        var euroNum = ExtractEuroNumber(euro);
        if (euroNum == 0)
        {
            return (false, "Euro emissions status is not recorded by DVLA; verify compliance using the regional ULEZ or Clean Air Zone checker.");
        }

        if (fuel.Contains("DIESEL", StringComparison.Ordinal))
        {
            return euroNum >= 6
                ? (true, $"{euroStatus} diesel meets UK ULEZ standard (Euro 6+).")
                : (false, $"{euroStatus} diesel does not meet UK ULEZ standard (requires Euro 6).");
        }

        return euroNum >= 4
            ? (true, $"{euroStatus} petrol/hybrid meets UK ULEZ standard (Euro 4+).")
            : (false, $"{euroStatus} petrol does not meet UK ULEZ standard (requires Euro 4).");
    }

    private static int ExtractEuroNumber(string euro)
    {
        foreach (var ch in euro)
        {
            if (char.IsDigit(ch))
            {
                return ch - '0';
            }
        }
        return 0;
    }

    public static QuoteMathReport VerifyQuoteMath(IReadOnlyList<QuoteLineItem> items, decimal vatRate = UkVatRate)
    {
        var subtotal = items.Sum(i => i.ExVatAmountGbp);
        var vat = Math.Round(subtotal * vatRate, 2, MidpointRounding.AwayFromZero);
        var total = subtotal + vat;
        var unmatchedExVat = items.Where(i => !i.MatchesMotDefect).Sum(i => i.ExVatAmountGbp);
        var savingsIncVat = Math.Round(unmatchedExVat * (1m + vatRate), 2, MidpointRounding.AwayFromZero);

        return new QuoteMathReport(subtotal, vat, total, unmatchedExVat, savingsIncVat);
    }

    public static CraEligibilityReport VerifyCraEligibility(
        DateOnly purchaseDate,
        DateOnly faultReportedDate,
        SellerType sellerType,
        PaymentMethod paymentMethod)
    {
        if (faultReportedDate < purchaseDate)
        {
            throw new ArgumentOutOfRangeException(
                nameof(faultReportedDate),
                faultReportedDate,
                "Fault reported date cannot precede the purchase date.");
        }

        var days = faultReportedDate.DayNumber - purchaseDate.DayNumber;
        var jointLiability = sellerType == SellerType.Dealer &&
            paymentMethod is PaymentMethod.PcpFinance or PaymentMethod.HpFinance or PaymentMethod.CreditCard;

        if (sellerType == SellerType.Private)
        {
            return new CraEligibilityReport(
                CraTier.PrivateSaleExcluded,
                days,
                0,
                false,
                "Consumer Rights Act 2015 s.2 (Trader scope)",
                "Private sales are excluded from Consumer Rights Act 2015 dealer remedies unless the vehicle was actively misrepresented.");
        }

        if (days <= 30)
        {
            return new CraEligibilityReport(
                CraTier.ShortTermRightToReject,
                days,
                30 - days,
                jointLiability,
                "Consumer Rights Act 2015 s.9, s.20 & s.22",
                $"Day {days} of 30: Short-term right to reject for a full refund is active ({30 - days} days remaining).");
        }

        var sixMonthBoundary = purchaseDate.AddMonths(6);
        if (faultReportedDate <= sixMonthBoundary)
        {
            var daysRemaining = sixMonthBoundary.DayNumber - faultReportedDate.DayNumber;
            return new CraEligibilityReport(
                CraTier.SixMonthRepairOrReplace,
                days,
                daysRemaining,
                jointLiability,
                "Consumer Rights Act 2015 s.19 & s.23",
                $"Within 6 calendar months (ends {sixMonthBoundary:yyyy-MM-dd}, {daysRemaining} days remaining): Fault is presumed present at sale; dealer must repair or replace at their expense.");
        }

        return new CraEligibilityReport(
            CraTier.BeyondSixMonths,
            days,
            0,
            jointLiability,
            "Consumer Rights Act 2015 s.19(14)",
            "Over 6 calendar months since purchase: statutory rights still apply up to 6 years, but the buyer bears the burden of proof.");
    }

    public static PcpCostReport VerifyPcpDeal(
        decimal depositGbp,
        decimal monthlyPaymentGbp,
        int termMonths,
        decimal balloonGmfvGbp,
        decimal optionalAddOnsGbp)
    {
        var totalMonthly = monthlyPaymentGbp * termMonths;
        var trueTotal = depositGbp + totalMonthly + balloonGmfvGbp;
        return new PcpCostReport(depositGbp, totalMonthly, balloonGmfvGbp, trueTotal, optionalAddOnsGbp);
    }
}
