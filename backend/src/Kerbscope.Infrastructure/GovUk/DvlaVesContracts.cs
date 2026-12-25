using System.Globalization;
using System.Text.Json.Serialization;
using Kerbscope.Core.Models;

namespace Kerbscope.Infrastructure.GovUk;

public sealed record DvlaVesRequestDto(
    [property: JsonPropertyName("registrationNumber")] string RegistrationNumber);

/// <summary>
/// Wire contract matching the official GOV.UK DVLA Vehicle Enquiry Service (VES) v1 JSON response.
/// </summary>
public sealed record DvlaVesResponseDto(
    [property: JsonPropertyName("registrationNumber")] string RegistrationNumber,
    [property: JsonPropertyName("taxStatus")] string? TaxStatus,
    [property: JsonPropertyName("taxDueDate")] string? TaxDueDate,
    [property: JsonPropertyName("motStatus")] string? MotStatus,
    [property: JsonPropertyName("motExpiryDate")] string? MotExpiryDate,
    [property: JsonPropertyName("make")] string? Make,
    [property: JsonPropertyName("yearOfManufacture")] int? YearOfManufacture,
    [property: JsonPropertyName("engineCapacity")] int? EngineCapacity,
    [property: JsonPropertyName("co2Emissions")] int? Co2Emissions,
    [property: JsonPropertyName("fuelType")] string? FuelType,
    [property: JsonPropertyName("markedForExport")] bool? MarkedForExport,
    [property: JsonPropertyName("colour")] string? Colour,
    [property: JsonPropertyName("typeApproval")] string? TypeApproval,
    [property: JsonPropertyName("euroStatus")] string? EuroStatus,
    [property: JsonPropertyName("dateOfLastV5CIssued")] string? DateOfLastV5CIssued,
    [property: JsonPropertyName("monthOfFirstRegistration")] string? MonthOfFirstRegistration)
{
    public DvlaVehicleRecord ToDomain() => new(
        RegistrationNumber: RegistrationNumber,
        Make: string.IsNullOrWhiteSpace(Make) ? "UNKNOWN" : Make.Trim(),
        Model: "Unknown",
        YearOfManufacture: YearOfManufacture,
        Colour: string.IsNullOrWhiteSpace(Colour) ? "UNKNOWN" : Colour.Trim(),
        FuelType: string.IsNullOrWhiteSpace(FuelType) ? "UNKNOWN" : FuelType.Trim(),
        EngineCapacityCc: EngineCapacity,
        Co2Emissions: Co2Emissions,
        EuroStatus: string.IsNullOrWhiteSpace(EuroStatus) ? "Unknown" : EuroStatus.Trim(),
        TaxStatus: string.IsNullOrWhiteSpace(TaxStatus) ? "Unknown" : TaxStatus.Trim(),
        MotStatus: string.IsNullOrWhiteSpace(MotStatus) ? "Unknown" : MotStatus.Trim(),
        BodyArchetype: InferArchetype(TypeApproval),
        TaxDueDate: ParseOptionalDate(TaxDueDate),
        MotExpiryDate: ParseOptionalDate(MotExpiryDate),
        DateOfLastV5CIssued: ParseOptionalDate(DateOfLastV5CIssued),
        MarkedForExport: MarkedForExport,
        MonthOfFirstRegistration: MonthOfFirstRegistration,
        TypeApproval: string.IsNullOrWhiteSpace(TypeApproval) ? null : TypeApproval.Trim());

    private static DateOnly? ParseOptionalDate(string? raw) =>
        DateOnly.TryParseExact(raw, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)
            ? date
            : null;

    private static string InferArchetype(string? typeApproval) =>
        string.Equals(typeApproval, "N1", StringComparison.OrdinalIgnoreCase)
            ? "van"
            : "unknown";
}
