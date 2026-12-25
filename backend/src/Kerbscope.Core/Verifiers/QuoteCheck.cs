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
        if (!Enum.IsDefined(request.VatMode)) return "Say how the quote shows VAT.";
        if (request.Lines is not { Count: > 0 } lines) return "Add at least one line.";
        if (lines.Count > MaxLines) return $"A quote can have up to {MaxLines} lines.";
        if (lines.Any(line => line is null)) return "Each line needs a price.";
        if (lines.Any(line => line.Description?.Length > MaxDescriptionLength))
        {
            return $"Use up to {MaxDescriptionLength} characters for each line.";
        }

        decimal[] stated = [request.StatedVatGbp ?? 0m, request.StatedTotalGbp ?? 0m];
        if (stated.Any(amount => amount < 0m)) return "The VAT and the total cannot be less than zero.";

        decimal[] amounts = [.. lines.Select(line => line.AmountGbp), .. stated];
        if (amounts.Any(amount => Math.Abs(amount) > MaxAmountGbp)) return "Each amount must be £100,000 or less.";
        if (amounts.Any(amount => decimal.Round(amount, 2) != amount)) return "Use pounds and pence, such as 45.50.";

        return lines.Sum(line => line.AmountGbp) < 0m ? "The discounts are more than the prices." : null;
    }

    public static QuoteCheckReport Check(QuoteCheckRequest request)
    {
        var sum = request.Lines.Sum(line => line.AmountGbp);
        var taxedLines = request.VatMode == QuoteVatMode.None
            ? []
            : request.Lines.Where(line => !line.NoVat).ToArray();
        var taxed = taxedLines.Sum(line => line.AmountGbp);

        var isIncluded = request.VatMode == QuoteVatMode.Included;
        const decimal rate = JevVerifiers.UkVatRate;
        var vat = Math.Round(taxed * (isIncluded ? rate / (1m + rate) : rate), 2, MidpointRounding.AwayFromZero);
        var subtotal = isIncluded ? sum - vat : sum;
        var total = subtotal + vat;

        // VAT may be rounded for each line or for the total (VAT Notice 700, paragraph 17.5).
        var vatAllowance = taxedLines.Length == 0 ? 0m : 0.01m + (0.005m * taxedLines.Length);
        var totalAllowance = isIncluded ? 0m : vatAllowance;

        var vatDifference = request.StatedVatGbp - vat;
        var totalDifference = request.StatedTotalGbp - total;
        var isWrong = Math.Abs(vatDifference ?? 0m) > vatAllowance
            || Math.Abs(totalDifference ?? 0m) > totalAllowance;

        return new QuoteCheckReport(
            subtotal,
            vat,
            total,
            vatDifference,
            totalDifference,
            isWrong ? QuoteCheckResult.DoesNotMatch
                : totalDifference is null ? QuoteCheckResult.NoTotalGiven
                : QuoteCheckResult.Matches);
    }
}
