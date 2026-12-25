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
    DateTimeOffset? FetchedAtUtc = null)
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
    string Summary);

public sealed record PcpCostReport(
    decimal DepositGbp,
    decimal TotalMonthlyPaymentsGbp,
    decimal BalloonGmfvGbp,
    decimal TrueTotalPayableGbp,
    decimal OptionalAddOnsGbp);
