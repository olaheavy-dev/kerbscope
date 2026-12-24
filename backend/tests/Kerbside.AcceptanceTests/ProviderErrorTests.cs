using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Kerbside.Core.Interfaces;
using Kerbside.Core.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Kerbside.AcceptanceTests;

/// <summary>What a person gets when DVLA or DVSA refuses a plate or is not working (#60).</summary>
public sealed class ProviderErrorTests
{
    private sealed class FailingDvla(ProviderException error) : IDvlaVesClient
    {
        public Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default) =>
            throw error;
    }

    private sealed class FailingDvsa(ProviderException error) : IDvsaMotClient
    {
        public Task<IReadOnlyList<MotTestRecord>> GetMotHistoryAsync(string registrationNumber, CancellationToken ct = default) =>
            throw error;

        public Task<DvsaMotProfile?> GetVehicleMotProfileAsync(string registrationNumber, CancellationToken ct = default) =>
            throw error;
    }

    private static WebApplicationFactory<Program> With(IDvlaVesClient? dvla = null, IDvsaMotClient? dvsa = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            if (dvla is not null)
            {
                services.RemoveAll<IDvlaVesClient>();
                services.AddSingleton(dvla);
            }
            if (dvsa is not null)
            {
                services.RemoveAll<IDvsaMotClient>();
                services.AddSingleton(dvsa);
            }
        }));

    [Theory]
    [InlineData(ProviderFailure.InvalidRegistration, HttpStatusCode.BadRequest, "check it")]
    [InlineData(ProviderFailure.RateLimited, HttpStatusCode.ServiceUnavailable, "try again")]
    [InlineData(ProviderFailure.Unavailable, HttpStatusCode.ServiceUnavailable, "try again")]
    public async Task DvlaFailure_GivesAClearAnswer(ProviderFailure failure, HttpStatusCode status, string advice)
    {
        await using var factory = With(new FailingDvla(new ProviderException("DVLA", failure)));
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "YP17KRB" });

        Assert.Equal(status, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Contains(advice, body.GetProperty("error").GetString(), StringComparison.OrdinalIgnoreCase);
        Assert.Equal(status == HttpStatusCode.ServiceUnavailable, response.Headers.RetryAfter is not null);
    }

    [Fact]
    public async Task UnknownPlate_StillGives404()
    {
        await using var factory = With();
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "ZZ99ZZZ" });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Theory]
    [InlineData(ProviderFailure.Unavailable)]
    [InlineData(ProviderFailure.RateLimited)]
    [InlineData(ProviderFailure.InvalidRegistration)]
    public async Task DvsaFailure_StillShowsTheCar_AndNeverSaysItHasNoTests(ProviderFailure failure)
    {
        await using var factory = With(dvsa: new FailingDvsa(new ProviderException("DVSA", failure)));
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "YP17KRB" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("FORD", body.GetProperty("vehicle").GetProperty("make").GetString());
        Assert.False(body.GetProperty("motHistoryRead").GetBoolean());
        Assert.Equal("unavailable", body.GetProperty("provenance").GetProperty("motSource").GetString());
    }

    [Fact]
    public async Task DvsaFailure_AssistantAnswersAndSaysTheHistoryWasNotChecked()
    {
        await using var factory = With(dvsa: new FailingDvsa(new ProviderException("DVSA", ProviderFailure.Unavailable)));
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync(
            "/v1/assistant/run",
            new { message = "Check the MOT history and mileage", registrationNumber = "YP17KRB" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var summary = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("summary").GetString();
        Assert.Contains("MOT history could not be checked", summary, StringComparison.Ordinal);
        Assert.DoesNotContain("no MOT tests recorded", summary, StringComparison.Ordinal);
    }

    [Fact]
    public async Task DvlaFailure_AssistantEndsCleanlyAndSaysWhy()
    {
        await using var factory = With(new FailingDvla(new ProviderException("DVLA", ProviderFailure.Unavailable)));
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync(
            "/v1/assistant/run",
            new { message = "Check the MOT history and mileage", registrationNumber = "YP17KRB" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("EvidenceUnavailable", body.GetProperty("status").GetString());
        Assert.Contains("DVLA", body.GetProperty("summary").GetString(), StringComparison.Ordinal);
    }
}
