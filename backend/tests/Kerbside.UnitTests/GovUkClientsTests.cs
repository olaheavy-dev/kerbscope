using System.Net;
using System.Text;
using System.Text.Json;
using Kerbside.Core.Verifiers;
using Kerbside.Infrastructure.GovUk;

namespace Kerbside.UnitTests;

public sealed class GovUkClientsTests
{
    [Fact]
    public void DvlaVesResponseDto_MapsFullAndOptionalFieldsCleanly()
    {
        const string json = """
            {
              "registrationNumber": "YP17KRB",
              "taxStatus": "Taxed",
              "taxDueDate": "2027-03-01",
              "motStatus": "Valid",
              "motExpiryDate": "2027-03-14",
              "make": "FORD",
              "yearOfManufacture": 2017,
              "engineCapacity": 998,
              "co2Emissions": 99,
              "fuelType": "PETROL",
              "markedForExport": false,
              "colour": "SILVER",
              "typeApproval": "M1",
              "euroStatus": "EURO 6",
              "dateOfLastV5CIssued": "2022-05-10",
              "monthOfFirstRegistration": "2017-03"
            }
            """;

        var dto = JsonSerializer.Deserialize<DvlaVesResponseDto>(json);
        Assert.NotNull(dto);

        var domain = dto.ToDomain();
        Assert.Equal("YP17KRB", domain.RegistrationNumber);
        Assert.Equal("FORD", domain.Make);
        Assert.Equal("Unknown", domain.Model);
        Assert.Equal(new DateOnly(2027, 3, 1), domain.TaxDueDate);
        Assert.Equal(new DateOnly(2027, 3, 14), domain.MotExpiryDate);
        Assert.Equal(new DateOnly(2022, 5, 10), domain.DateOfLastV5CIssued);
        Assert.Equal("hatchback", domain.BodyArchetype);
    }

    [Fact]
    public void DvsaMotVehicleDto_ConvertsKmToMilesAndSkipsUnreadableOdometerWithoutFalseClocking()
    {
        const string json = """
            {
              "registration": "AB12CDE",
              "make": "VOLKSWAGEN",
              "model": "GOLF",
              "motTests": [
                {
                  "completedDate": "2024-03-01T10:15:00.000Z",
                  "testResult": "PASSED",
                  "expiryDate": "2025-02-28",
                  "odometerValue": "100000",
                  "odometerUnit": "km",
                  "odometerResultType": "READ",
                  "motTestNumber": "111111111111",
                  "defects": [
                    { "text": "Nearside front brake disc worn", "type": "ADVISORY", "dangerous": false }
                  ]
                },
                {
                  "completedDate": "2025-03-01T11:00:00.000Z",
                  "testResult": "PASSED",
                  "expiryDate": "2026-02-28",
                  "odometerValue": null,
                  "odometerUnit": "mi",
                  "odometerResultType": "UNREADABLE",
                  "motTestNumber": "222222222222",
                  "defects": []
                }
              ]
            }
            """;

        var dto = JsonSerializer.Deserialize<DvsaMotVehicleDto>(json);
        Assert.NotNull(dto);

        var profile = dto.ToDomain();
        Assert.Equal("GOLF", profile.Model);
        Assert.Equal(2, profile.Tests.Count);
        Assert.Equal(62137, profile.Tests[0].OdometerMiles);
        Assert.Equal("front_left_brake", profile.Tests[0].Defects[0].Zone);
        Assert.Equal(0, profile.Tests[1].OdometerMiles);

        var report = JevVerifiers.VerifyMileageAndUlez(profile.Tests, "PETROL", "EURO 6");
        Assert.False(report.ClockingDetected);
        Assert.True(report.UlezCompliant);
    }

    [Fact]
    public async Task LiveDvlaVesClient_SendsPostBodyAndApiKeyHeader_AndReturnsNullOn404()
    {
        string? capturedBody = null;
        string? capturedApiKey = null;
        var statusToReturn = HttpStatusCode.OK;

        using var handler = new StubHttpMessageHandler(async (req, ct) =>
        {
            capturedApiKey = req.Headers.TryGetValues("x-api-key", out var vals) ? vals.FirstOrDefault() : null;
            capturedBody = req.Content is not null ? await req.Content.ReadAsStringAsync(ct) : null;

            if (statusToReturn == HttpStatusCode.NotFound)
            {
                return new HttpResponseMessage(HttpStatusCode.NotFound);
            }

            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""{"registrationNumber":"YP17KRB","make":"FORD","fuelType":"PETROL","euroStatus":"EURO 6"}""", Encoding.UTF8, "application/json")
            };
        });

        using var http = new HttpClient(handler) { BaseAddress = new Uri("https://driver-vehicle-licensing.api.gov.uk") };
        var client = new LiveDvlaVesClient(http, new DvlaVesOptions { ApiKey = "test-dvla-key" });

        var record = await client.LookupVehicleAsync("yp17 krb");
        Assert.NotNull(record);
        Assert.Equal("test-dvla-key", capturedApiKey);
        Assert.Contains("YP17KRB", capturedBody);

        statusToReturn = HttpStatusCode.NotFound;
        var missing = await client.LookupVehicleAsync("ZZ99ZZZ");
        Assert.Null(missing);
    }

    [Fact]
    public async Task LiveDvsaMotClient_CachesOAuthTokenAcrossCalls_AndSendsBearerAndApiKey()
    {
        var tokenCalls = 0;
        var apiCalls = 0;
        string? lastAuth = null;
        string? lastApiKey = null;

        using var handler = new StubHttpMessageHandler((req, _) =>
        {
            if (req.RequestUri!.AbsoluteUri.Contains("/oauth2/", StringComparison.Ordinal))
            {
                tokenCalls++;
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent("""{"access_token":"cached-bearer-token","expires_in":3600,"token_type":"Bearer"}""", Encoding.UTF8, "application/json")
                });
            }

            apiCalls++;
            lastAuth = req.Headers.Authorization?.ToString();
            lastApiKey = req.Headers.TryGetValues("x-api-key", out var vals) ? vals.FirstOrDefault() : null;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""{"registration":"YP17KRB","make":"FORD","model":"FIESTA","motTests":[]}""", Encoding.UTF8, "application/json")
            });
        });

        var options = new DvsaMotOptions
        {
            BaseUrl = "https://history.mot.api.gov.uk",
            TokenUrl = "https://login.microsoftonline.com/tenant/oauth2/v2.0/token",
            ScopeUrl = "https://tapi.dvsa.gov.uk/.default",
            ClientId = "test-client",
            ClientSecret = "test-secret",
            ApiKey = "test-dvsa-key"
        };

        using var tokenHttp = new HttpClient(handler);
        using var tokenProvider = new DvsaOAuthTokenProvider(tokenHttp, options);
        using var apiHttp = new HttpClient(handler) { BaseAddress = new Uri(options.BaseUrl) };
        var client = new LiveDvsaMotClient(apiHttp, tokenProvider, options);

        var first = await client.GetVehicleMotProfileAsync("YP17 KRB");
        var second = await client.GetVehicleMotProfileAsync("YP17 KRB");

        Assert.NotNull(first);
        Assert.NotNull(second);
        Assert.Equal("FIESTA", first.Model);
        Assert.Equal(1, tokenCalls);
        Assert.Equal(2, apiCalls);
        Assert.Equal("Bearer cached-bearer-token", lastAuth);
        Assert.Equal("test-dvsa-key", lastApiKey);
    }

    [Fact]
    public void JevVerifiers_EvaluatesHybridElectricByEuroStatusRatherThanZeroEmission()
    {
        var euro6Hybrid = JevVerifiers.VerifyMileageAndUlez([], "HYBRID ELECTRIC", "EURO 6 EA");
        Assert.True(euro6Hybrid.UlezCompliant);
        Assert.Contains("Euro 4+", euro6Hybrid.UlezReason);
        Assert.DoesNotContain("Zero-emission", euro6Hybrid.UlezReason);

        var euro5DieselHybrid = JevVerifiers.VerifyMileageAndUlez([], "DIESEL HYBRID ELECTRIC", "EURO 5");
        Assert.False(euro5DieselHybrid.UlezCompliant);

        var pureEv = JevVerifiers.VerifyMileageAndUlez([], "ELECTRICITY", "");
        Assert.True(pureEv.UlezCompliant);
        Assert.Contains("Zero-emission", pureEv.UlezReason);
    }

    [Fact]
    public void DvlaVesOptions_SwitchesBetweenUatAndProductionCleanly()
    {
        var opts = new DvlaVesOptions
        {
            Environment = "uat",
            ProductionApiKey = "prod-key",
            UatApiKey = "uat-key"
        };

        Assert.True(opts.IsUat);
        Assert.Equal("https://uat.driver-vehicle-licensing.api.gov.uk", opts.EffectiveBaseUrl);
        Assert.Equal("uat-key", opts.EffectiveApiKey);

        opts.Environment = "production";
        Assert.False(opts.IsUat);
        Assert.Equal("https://driver-vehicle-licensing.api.gov.uk", opts.EffectiveBaseUrl);
        Assert.Equal("prod-key", opts.EffectiveApiKey);
    }

    [Fact]
    public void DotEnvLoader_LoadsKeyValuesWithoutOverwritingExistingEnvironment()
    {
        var tempFile = Path.Combine(Path.GetTempPath(), $"kerbside-dotenv-{Guid.NewGuid():N}.env");
        var existingKey = $"KERBSIDE_TEST_EXISTING_{Guid.NewGuid():N}";
        var newKey = $"KERBSIDE_TEST_NEW_{Guid.NewGuid():N}";

        try
        {
            Environment.SetEnvironmentVariable(existingKey, "from-shell");
            File.WriteAllText(tempFile, $"# comment\n{existingKey}=from-file\n{newKey}=\"quoted-value\"\n");

            var count = DotEnvLoader.LoadIfPresent(tempFile);
            Assert.Equal(1, count);
            Assert.Equal("from-shell", Environment.GetEnvironmentVariable(existingKey));
            Assert.Equal("quoted-value", Environment.GetEnvironmentVariable(newKey));
        }
        finally
        {
            Environment.SetEnvironmentVariable(existingKey, null);
            Environment.SetEnvironmentVariable(newKey, null);
            if (File.Exists(tempFile)) File.Delete(tempFile);
        }
    }

    private sealed class StubHttpMessageHandler(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> handler) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            handler(request, cancellationToken);
    }
}
