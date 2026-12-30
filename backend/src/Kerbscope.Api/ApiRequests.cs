using System.Text.Json.Serialization;
using Kerbscope.Core.Models;

namespace Kerbscope.Api;

public sealed record VehicleAuditRequest(string RegistrationNumber);

public sealed record AuditProvenance(string VehicleSource, string MotSource, DateTimeOffset? FetchedAtUtc);

public sealed record VehicleAuditResponse(
    DvlaVehicleRecord Vehicle,
    IReadOnlyList<MotTestRecord> MotHistory,
    bool MotHistoryRead,
    RecallStatus? Recall,
    ModelRecalls ModelRecalls,
    SimilarCarsResult SimilarCars,
    MileageAndUlezReport Verification,
    AuditProvenance Provenance,
    DateOnly? MotTestDueDate);

/// <summary>What is saved for one car. It has no records from DVLA or DVSA.</summary>
/// <param name="KeptEarlier">True when DVSA did not answer, so an earlier save stayed as it was.</param>
public sealed record SaveCarResponse(
    string RegistrationNumber,
    string? Make,
    string? Model,
    DateOnly? MotExpiryDate,
    DateOnly CheckedOn,
    bool KeptEarlier);

public sealed record SampleCarsResponse(IReadOnlyList<string> Plates);

public sealed record CraCheckRequest(
    DateOnly PurchaseDate,
    DateOnly FaultReportedDate,
    [property: JsonRequired] SellerType SellerType,
    [property: JsonRequired] PaymentMethod PaymentMethod,
    decimal? CashPriceGbp = null);
