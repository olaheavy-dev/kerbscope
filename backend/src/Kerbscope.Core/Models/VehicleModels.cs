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

/// <summary>
/// What DVSA says about a safety recall that nobody has fixed yet. "Unknown" also covers "Unavailable" and any
/// value that we do not know: it is never a clean result.
/// </summary>
public enum RecallStatus
{
    Unknown,
    Outstanding,
    NoneOutstanding,
}

public sealed record DvsaMotProfile(
    string RegistrationNumber,
    string Make,
    string Model,
    IReadOnlyList<MotTestRecord> Tests,
    DateTimeOffset? FetchedAtUtc = null,
    /// <summary>Null when DVSA's answer says nothing about recalls.</summary>
    RecallStatus? Recall = null)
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

public sealed record PcpCostReport(
    decimal DepositGbp,
    decimal TotalMonthlyPaymentsGbp,
    decimal BalloonGmfvGbp,
    decimal TrueTotalPayableGbp,
    decimal OptionalAddOnsGbp);
