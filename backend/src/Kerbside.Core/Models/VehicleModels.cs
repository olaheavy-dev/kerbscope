namespace Kerbside.Core.Models;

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
    string? MonthOfFirstRegistration = null);

public sealed record MotDefect(
    string Text,
    string Severity,
    string Zone);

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
    IReadOnlyList<MotTestRecord> Tests);

public sealed record MileageAndUlezReport(
    bool UlezCompliant,
    string UlezReason,
    bool ClockingDetected,
    IReadOnlyList<string> ClockingFlags,
    int AverageAnnualMiles);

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

public sealed record CraEligibilityReport(
    CraTier Tier,
    int DaysSincePurchase,
    int DaysRemainingInCurrentWindow,
    bool FinanceCompanyJointLiability,
    string StatutoryCitation,
    string Summary);

public sealed record PcpCostReport(
    decimal DepositGbp,
    decimal TotalMonthlyPaymentsGbp,
    decimal BalloonGmfvGbp,
    decimal TrueTotalPayableGbp,
    decimal OptionalAddOnsGbp);
