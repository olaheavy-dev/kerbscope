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

public sealed record SampleCarsResponse(IReadOnlyList<string> Plates);

public sealed record CraCheckRequest(
    DateOnly PurchaseDate,
    DateOnly FaultReportedDate,
    [property: JsonRequired] SellerType SellerType,
    [property: JsonRequired] PaymentMethod PaymentMethod,
    decimal? CashPriceGbp = null);
