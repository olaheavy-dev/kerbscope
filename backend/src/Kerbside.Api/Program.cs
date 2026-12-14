using Kerbside.Core.Interfaces;
using Kerbside.Core.Models;
using Kerbside.Core.Verifiers;
using Kerbside.Infrastructure.Providers;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
builder.Services.AddOpenApi();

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

app.MapGet("/v1/vehicles/{registration}", async (
    string registration,
    IDvlaVesClient dvla,
    IDvsaMotClient dvsa,
    CancellationToken ct) =>
{
    var vehicle = await dvla.LookupVehicleAsync(registration, ct);
    if (vehicle is null)
    {
        return Results.NotFound(new { error = "Vehicle registration not found in current provider." });
    }

    var motHistory = await dvsa.GetMotHistoryAsync(registration, ct);
    var verification = JevVerifiers.VerifyMileageAndUlez(motHistory, vehicle.FuelType, vehicle.EuroStatus);

    return Results.Ok(new { vehicle, motHistory, verification });
}).WithName("GetVehicleAudit");

app.MapPost("/v1/verifiers/quote-math", (IReadOnlyList<QuoteLineItem> items) =>
    Results.Ok(JevVerifiers.VerifyQuoteMath(items)))
    .WithName("VerifyQuoteMath");

app.MapPost("/v1/verifiers/cra-window", (CraCheckRequest req) =>
    Results.Ok(JevVerifiers.VerifyCraEligibility(req.PurchaseDate, req.FaultReportedDate, req.SellerType, req.PaymentMethod)))
    .WithName("VerifyCraEligibility");

app.Run();

public sealed record CraCheckRequest(
    DateOnly PurchaseDate,
    DateOnly FaultReportedDate,
    SellerType SellerType,
    PaymentMethod PaymentMethod);
