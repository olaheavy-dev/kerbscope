using System.Text.Json.Serialization;
using Kerbscope.Core.Models;

namespace Kerbscope.Api;

public sealed record VehicleAuditRequest(string RegistrationNumber);

public sealed record SampleCarsResponse(IReadOnlyList<string> Plates);

public sealed record CraCheckRequest(
    DateOnly PurchaseDate,
    DateOnly FaultReportedDate,
    [property: JsonRequired] SellerType SellerType,
    [property: JsonRequired] PaymentMethod PaymentMethod,
    decimal? CashPriceGbp = null);
