using System.Text.Json.Serialization;
using Kerbside.Core.Interfaces;
using Kerbside.Core.Models;
using Kerbside.Core.Verifiers;
using Kerbside.Infrastructure.Providers;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
builder.Services.AddOpenApi();
builder.Services.ConfigureHttpJsonOptions(o =>
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));

builder.Services.AddSingleton<MockVehicleDataProvider>();
builder.Services.AddSingleton<IDvlaVesClient>(sp => sp.GetRequiredService<MockVehicleDataProvider>());
builder.Services.AddSingleton<IDvsaMotClient>(sp => sp.GetRequiredService<MockVehicleDataProvider>());

var app = builder.Build();

app.MapDefaultEndpoints();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.MapGet("/health/live", () => Results.Ok(new { status = "ok", service = "kerbside-api" }))
    .WithName("HealthLive");

// Registration numbers are passed in the POST body (never in URLs) to match DVLA privacy rules.
app.MapPost("/v1/vehicles/audit", async (
    VehicleAuditRequest req,
    IDvlaVesClient dvla,
    IDvsaMotClient dvsa,
    CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(req.RegistrationNumber))
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            [nameof(req.RegistrationNumber)] = ["A UK vehicle registration number is required."]
        });
    }

    var vehicle = await dvla.LookupVehicleAsync(req.RegistrationNumber, ct);
    if (vehicle is null)
    {
        return Results.NotFound(new { error = "Vehicle registration not found in current provider." });
    }

    var motHistory = await dvsa.GetMotHistoryAsync(req.RegistrationNumber, ct);
    var verification = JevVerifiers.VerifyMileageAndUlez(motHistory, vehicle.FuelType, vehicle.EuroStatus);

    return Results.Ok(new { vehicle, motHistory, verification });
}).WithName("AuditVehicle");

app.MapPost("/v1/verifiers/quote-math", (IReadOnlyList<QuoteLineItem> items) =>
    Results.Ok(JevVerifiers.VerifyQuoteMath(items)))
    .WithName("VerifyQuoteMath");

app.MapPost("/v1/verifiers/cra-window", (CraCheckRequest req) =>
{
    if (req.FaultReportedDate < req.PurchaseDate)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            [nameof(req.FaultReportedDate)] = ["Fault reported date cannot precede the purchase date."]
        });
    }

    return Results.Ok(JevVerifiers.VerifyCraEligibility(
        req.PurchaseDate, req.FaultReportedDate, req.SellerType, req.PaymentMethod));
}).WithName("VerifyCraEligibility");

app.Run();

public sealed record VehicleAuditRequest(string RegistrationNumber);

public sealed record CraCheckRequest(
    DateOnly PurchaseDate,
    DateOnly FaultReportedDate,
    SellerType SellerType,
    PaymentMethod PaymentMethod);

public partial class Program;
