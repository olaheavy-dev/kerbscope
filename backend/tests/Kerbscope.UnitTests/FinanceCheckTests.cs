using System.Globalization;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.UnitTests;

/// <summary>
/// The finance check (#156, #157). The figures are the made-up ones of the approved design,
/// docs/design-review/2026-review/finance/NOTES.md.
/// </summary>
public sealed class FinanceCheckTests
{
    private const string WholeNumber = "Enter a whole number, such as 48.";
    private const string Amount = "Enter an amount of 0 or more, such as 295 or 295.50.";

    /// <summary>Worked example 1.</summary>
    private static readonly FinanceCheckRequest Pcp = new(
        DepositGbp: 2000m, DealerContributionGbp: 500m, MonthlyPaymentGbp: 295m,
        NumberOfPayments: 48, BalloonPaymentGbp: 6500m, FeeAtEndGbp: 10m, CashPriceGbp: 18000m,
        PrintedTotalGbp: 23170m);

    /// <summary>Worked example 2.</summary>
    private static readonly FinanceCheckRequest HirePurchase = new(
        DepositGbp: 1500m, MonthlyPaymentGbp: 315m, NumberOfPayments: 48,
        BalloonPaymentGbp: 0m, FeeAtEndGbp: 10m, CashPriceGbp: 14000m, PrintedTotalGbp: 16630m);

    private static FinanceCheckReport Check(FinanceCheckRequest request)
    {
        Assert.Empty(FinanceCheck.Problems(request));
        return JevVerifiers.VerifyPcpDeal(request);
    }

    [Fact]
    public void Example1_APcp()
    {
        var report = Check(Pcp);

        Assert.Equal(2500m, report.DepositWithContributionGbp);
        Assert.Equal(14160m, report.TotalMonthlyPaymentsGbp);
        Assert.Equal(23170m, report.TotalPayableGbp);
        Assert.Equal(22670m, report.PaidByYouGbp);
        Assert.Equal(500m, report.DealerContributionGbp);
        Assert.Equal(5170m, report.AboveCashPriceGbp);
        Assert.Equal(new HalfwayPoint(11585m, 31, 0m), report.Halfway);
        Assert.Equal(16660m, report.TotalIfPcpHandedBackGbp);
        Assert.Equal(new PrintedTotalComparison(23170m, 0m, 11585m), report.PrintedTotal);
        Assert.Equal(new EarlyEndPosition(true, 0, 0, 2500m, 0m, 9085m, 9085m), report.EarlyEnd);
    }

    [Fact]
    public void Example2_AndState5_HirePurchase()
    {
        var report = Check(HirePurchase);

        Assert.Equal(15120m, report.TotalMonthlyPaymentsGbp);
        Assert.Equal(16630m, report.TotalPayableGbp);
        Assert.Equal(2630m, report.AboveCashPriceGbp);
        Assert.Equal(new HalfwayPoint(8315m, 22, 0m), report.Halfway);
        Assert.Null(report.TotalIfPcpHandedBackGbp);
    }

    [Fact]
    public void Example3_AndState9_MissedPayments()
    {
        var report = Check(Pcp with { PaymentsMade = 22, PaymentsMissed = 2 });

        Assert.Equal(new EarlyEndPosition(true, 22, 2, 8990m, 590m, 2005m, 2595m), report.EarlyEnd);
    }

    [Theory]
    [InlineData(100, 0, 1100, 550, 600, 0)]
    // The same £100 as a fee at the end counts in the total and never as paid.
    [InlineData(0, 100, 1100, 550, 500, 50)]
    public void Example4_AFeeAtTheStartOrAtTheEnd(int deposit, int fee, int total, int half, int paid, int mayOwe)
    {
        var report = Check(new FinanceCheckRequest(
            DepositGbp: deposit, MonthlyPaymentGbp: 100m, NumberOfPayments: 10, BalloonPaymentGbp: 0m,
            FeeAtEndGbp: fee, PaymentsMade: 5));

        Assert.Equal(total, report.TotalPayableGbp);
        Assert.Equal(half, report.Halfway.AmountGbp);
        Assert.Equal(paid, report.EarlyEnd.PaidSoFarGbp);
        Assert.Equal(mayOwe, report.EarlyEnd.MayOweGbp);
    }

    [Fact]
    public void State6_NoCarPrice()
    {
        var report = Check(Pcp with { CashPriceGbp = null, PrintedTotalGbp = null });

        Assert.Equal(23170m, report.TotalPayableGbp);
        Assert.Null(report.CashPriceGbp);
        Assert.Null(report.AboveCashPriceGbp);
        Assert.Null(report.PrintedTotal);
    }

    [Fact]
    public void State7_TotalsDiffer()
    {
        var report = Check(Pcp with { FeeAtEndGbp = null, PrintedTotalGbp = 23420m });

        Assert.Equal(23160m, report.TotalPayableGbp);
        Assert.Equal(new PrintedTotalComparison(23420m, 260m, 11710m), report.PrintedTotal);
    }

    [Fact]
    public void State8_HalfwayReached()
    {
        var report = Check(Pcp with { PaymentsMade = 31, PaymentsMissed = 0 });

        Assert.Equal(11645m, report.EarlyEnd.PaidSoFarGbp);
        Assert.Equal(0m, report.EarlyEnd.ToReachHalfGbp);
        Assert.Equal(0m, report.EarlyEnd.MayOweGbp);
    }

    // Every payment made, or made and missed, with no balloon payment: only the fee at the end is left.
    [Theory]
    [InlineData(48, 0, 0)]
    [InlineData(46, 2, 630)]
    public void NothingLeftToEnd(int made, int missed, int stillDue)
    {
        var report = Check(HirePurchase with { PaymentsMade = made, PaymentsMissed = missed });

        Assert.False(report.EarlyEnd.PaymentsStillToFallDue);
        Assert.Equal(stillDue, report.EarlyEnd.MissedPaymentsGbp);
        Assert.Null(report.EarlyEnd.ToReachHalfGbp);
        Assert.Null(report.EarlyEnd.MayOweGbp);
    }

    [Fact]
    public void ABalloonPaymentLeft_CanStillBeEnded() =>
        Assert.True(Check(Pcp with { PaymentsMade = 48 }).EarlyEnd.PaymentsStillToFallDue);

    // Such as 1e-30, which is nothing and must not print with 28 places.
    [Fact]
    public void AcceptedAmounts_ComeBackInPence()
    {
        var nothing = new decimal(0, 0, 0, false, 28);

        var report = Check(new FinanceCheckRequest(
            DepositGbp: nothing, DealerContributionGbp: nothing, MonthlyPaymentGbp: nothing, NumberOfPayments: 1,
            BalloonPaymentGbp: nothing, FeeAtEndGbp: nothing, CashPriceGbp: nothing, PrintedTotalGbp: nothing));

        Assert.Equal(
            ["0.00", "0.00", "0.00", "0.00", "0.00", "0.00", "0.00"],
            new[]
            {
                report.DepositGbp, report.DealerContributionGbp, report.MonthlyPaymentGbp, report.BalloonPaymentGbp,
                report.FeeAtEndGbp, report.CashPriceGbp!.Value, report.PrintedTotal!.TotalGbp
            }.Select(amount => amount.ToString(CultureInfo.InvariantCulture)));
    }

    // The design rounds half a penny up: Math.ceil(total / 2), in pence.
    [Fact]
    public void HalfAPenny_IsRoundedUp()
    {
        var report = Check(new FinanceCheckRequest(
            DepositGbp: 0.01m, MonthlyPaymentGbp: 1m, NumberOfPayments: 1, BalloonPaymentGbp: 0m,
            PrintedTotalGbp: 2.01m));

        Assert.Equal(0.51m, report.Halfway.AmountGbp);
        Assert.Equal(1.01m, report.PrintedTotal!.HalfGbp);
    }

    [Theory]
    // The deposit alone, exactly half: 100 of 200.
    [InlineData(100, 10, 10, 0, 0, 0)]
    // The deposit and all payments stop short: half of 1,100 is 550, and 0 + 100 is paid.
    [InlineData(0, 10, 10, 1000, null, 450)]
    // The last payment reaches it exactly.
    [InlineData(0, 10, 10, 100, 10, 0)]
    // Nothing at all.
    [InlineData(0, 0, 1, 0, 0, 0)]
    public void WhereHalfIsReached(int deposit, int monthly, int term, int balloon, int? payment, int shortOf)
    {
        var halfway = Check(new FinanceCheckRequest(
            DepositGbp: deposit, MonthlyPaymentGbp: monthly, NumberOfPayments: term, BalloonPaymentGbp: balloon)).Halfway;

        Assert.Equal(payment, halfway.ReachedWithPayment);
        Assert.Equal(shortOf, halfway.ShortAfterAllPaymentsGbp);
    }

    public static TheoryData<string> Money() => new()
    {
        nameof(FinanceCheckRequest.DepositGbp),
        nameof(FinanceCheckRequest.DealerContributionGbp),
        nameof(FinanceCheckRequest.MonthlyPaymentGbp),
        nameof(FinanceCheckRequest.BalloonPaymentGbp),
        nameof(FinanceCheckRequest.FeeAtEndGbp),
        nameof(FinanceCheckRequest.CashPriceGbp),
        nameof(FinanceCheckRequest.PrintedTotalGbp)
    };

    private static FinanceCheckRequest With(string field, decimal? value) => field switch
    {
        nameof(FinanceCheckRequest.DepositGbp) => Pcp with { DepositGbp = value },
        nameof(FinanceCheckRequest.DealerContributionGbp) => Pcp with { DealerContributionGbp = value },
        nameof(FinanceCheckRequest.MonthlyPaymentGbp) => Pcp with { MonthlyPaymentGbp = value },
        nameof(FinanceCheckRequest.BalloonPaymentGbp) => Pcp with { BalloonPaymentGbp = value },
        nameof(FinanceCheckRequest.FeeAtEndGbp) => Pcp with { FeeAtEndGbp = value },
        nameof(FinanceCheckRequest.CashPriceGbp) => Pcp with { CashPriceGbp = value },
        nameof(FinanceCheckRequest.PrintedTotalGbp) => Pcp with { PrintedTotalGbp = value },
        nameof(FinanceCheckRequest.NumberOfPayments) => Pcp with { NumberOfPayments = value },
        nameof(FinanceCheckRequest.PaymentsMade) => Pcp with { PaymentsMade = value },
        nameof(FinanceCheckRequest.PaymentsMissed) => Pcp with { PaymentsMissed = value },
        _ => throw new ArgumentOutOfRangeException(nameof(field))
    };

    private static void AssertProblem(FinanceCheckRequest request, string field, string words)
    {
        var problem = Assert.Single(FinanceCheck.Problems(request));
        Assert.Equal(field, problem.Key);
        Assert.Equal(words, Assert.Single(problem.Value));
    }

    [Theory]
    [MemberData(nameof(Money))]
    public void EachAmount_HasItsLimits(string field)
    {
        Assert.Empty(FinanceCheck.Problems(With(field, 0m)));
        Assert.Empty(FinanceCheck.Problems(With(field, 100_000_000m)));
        Assert.Empty(FinanceCheck.Problems(With(field, 295.50m)));
        AssertProblem(With(field, -0.01m), field, Amount);
        AssertProblem(With(field, 295.505m), field, Amount);
        AssertProblem(With(field, 100_000_000.01m), field, Amount);
        AssertProblem(With(field, decimal.MaxValue), field, Amount);
    }

    [Theory]
    [InlineData(nameof(FinanceCheckRequest.DepositGbp), Amount)]
    [InlineData(nameof(FinanceCheckRequest.MonthlyPaymentGbp), Amount)]
    [InlineData(nameof(FinanceCheckRequest.BalloonPaymentGbp), Amount)]
    [InlineData(nameof(FinanceCheckRequest.NumberOfPayments), WholeNumber)]
    public void EachNeededFigure_CannotBeMissing(string field, string words) =>
        AssertProblem(With(field, null), field, words);

    [Fact]
    public void TheNumberOfPayments_HasItsLimits()
    {
        const string field = nameof(FinanceCheckRequest.NumberOfPayments);
        Assert.Empty(FinanceCheck.Problems(With(field, 1)));
        Assert.Empty(FinanceCheck.Problems(With(field, 1200)));
        AssertProblem(With(field, 0), field, "Enter at least 1 payment.");
        AssertProblem(With(field, -1), field, WholeNumber);
        AssertProblem(With(field, 48.5m), field, WholeNumber);
        AssertProblem(With(field, 1201), field, WholeNumber);
        AssertProblem(With(field, decimal.MaxValue), field, WholeNumber);
    }

    [Theory]
    [InlineData(nameof(FinanceCheckRequest.PaymentsMade))]
    [InlineData(nameof(FinanceCheckRequest.PaymentsMissed))]
    public void PaymentsMadeAndMissed_AreWholeNumbers(string field)
    {
        Assert.Empty(FinanceCheck.Problems(With(field, 0)));
        AssertProblem(With(field, -1), field, WholeNumber);
        AssertProblem(With(field, 1.5m), field, WholeNumber);
    }

    [Theory]
    [InlineData(48, null, null, null)]
    [InlineData(46, 2, null, null)]
    [InlineData(49, null, nameof(FinanceCheckRequest.PaymentsMade), 49)]
    [InlineData(58, 2, nameof(FinanceCheckRequest.PaymentsMissed), 60)]
    [InlineData(null, 49, nameof(FinanceCheckRequest.PaymentsMissed), 49)]
    public void PaymentsMadeAndMissed_CannotPassTheNumberOfPayments(int? made, int? missed, string? field, int? together)
    {
        var request = Pcp with { PaymentsMade = made, PaymentsMissed = missed };

        if (field is null)
        {
            Assert.Empty(FinanceCheck.Problems(request));
        }
        else
        {
            AssertProblem(request, field, $"Payments made and missed come to {together}, but the agreement has 48.");
        }
    }

    [Fact]
    public void EveryWrongFigure_IsNamedAtOnce() =>
        Assert.Equal(
            [nameof(FinanceCheckRequest.MonthlyPaymentGbp), nameof(FinanceCheckRequest.NumberOfPayments)],
            FinanceCheck.Problems(Pcp with { MonthlyPaymentGbp = -295m, NumberOfPayments = 48.5m }).Keys.Order());

    /// <summary>
    /// Made-up agreements, each worked out a second way: in pence as whole numbers, one payment at a time, with
    /// optional figures sometimes left out.
    /// </summary>
    [Fact]
    public void ManyAgreements_AgreeWithASecondCalculation()
    {
        var random = new Random(20261229);
        long Pence(int most) => random.Next(4) == 0 ? 0 : random.NextInt64(most * 100L);
        long? Optional(long value) => random.Next(4) == 0 ? null : value;
        static decimal Pounds(long pence) => pence / 100m;
        static decimal? Typed(long? pence) => pence / 100m;

        for (var i = 0; i < 20_000; i++)
        {
            var (deposit, monthly, balloon) = (Pence(5000), Pence(600), Pence(12_000));
            var (contribution, fee) = (Optional(Pence(2000)), Optional(Pence(300)));
            var (cash, printed) = (Optional(Pence(40_000)), Optional(Pence(60_000)));
            var term = 1 + random.Next(72);
            var madeCount = random.Next(term + 1);
            int? made = random.Next(4) == 0 ? null : madeCount;
            int? missed = random.Next(3) == 0 ? random.Next(term - (made ?? 0) + 1) : null;

            var report = Check(new FinanceCheckRequest(
                Pounds(deposit), Typed(contribution), Pounds(monthly), term, Pounds(balloon), Typed(fee),
                Typed(cash), Typed(printed), made, missed));

            var atStart = deposit + (contribution ?? 0);
            var total = atStart + balloon + (fee ?? 0);
            for (var n = 1; n <= term; n++) total += monthly;
            var half = (total + 1) / 2;

            // Payment by payment: the first ones are made, the next are missed, and the rest are not yet due.
            var (paid, due, stillOwedToHalf) = (atStart, 0L, half - atStart);
            var isMoreToFallDue = balloon > 0;
            var running = atStart;
            int? reached = running >= half ? 0 : null;
            for (var n = 1; n <= term; n++)
            {
                if (n <= (made ?? 0))
                {
                    paid += monthly;
                    stillOwedToHalf -= monthly;
                }
                else if (n <= (made ?? 0) + (missed ?? 0))
                {
                    due += monthly;
                    stillOwedToHalf -= monthly;
                }
                else
                {
                    isMoreToFallDue = true;
                }

                running += monthly;
                if (running >= half) reached ??= n;
            }

            var toHalf = Math.Max(0, stillOwedToHalf);

            var why = $"agreement {i}: {deposit} {contribution} {monthly} x {term} {balloon} {fee}, {made} made, {missed} missed";
            Assert.True(report.TotalPayableGbp == Pounds(total), why);
            Assert.True(report.PaidByYouGbp == Pounds(total - (contribution ?? 0)), why);
            Assert.True(report.AboveCashPriceGbp == Typed(total - cash), why);
            Assert.True(report.Halfway.AmountGbp == Pounds(half), why);
            Assert.True(report.Halfway.ReachedWithPayment == reached, why);
            Assert.True(report.Halfway.ShortAfterAllPaymentsGbp == Pounds(Math.Max(0, half - running)), why);
            Assert.True(report.EarlyEnd.PaidSoFarGbp == Pounds(paid), why);
            Assert.True(report.EarlyEnd.MissedPaymentsGbp == Pounds(due), why);
            Assert.True(report.EarlyEnd.PaymentsStillToFallDue == isMoreToFallDue, why);
            Assert.True(report.EarlyEnd.ToReachHalfGbp == (isMoreToFallDue ? Pounds(toHalf) : null), why);
            Assert.True(report.EarlyEnd.MayOweGbp == (isMoreToFallDue ? Pounds(due + toHalf) : null), why);
            Assert.True(report.TotalIfPcpHandedBackGbp == (balloon > 0 ? Pounds(total - balloon - (fee ?? 0)) : null), why);
            Assert.True(report.PrintedTotal?.DifferenceGbp == Typed(printed - total), why);
            Assert.True(report.PrintedTotal?.HalfGbp == Typed((printed + 1) / 2), why);
        }
    }
}
