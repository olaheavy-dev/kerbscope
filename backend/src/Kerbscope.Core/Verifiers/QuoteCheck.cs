using Kerbscope.Core.Models;

namespace Kerbscope.Core.Verifiers;

/// <summary>
/// Checks that a garage's quote adds up. It never says that a price is too high: there is no trusted
/// source of repair prices.
/// </summary>
public static class QuoteCheck
{
    private const int MaxLines = 50;
    private const int MaxDescriptionLength = 200;
    private const decimal MaxAmountGbp = 100_000m;

    /// <summary>What is wrong with the request, in words for the person who typed it, or null.</summary>
    public static string? Problem(QuoteCheckRequest request)
    {
        if (request.VatMode is not { } mode || !Enum.IsDefined(mode)) return "Say how the quote shows VAT.";
        if (request.Lines is not { Count: > 0 } lines) return "Add at least one line.";
        if (lines.Count > MaxLines) return $"A quote can have up to {MaxLines} lines.";
        if (lines.Any(line => line?.AmountGbp is null)) return "Each line needs a price.";
        if (lines.Any(line => line.Description?.Length > MaxDescriptionLength))
        {
            return $"Use up to {MaxDescriptionLength} characters for each line.";
        }

        decimal[] stated = [request.StatedVatGbp ?? 0m, request.StatedTotalGbp ?? 0m];
        if (stated.Any(amount => amount < 0m)) return "The VAT and the total cannot be less than zero.";

        decimal[] amounts = [.. lines.Select(Amount), .. stated];
        if (amounts.Any(amount => Math.Abs(amount) > MaxAmountGbp)) return "Each amount must be £100,000 or less.";
        if (amounts.Any(amount => decimal.Round(amount, 2) != amount)) return "Use pounds and pence, such as 45.50.";

        if (lines.Sum(Amount) < 0m) return "The discounts are more than the prices.";
        return mode != QuoteVatMode.None && lines.Where(line => !line.NoVat).Sum(Amount) < 0m
            ? "The discounts with VAT are more than the prices with VAT. Tick the box on any discount that has no VAT."
            : null;
    }

    private static decimal Amount(QuoteCheckLine line) => line.AmountGbp ?? 0m;

    public static QuoteCheckReport Check(QuoteCheckRequest request)
    {
        var sum = request.Lines.Sum(Amount);
        var taxedLines = request.VatMode == QuoteVatMode.None
            ? []
            : request.Lines.Where(line => !line.NoVat).ToArray();
        var taxed = taxedLines.Sum(Amount);

        var isIncluded = request.VatMode == QuoteVatMode.Included;
        const decimal rate = JevVerifiers.UkVatRate;
        var vat = Math.Round(taxed * (isIncluded ? rate / (1m + rate) : rate), 2, MidpointRounding.AwayFromZero);
        var subtotal = isIncluded ? sum - vat : sum;
        var total = subtotal + vat;

        // VAT may be rounded for each line or for the total (VAT Notice 700, paragraph 17.5).
        var vatAllowance = taxedLines.Length == 0 ? 0m : 0.01m + (0.005m * taxedLines.Length);
        var vatDifference = request.StatedVatGbp - vat;
        var isVatWrong = Math.Abs(vatDifference ?? 0m) > vatAllowance;

        // Only rounding inside the total is allowed for. When the quote shows its VAT, or its prices
        // include VAT, its own figures must add up to the penny.
        var totalDifference = request.StatedTotalGbp - total;
        var isTotalWrong = isIncluded || request.StatedVatGbp is null
            ? Math.Abs(totalDifference ?? 0m) > (isIncluded ? 0m : vatAllowance)
            : totalDifference is not (null or 0m) && request.StatedTotalGbp != subtotal + request.StatedVatGbp;

        return new QuoteCheckReport(
            subtotal,
            vat,
            total,
            vatDifference,
            totalDifference,
            isVatWrong ? QuoteCheckResult.WrongVat
                : isTotalWrong ? QuoteCheckResult.WrongTotal
                : totalDifference is null ? QuoteCheckResult.NoTotalGiven
                : QuoteCheckResult.Matches);
    }
}
