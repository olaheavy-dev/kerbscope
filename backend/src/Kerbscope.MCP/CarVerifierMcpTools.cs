using System.ComponentModel;
using System.Globalization;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;
using Kerbscope.Infrastructure.GovUk;
using ModelContextProtocol.Server;

namespace Kerbscope.MCP;

/// <summary>
/// MCP tool group for car-verifier-mcp: deterministic Judge, Execute, Verify (JEV) checks
/// for odometer clocking, ULEZ compliance, 20% UK VAT quote math, and CRA 2015 eligibility.
/// </summary>
[McpServerToolType]
public sealed class CarVerifierMcpTools(
    IDvlaVesClient dvlaClient,
    IDvsaMotClient dvsaClient,
    DvlaVesOptions dvlaOptions,
    DvsaMotOptions dvsaOptions,
    TimeProvider? timeProvider = null)
{
    private readonly TimeProvider _timeProvider = timeProvider ?? TimeProvider.System;
    [McpServerTool(
        Name = "verify_mileage_and_ulez",
        Title = "Verify UK odometer progression and ULEZ compliance",
        ReadOnly = true,
        Destructive = false,
        Idempotent = true,
        OpenWorld = false,
        UseStructuredContent = true)]
    [Description("Run deterministic JEV odometer clocking detection and London ULEZ compliance verification for a UK registration plate using official DVLA and DVSA records. When DVLA gives no Euro status, the ULEZ status is an estimate from the age of a car (ProbablyCompliant or ProbablyNotCompliant), never a checked result. NoDropFound needs mileage readings at least 330 days apart and one from the newest test day. Otherwise the status is InsufficientHistory and mileageGap says why.")]
    public async Task<MileageUlezToolResult> VerifyMileageAndUlezAsync(
        [Description("UK vehicle registration number, with or without the space.")] string registrationNumber,
        CancellationToken cancellationToken = default)
    {
        var normalised = JevVerifiers.NormaliseRegistration(registrationNumber ?? string.Empty);
        var anyLive = dvlaOptions.IsConfigured || dvsaOptions.IsConfigured;
        var vehicleSource = dvlaOptions.IsConfigured
            ? (dvlaOptions.UsesTestCars ? "live-uat" : "live-production")
            : (anyLive ? "unconfigured" : "mock");
        var motSource = dvsaOptions.IsConfigured ? "live" : (anyLive ? "unconfigured" : "mock");

        if (string.IsNullOrWhiteSpace(normalised))
        {
            return new MileageUlezToolResult(false, string.Empty, "Unknown", 0, null, vehicleSource, motSource, "A valid UK vehicle registration number is required.");
        }

        DvlaVehicleRecord? vehicle;
        try
        {
            vehicle = await dvlaClient.LookupVehicleAsync(normalised, cancellationToken);
        }
        catch (ProviderException error)
        {
            return new MileageUlezToolResult(false, normalised, "Unknown", 0, null, vehicleSource, motSource, error.Message);
        }

        if (vehicle is null)
        {
            return new MileageUlezToolResult(false, normalised, "Unknown", 0, null, vehicleSource, motSource, "We could not find that number plate. Check it and try again.");
        }

        // Without DVSA, the ULEZ check still works and the mileage reads as not checked.
        DvsaMotProfile? motProfile = null;
        try
        {
            motProfile = await dvsaClient.GetVehicleMotProfileAsync(normalised, cancellationToken);
        }
        catch (ProviderException)
        {
            motSource = "unavailable";
        }

        var tests = motProfile?.Tests ?? [];
        var usableReadings = tests.Count(t => t.OdometerAvailable);
        // DVLA sends no model. DVSA's says whether this is a van, which has other ULEZ dates than a car.
        var named = string.IsNullOrWhiteSpace(motProfile?.Model) ? vehicle : vehicle with { Model = motProfile.Model };
        var report = JevVerifiers.VerifyMileageAndUlez(tests, named);

        // Only InsufficientHistory needs a reason. A drop, or a history that was not read, is not a gap.
        var mileageGap = motProfile is null || report.ClockingDetected ? null : JevVerifiers.MileageGap(tests);
        var mileageStatus = motProfile is null
            ? "NotChecked"
            : report.ClockingDetected
                ? "ClockingFlagged"
                : mileageGap is null
                    ? "NoDropFound"
                    : "InsufficientHistory";

        return new MileageUlezToolResult(true, normalised, mileageStatus, usableReadings, report, vehicleSource, motSource, null, MotHistoryRead: motProfile is not null, MileageGap: mileageGap);
    }

    [McpServerTool(
        Name = "verify_quote_math",
        Title = "Verify mechanic quote 20% UK VAT and savings",
        ReadOnly = true,
        Destructive = false,
        Idempotent = true,
        OpenWorld = false,
        UseStructuredContent = true)]
    [Description("Deterministically verify mechanic quote ex-VAT subtotal, 20% UK VAT, inc-VAT total, and potential inc-VAT savings from items not matching recorded MOT defects.")]
    [System.Diagnostics.CodeAnalysis.SuppressMessage(
        "Performance",
        "CA1822:Mark members as static",
        Justification = "McpServerToolRegistry offers instance methods only; a static one would disappear.")]
    public Task<QuoteMathToolResult> VerifyQuoteMathAsync(
        [Description("Line items with description, exVatAmountGbp, and matchesMotDefect.")] IReadOnlyList<QuoteLineItem> items)
    {
        if (items is null || items.Count == 0)
        {
            return Task.FromResult(new QuoteMathToolResult(null, "At least one quote line item is required."));
        }

        if (items.Any(i => i.ExVatAmountGbp < 0m))
        {
            return Task.FromResult(new QuoteMathToolResult(null, "Quote line item amounts cannot be negative."));
        }

        var report = JevVerifiers.VerifyQuoteMath(items);
        return Task.FromResult(new QuoteMathToolResult(report, null));
    }

    [McpServerTool(
        Name = "verify_cra_eligibility",
        Title = "Verify UK Consumer Rights Act 2015 eligibility",
        ReadOnly = true,
        Destructive = false,
        Idempotent = true,
        OpenWorld = false,
        UseStructuredContent = true)]
    [Description("Deterministically calculate UK Consumer Rights Act 2015 buyer remedy tier (0 to 30-day short-term right to reject s.22, repair or replacement s.23, where a fault within six months of the day of delivery is presumed present on that day s.19(14) unless s.19(15) applies, private-sale exclusion s.2) and whether Consumer Credit Act 1974 s.75 can make a credit card provider jointly liable, which depends on the cash price.")]
    public Task<CraEligibilityToolResult> VerifyCraEligibilityAsync(
        [Description("Vehicle purchase date in ISO yyyy-MM-dd format.")] string purchaseDate,
        [Description("Date the fault was reported in ISO yyyy-MM-dd format.")] string faultReportedDate,
        [Description("Seller type: Dealer or Private.")] SellerType sellerType,
        [Description("Payment method: Cash, CreditCard, PcpFinance, or HpFinance.")] PaymentMethod paymentMethod,
        [Description("Optional cash price of the vehicle in pounds. Used only for Consumer Credit Act 1974 s.75 on a credit card purchase.")] decimal? cashPriceGbp = null)
    {
        if (cashPriceGbp <= 0m)
        {
            return Task.FromResult(new CraEligibilityToolResult(null, JevVerifiers.CashPriceMessage));
        }

        if (!DateOnly.TryParseExact(purchaseDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsedPurchase))
        {
            return Task.FromResult(new CraEligibilityToolResult(null, "purchaseDate must be a valid yyyy-MM-dd date."));
        }

        if (!DateOnly.TryParseExact(faultReportedDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsedFault))
        {
            return Task.FromResult(new CraEligibilityToolResult(null, "faultReportedDate must be a valid yyyy-MM-dd date."));
        }

        if (parsedFault < parsedPurchase)
        {
            return Task.FromResult(new CraEligibilityToolResult(null, "Fault reported date cannot precede the purchase date."));
        }

        var today = JevVerifiers.GetUkToday(_timeProvider);
        if (parsedFault > today)
        {
            return Task.FromResult(new CraEligibilityToolResult(null, "Fault reported date cannot be in the future."));
        }

        var report = JevVerifiers.VerifyCraEligibility(parsedPurchase, parsedFault, sellerType, paymentMethod, today, cashPriceGbp);
        return Task.FromResult(new CraEligibilityToolResult(report, null));
    }

    [McpServerTool(
        Name = "verify_pcp_deal",
        Title = "Work out a UK PCP or hire purchase agreement",
        ReadOnly = true,
        Destructive = false,
        Idempotent = true,
        OpenWorld = false,
        UseStructuredContent = true)]
    [Description("Deterministically work out a regulated car finance agreement from typed figures, in pounds and pence: the total amount payable in parts, the halfway point of Consumer Credit Act 1974 s.100 and the payment that reaches it, what may be owed on ending early (without damage), and how the total printed on the agreement compares. The right to end early (s.99) is lost if the finance company ends the agreement first; the total price is as in s.189; s.100 says what may be owed. Without paymentsMade and paymentsMissed, the early end figures assume that no payment has fallen due. totalIfPcpHandedBackGbp applies to a PCP only: only a PCP lets the person hand the car back instead of paying the balloon; on a hire purchase, conditional sale or lease purchase with a balloon it is not optional. It is not financial advice and does not say whether a deal is good.")]
    [System.Diagnostics.CodeAnalysis.SuppressMessage(
        "Performance",
        "CA1822:Mark members as static",
        Justification = "McpServerToolRegistry offers instance methods only; a static one would disappear.")]
    public Task<FinanceToolResult> VerifyPcpDealAsync(
        [Description("Deposit: cash and part exchange, and any fee paid at the start. 0 if none.")] decimal depositGbp,
        [Description("Monthly payment.")] decimal monthlyPaymentGbp,
        [Description("Number of monthly payments.")] int numberOfPayments,
        [Description("Final balloon payment. 0 if none.")] decimal balloonPaymentGbp,
        [Description("Money from the dealer or lender that the agreement shows as part of the deposit.")] decimal? dealerContributionGbp = null,
        [Description("Fee due at the end, such as an option to purchase fee. Not charges for late or missed payments.")] decimal? feeAtEndGbp = null,
        [Description("Cash price of the car.")] decimal? cashPriceGbp = null,
        [Description("Total amount payable as printed on the agreement.")] decimal? printedTotalGbp = null,
        [Description("Monthly payments made so far.")] int? paymentsMade = null,
        [Description("Monthly payments missed so far.")] int? paymentsMissed = null)
    {
        var request = new FinanceCheckRequest(
            depositGbp, dealerContributionGbp, monthlyPaymentGbp, numberOfPayments, balloonPaymentGbp,
            feeAtEndGbp, cashPriceGbp, printedTotalGbp, paymentsMade, paymentsMissed);
        var problems = FinanceCheck.Problems(request);
        return Task.FromResult(problems.Count == 0
            ? new FinanceToolResult(JevVerifiers.VerifyPcpDeal(request), null)
            : new FinanceToolResult(null, string.Join(' ', problems.Select(p => $"{p.Key}: {p.Value[0]}"))));
    }
}
