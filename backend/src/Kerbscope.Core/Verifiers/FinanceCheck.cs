using System.Globalization;
using Kerbscope.Core.Models;

namespace Kerbscope.Core.Verifiers;

/// <summary>
/// What is wrong with the figures of a finance agreement (#156). Each message is one that the approved design has,
/// docs/design-review/2026-review/finance/direction-a.html; a figure over a limit, which the design does not set,
/// gets the message of its field. JevVerifiers.VerifyPcpDeal does the sums.
/// </summary>
public static class FinanceCheck
{
    private const string WholeNumber = "Enter a whole number, such as 48.";
    private const string Amount = "Enter an amount of 0 or more, such as 295 or 295.50.";

    // Far above any car and any agreement. They keep every sum exact to the penny, also as a double on the page.
    private const decimal MaxAmountGbp = 100_000_000m;
    private const int MaxNumberOfPayments = 1_200;

    /// <summary>Words for each wrong figure, by the name of its field. Empty when every figure can be used.</summary>
    public static IReadOnlyDictionary<string, string[]> Problems(FinanceCheckRequest request)
    {
        var problems = new Dictionary<string, string[]>();

        void Money(string field, decimal? value, bool isNeeded = false)
        {
            if (value is not { } amount)
            {
                if (isNeeded) problems[field] = [Amount];
            }
            else if (amount is < 0m or > MaxAmountGbp || decimal.Round(amount, 2) != amount)
            {
                problems[field] = [Amount];
            }
        }

        void Count(string field, decimal? value, bool isNeeded = false, int most = int.MaxValue)
        {
            if (value is not { } count)
            {
                if (isNeeded) problems[field] = [WholeNumber];
            }
            else if (count < 0m || count > most || decimal.Truncate(count) != count)
            {
                problems[field] = [WholeNumber];
            }
        }

        Money(nameof(request.DepositGbp), request.DepositGbp, isNeeded: true);
        Money(nameof(request.DealerContributionGbp), request.DealerContributionGbp);
        Money(nameof(request.MonthlyPaymentGbp), request.MonthlyPaymentGbp, isNeeded: true);
        Count(nameof(request.NumberOfPayments), request.NumberOfPayments, isNeeded: true, MaxNumberOfPayments);
        Money(nameof(request.BalloonPaymentGbp), request.BalloonPaymentGbp, isNeeded: true);
        Money(nameof(request.FeeAtEndGbp), request.FeeAtEndGbp);
        Money(nameof(request.CashPriceGbp), request.CashPriceGbp);
        Money(nameof(request.PrintedTotalGbp), request.PrintedTotalGbp);
        Count(nameof(request.PaymentsMade), request.PaymentsMade);
        Count(nameof(request.PaymentsMissed), request.PaymentsMissed);

        if (request.NumberOfPayments == 0m)
        {
            problems[nameof(request.NumberOfPayments)] = ["Enter at least 1 payment."];
        }

        var missed = request.PaymentsMissed ?? 0m;
        if (!problems.ContainsKey(nameof(request.NumberOfPayments)) &&
            !problems.ContainsKey(nameof(request.PaymentsMade)) &&
            !problems.ContainsKey(nameof(request.PaymentsMissed)) &&
            request.NumberOfPayments is { } term &&
            (request.PaymentsMade ?? 0m) + missed is var together &&
            together > term)
        {
            var field = missed > 0m ? nameof(request.PaymentsMissed) : nameof(request.PaymentsMade);
            problems[field] =
            [
                string.Create(CultureInfo.InvariantCulture, $"Payments made and missed come to {together:0}, but the agreement has {term:0}.")
            ];
        }

        return problems;
    }
}
