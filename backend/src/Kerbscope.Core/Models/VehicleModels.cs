using System.Text.Json.Serialization;

namespace Kerbscope.Core.Models;

public sealed record DvlaVehicleRecord(
    string RegistrationNumber,
    string Make,
    string Model,
    int? YearOfManufacture,
    string Colour,
    string FuelType,
    int? EngineCapacityCc,
    int? Co2Emissions,
    string EuroStatus,
    string TaxStatus,
    string MotStatus,
    string BodyArchetype,
    DateOnly? TaxDueDate = null,
    DateOnly? MotExpiryDate = null,
    DateOnly? DateOfLastV5CIssued = null,
    bool? MarkedForExport = null,
    string? MonthOfFirstRegistration = null,
    string? TypeApproval = null,
    DateTimeOffset? FetchedAtUtc = null);

/// <summary>
/// Something the tester wrote down that is not a fault. PartNotSeen means that a cover or a child seat
/// stopped the tester from seeing a part of the car.
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter<TesterNote>))]
public enum TesterNote
{
    Information,
    PartNotSeen
}

/// <summary>A null <paramref name="Note"/> means the item is a fault or something to watch.</summary>
public sealed record MotDefect(
    string Text,
    string Severity,
    string Zone,
    TesterNote? Note = null);

public sealed record MotTestRecord(
    string TestNumber,
    DateOnly CompletedDate,
    string Result,
    int OdometerMiles,
    IReadOnlyList<MotDefect> Defects,
    DateOnly? ExpiryDate = null,
    string OdometerUnit = "mi",
    bool OdometerAvailable = true,
    DateTimeOffset? CompletedAtUtc = null);

public sealed record DvsaMotProfile(
    string RegistrationNumber,
    string Make,
    string Model,
    IReadOnlyList<MotTestRecord> Tests,
    DateTimeOffset? FetchedAtUtc = null,
    /// <summary>Null when DVSA's answer says nothing about recalls.</summary>
    RecallStatus? Recall = null,
    /// <summary>The day of the car's first use, which gives its age at a test.</summary>
    DateOnly? FirstUsed = null,
    /// <summary>The first MOT date supplied by DVSA for a newly registered vehicle.</summary>
    DateOnly? MotTestDueDate = null)
{
    /// <summary>
    /// When the older of the two records was fetched, so the page never says that a kept answer is newer
    /// than it is.
    /// </summary>
    public static DateTimeOffset? OlderFetch(DvlaVehicleRecord vehicle, DvsaMotProfile? profile) =>
        new[] { vehicle.FetchedAtUtc, profile?.FetchedAtUtc }.Min();
}

/// <summary>
/// Unknown means there was not enough recorded data to check, which is not a failure. The two "Probably"
/// values are estimates from the car's age, used only when DVLA gives no Euro status.
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter<UlezStatus>))]
public enum UlezStatus
{
    // First, so a report saved without a status is never read as a pass.
    Unknown,
    Compliant,
    NotCompliant,
    ProbablyCompliant,
    ProbablyNotCompliant
}

public sealed record MileageAndUlezReport(
    UlezStatus UlezStatus,
    string UlezReason,
    bool ClockingDetected,
    IReadOnlyList<string> ClockingFlags,
    int AverageAnnualMiles)
{
    /// <summary>True only when the check ran and the vehicle meets the standard.</summary>
    public bool UlezCompliant => UlezStatus == UlezStatus.Compliant;
}

public sealed record QuoteLineItem(
    string Description,
    decimal ExVatAmountGbp,
    bool MatchesMotDefect);

public sealed record QuoteMathReport(
    decimal SubtotalExVatGbp,
    decimal VatAmountGbp,
    decimal TotalIncVatGbp,
    decimal UnmatchedExVatGbp,
    decimal PotentialSavingsIncVatGbp);

/// <summary>How a garage's quote shows VAT.</summary>
public enum QuoteVatMode
{
    /// <summary>The prices are without VAT, and VAT is added at the end.</summary>
    Added,

    /// <summary>Each price already includes VAT.</summary>
    Included,

    /// <summary>The garage charges no VAT, for example because it is not VAT registered.</summary>
    None
}

public enum QuoteCheckResult
{
    Matches,

    /// <summary>The VAT is wrong. The total may be wrong too.</summary>
    WrongVat,
    WrongTotal,
    NoTotalGiven
}

/// <param name="NoVat">True for a line that has no VAT, such as an MOT fee at an approved test centre.</param>
public sealed record QuoteCheckLine(string? Description, decimal? AmountGbp, bool NoVat);

/// <param name="StatedVatGbp">The VAT that the quote shows, or null when it shows none.</param>
/// <param name="StatedTotalGbp">The total that the quote shows, or null.</param>
public sealed record QuoteCheckRequest(
    IReadOnlyList<QuoteCheckLine> Lines,
    QuoteVatMode? VatMode,
    decimal? StatedVatGbp,
    decimal? StatedTotalGbp);

/// <summary>What a quote should add up to. A difference is what the quote says, less what we worked out.</summary>
/// <param name="VatAmountGbp">The quote's own VAT when it is right within rounding, or what we worked out.</param>
public sealed record QuoteCheckReport(
    decimal SubtotalExVatGbp,
    decimal VatAmountGbp,
    decimal TotalGbp,
    decimal? VatDifferenceGbp,
    decimal? TotalDifferenceGbp,
    QuoteCheckResult Result);

public enum SellerType
{
    Dealer,
    Private
}

public enum PaymentMethod
{
    Cash,
    CreditCard,
    PcpFinance,
    HpFinance
}

public enum CraTier
{
    PrivateSaleExcluded,
    ShortTermRightToReject,
    SixMonthRepairOrReplace,
    BeyondSixMonths
}

/// <summary>
/// Whether Consumer Credit Act 1974 s.75 can reach a credit card provider. Under s.75(3)(b) it does not
/// apply to an item with a cash price "not exceeding £100 or more than £30,000".
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter<CreditCardLiability>))]
public enum CreditCardLiability
{
    NotCreditCard,
    DependsOnPrice,
    Applies,
    OutsideLimits
}

/// <param name="CreditCardLiability">Null for a private sale, where Kerbscope does not assess it.</param>
public sealed record CraEligibilityReport(
    CraTier Tier,
    int DaysSincePurchase,
    int DaysRemainingInCurrentWindow,
    CreditCardLiability? CreditCardLiability,
    string StatutoryCitation,
    string Summary)
{
    /// <summary>The last day to reject the car for a full refund (s.22(3)). Null for a private sale.</summary>
    public DateOnly? LastDayToReject { get; init; }

    /// <summary>The last day of the first six months (s.19(14)). Null for a private sale.</summary>
    public DateOnly? LastDayOfSixMonths { get; init; }
}

/// <summary>
/// The figures that a person typed from a car finance agreement, in pounds. Every one can be missing, and the
/// counts take a part, so that a wrong figure can be named and not only refused (FinanceCheck.cs).
/// </summary>
/// <param name="FeeAtEndGbp">A fee paid at the start belongs in the deposit.</param>
public sealed record FinanceCheckRequest(
    decimal? DepositGbp = null,
    decimal? DealerContributionGbp = null,
    decimal? MonthlyPaymentGbp = null,
    decimal? NumberOfPayments = null,
    decimal? BalloonPaymentGbp = null,
    decimal? FeeAtEndGbp = null,
    decimal? CashPriceGbp = null,
    decimal? PrintedTotalGbp = null,
    decimal? PaymentsMade = null,
    decimal? PaymentsMissed = null);

/// <summary>The total amount payable, its parts, and what follows from it. No figure here comes from an AI.</summary>
/// <param name="PaidByYouGbp">The total without the dealer contribution.</param>
/// <param name="AboveCashPriceGbp">Less than zero when the total is below the cash price. Null without a cash price.</param>
/// <param name="TotalIfPcpHandedBackGbp">
/// Without the balloon payment and the fee at the end. Null without a balloon payment. Only a PCP lets the person
/// hand the car back instead of paying the balloon; on a hire purchase, conditional sale or lease purchase with a
/// balloon it is not optional.
/// </param>
/// <param name="PrintedTotal">Null when the total on the agreement was not typed.</param>
public sealed record FinanceCheckReport(
    decimal DepositGbp,
    decimal DealerContributionGbp,
    decimal DepositWithContributionGbp,
    decimal MonthlyPaymentGbp,
    int NumberOfPayments,
    decimal TotalMonthlyPaymentsGbp,
    decimal BalloonPaymentGbp,
    decimal FeeAtEndGbp,
    decimal TotalPayableGbp,
    decimal PaidByYouGbp,
    decimal? CashPriceGbp,
    decimal? AboveCashPriceGbp,
    HalfwayPoint Halfway,
    EarlyEndPosition EarlyEnd,
    decimal? TotalIfPcpHandedBackGbp,
    PrintedTotalComparison? PrintedTotal);

/// <summary>Half of the total price (Consumer Credit Act 1974 ss.100 and 189). Half a penny counts as a whole one.</summary>
/// <param name="ReachedWithPayment">The monthly payment that reaches it: 0 when the deposit does, null when no monthly payment does.</param>
/// <param name="ShortAfterAllPaymentsGbp">What the deposit and every monthly payment still leave to reach it.</param>
public sealed record HalfwayPoint(decimal AmountGbp, int? ReachedWithPayment, decimal ShortAfterAllPaymentsGbp);

/// <summary>
/// Where the agreement stands now, for a person who may end it early. The right to end it (Consumer Credit Act 1974
/// s.99) is lost if the finance company ends the agreement first. The total price is as in s.189, and s.100 says
/// what may be owed.
/// </summary>
/// <param name="PaymentsStillToFallDue">False when every monthly payment is made or was due and no balloon payment follows.</param>
/// <param name="PaidSoFarGbp">The deposit, the dealer contribution and the payments made.</param>
/// <param name="ToReachHalfGbp">What is left up to half after what was paid and what is due. Null when nothing is left to end.</param>
/// <param name="MayOweGbp">The missed payments and the rest up to half, without damage. Null when nothing is left to end.</param>
public sealed record EarlyEndPosition(
    bool PaymentsStillToFallDue,
    int PaymentsMade,
    int PaymentsMissed,
    decimal PaidSoFarGbp,
    decimal MissedPaymentsGbp,
    decimal? ToReachHalfGbp,
    decimal? MayOweGbp);

/// <param name="DifferenceGbp">The total on the agreement less our sum.</param>
public sealed record PrintedTotalComparison(decimal TotalGbp, decimal DifferenceGbp, decimal HalfGbp);
