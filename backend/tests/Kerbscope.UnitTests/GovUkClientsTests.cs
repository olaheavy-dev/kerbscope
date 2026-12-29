using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;

namespace Kerbscope.UnitTests;

public sealed class GovUkClientsTests
{
    [Theory]
    [InlineData("")]
    [InlineData(", \"motTests\": []")]
    public void FirstMotDate_ReadsTheNewRegistrationReply(string history)
    {
        var json = $$"""
            {"registration":"KT26ZZI","make":"TOYOTA","model":"YARIS","motTestDueDate":"2028-02-29","hasOutstandingRecall":"Unknown"{{history}}}
            """;
        var profile = JsonSerializer.Deserialize<DvsaMotVehicleDto>(json)!.ToDomain();
        Assert.Empty(profile.Tests);
        Assert.Equal(new DateOnly(2028, 2, 29), profile.MotTestDueDate);
    }

    [Theory]
    [InlineData("null")]
    [InlineData("\"\"")]
    [InlineData("\"2027-02-29\"")]
    [InlineData("\"2028.06.15\"")]
    [InlineData("\"15/06/2028\"")]
    [InlineData("\"2028-06-15T12:00:00Z\"")]
    [InlineData("\"\\uD800\"")]
    [InlineData("20280615")]
    [InlineData("false")]
    [InlineData("{}")]
    [InlineData("[]")]
    public void FirstMotDate_IgnoresAValueOutsideTheSpecification(string date)
    {
        var json = $$"""
            {"registration":"KT26ZZI","model":"YARIS","motTestDueDate":{{date}}}
            """;
        var profile = JsonSerializer.Deserialize<DvsaMotVehicleDto>(json)!.ToDomain();
        Assert.Equal("YARIS", profile.Model);
        Assert.Null(profile.MotTestDueDate);
    }

    [Theory]
    [InlineData("2026-06-14", 1)]
    [InlineData("unreadable", 0)]
    public void FirstMotDate_IgnoresTheDateIfTheOriginalRecordHadTests(string completed, int expectedCount)
    {
        var json = $$"""
            {"registration":"KT26ZZI","motTestDueDate":"2029-06-15","motTests":[{"completedDate":"{{completed}}","testResult":"PASSED","motTestNumber":"1","defects":[]}]}
            """;
        var profile = JsonSerializer.Deserialize<DvsaMotVehicleDto>(json)!.ToDomain();
        Assert.Equal(expectedCount, profile.Tests.Count);
        Assert.Null(profile.MotTestDueDate);
    }

    [Fact]
    public void DvlaVesResponseDto_MapsFullAndOptionalFieldsCleanly()
    {
        const string json = """
            {
              "registrationNumber": "YP17KRI",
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
        Assert.Equal("YP17KRI", domain.RegistrationNumber);
        Assert.Equal("FORD", domain.Make);
        Assert.Equal("Unknown", domain.Model);
        Assert.Equal(new DateOnly(2027, 3, 1), domain.TaxDueDate);
        Assert.Equal(new DateOnly(2027, 3, 14), domain.MotExpiryDate);
        Assert.Equal(new DateOnly(2022, 5, 10), domain.DateOfLastV5CIssued);
        Assert.Equal("unknown", domain.BodyArchetype);

        Assert.Equal("M1", domain.TypeApproval);
        Assert.Null((dto with { TypeApproval = " " }).ToDomain().TypeApproval);

        var vanDomain = (dto with { TypeApproval = "N1" }).ToDomain();
        Assert.Equal("van", vanDomain.BodyArchetype);
    }

    [Fact]
    public void AnMotRecordMarksTheTestersNotesAndGivesThemNoPlaceOnTheCar()
    {
        const string json = """
            {
              "registration": "YP17KRI",
              "motTests": [{
                "completedDate": "2026-03-14T11:30:00.000Z",
                "testResult": "PASSED",
                "defects": [
                  { "text": "Manufactures engine and body covers fitted restricting inspection of components", "type": "ADVISORY", "dangerous": false },
                  { "text": "Front Brake pad(s) worn down to wear indicator (1.1.13 (a) (i))", "type": "ADVISORY", "dangerous": false }
                ]
              }]
            }
            """;

        var defects = JsonSerializer.Deserialize<DvsaMotVehicleDto>(json)!.ToDomain().Tests[0].Defects;

        Assert.Equal(((TesterNote?)TesterNote.PartNotSeen, "general"), (defects[0].Note, defects[0].Zone));
        Assert.Equal(((TesterNote?)null, "front_brakes"), (defects[1].Note, defects[1].Zone));
    }

    [Fact]
    public void DvlaVesResponseDto_PreservesNullForOmittedNumericAndExportFields()
    {
        const string json = """
            {
              "registrationNumber": "AA19AAA",
              "make": "FORD",
              "fuelType": "PETROL"
            }
            """;

        var dto = JsonSerializer.Deserialize<DvlaVesResponseDto>(json);
        Assert.NotNull(dto);

        var domain = dto.ToDomain();
        Assert.Null(domain.Co2Emissions);
        Assert.Null(domain.EngineCapacityCc);
        Assert.Null(domain.YearOfManufacture);
        Assert.Null(domain.MarkedForExport);

        var explicitZero = (dto with { Co2Emissions = 0 }).ToDomain();
        Assert.Equal(0, explicitZero.Co2Emissions);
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
        Assert.True(profile.Tests[0].OdometerAvailable);
        Assert.Equal("front_left_brake", profile.Tests[0].Defects[0].Zone);
        Assert.Equal(0, profile.Tests[1].OdometerMiles);
        Assert.False(profile.Tests[1].OdometerAvailable);

        var report = JevVerifiers.VerifyMileageAndUlez(profile.Tests, "PETROL", "EURO 6");
        Assert.False(report.ClockingDetected);
        Assert.True(report.UlezCompliant);
    }

    [Fact]
    public void DvsaMotVehicleDto_PreservesSameDayRetestChronologicalOrderWhenNewestFirst()
    {
        const string json = """
            {
              "registration": "AB12CDE",
              "make": "FORD",
              "model": "FOCUS",
              "motTests": [
                {
                  "completedDate": "2025-05-12T15:00:00.000Z",
                  "testResult": "PASSED",
                  "expiryDate": "2026-05-11",
                  "odometerValue": "50010",
                  "odometerUnit": "mi",
                  "odometerResultType": "READ",
                  "motTestNumber": "222222222222",
                  "defects": []
                },
                {
                  "completedDate": "2025-05-12T09:00:00.000Z",
                  "testResult": "FAILED",
                  "expiryDate": null,
                  "odometerValue": "50000",
                  "odometerUnit": "mi",
                  "odometerResultType": "READ",
                  "motTestNumber": "111111111111",
                  "defects": []
                }
              ]
            }
            """;

        var dto = JsonSerializer.Deserialize<DvsaMotVehicleDto>(json);
        Assert.NotNull(dto);

        var profile = dto.ToDomain();
        Assert.Equal(2, profile.Tests.Count);
        Assert.Equal(50000, profile.Tests[0].OdometerMiles);
        Assert.Equal(50010, profile.Tests[1].OdometerMiles);

        var report = JevVerifiers.VerifyMileageAndUlez(profile.Tests, "PETROL", "EURO 6");
        Assert.False(report.ClockingDetected);
        Assert.Empty(report.ClockingFlags);
    }

    [Fact]
    public void DvsaMotVehicleDto_DetectsClockingWhenExplicitReadOdometerDropsToZero()
    {
        const string json = """
            {
              "registration": "AB12CDE",
              "make": "FORD",
              "model": "FOCUS",
              "motTests": [
                {
                  "completedDate": "2025-05-12T10:00:00.000Z",
                  "testResult": "PASSED",
                  "expiryDate": "2026-05-11",
                  "odometerValue": "0",
                  "odometerUnit": "mi",
                  "odometerResultType": "READ",
                  "motTestNumber": "222222222222",
                  "defects": []
                },
                {
                  "completedDate": "2024-05-12T10:00:00.000Z",
                  "testResult": "PASSED",
                  "expiryDate": "2025-05-11",
                  "odometerValue": "80000",
                  "odometerUnit": "mi",
                  "odometerResultType": "READ",
                  "motTestNumber": "111111111111",
                  "defects": []
                }
              ]
            }
            """;

        var dto = JsonSerializer.Deserialize<DvsaMotVehicleDto>(json);
        Assert.NotNull(dto);

        var profile = dto.ToDomain();
        Assert.All(profile.Tests, t => Assert.True(t.OdometerAvailable));

        var report = JevVerifiers.VerifyMileageAndUlez(profile.Tests, "PETROL", "EURO 6");
        Assert.True(report.ClockingDetected);
        Assert.Single(report.ClockingFlags);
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
                Content = new StringContent("""{"registrationNumber":"YP17KRI","make":"FORD","fuelType":"PETROL","euroStatus":"EURO 6"}""", Encoding.UTF8, "application/json")
            };
        });

        using var http = new HttpClient(handler) { BaseAddress = new Uri("https://driver-vehicle-licensing.api.gov.uk") };
        var client = new LiveDvlaVesClient(http, new DvlaVesOptions { ApiKey = "test-dvla-key" });

        var record = await client.LookupVehicleAsync("yp17 kri");
        Assert.NotNull(record);
        Assert.Equal("test-dvla-key", capturedApiKey);
        Assert.Contains("YP17KRI", capturedBody);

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
                Content = new StringContent("""{"registration":"YP17KRI","make":"FORD","model":"FIESTA","motTests":[]}""", Encoding.UTF8, "application/json")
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

        var first = await client.GetVehicleMotProfileAsync("YP17 KRI");
        var second = await client.GetVehicleMotProfileAsync("YP17 KRI");

        Assert.NotNull(first);
        Assert.NotNull(second);
        Assert.Equal("FIESTA", first.Model);
        Assert.Equal(1, tokenCalls);
        Assert.Equal(2, apiCalls);
        Assert.Equal("Bearer cached-bearer-token", lastAuth);
        Assert.Equal("test-dvsa-key", lastApiKey);
    }

    /// <summary>A request that arrives while the first sign-in is being saved must not see half of it (#335).</summary>
    [Fact]
    public async Task DvsaSignIn_ReadWhileItIsSaved_NeverFails()
    {
        var options = new DvsaMotOptions
        {
            BaseUrl = "https://history.mot.api.gov.uk",
            TokenUrl = "https://login.microsoftonline.com/tenant/oauth2/v2.0/token",
            ScopeUrl = "https://tapi.dvsa.gov.uk/.default",
            ClientId = "test-client",
            ClientSecret = "test-secret",
            ApiKey = "test-dvsa-key"
        };

        // The moment is very short, so many new providers are each read from several threads.
        for (var round = 0; round < 400; round++)
        {
            using var handler = new StubHttpMessageHandler(async (_, _) =>
            {
                await Task.Yield();
                return new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent("""{"access_token":"token","expires_in":3600}""", Encoding.UTF8, "application/json")
                };
            });
            using var http = new HttpClient(handler);
            using var provider = new DvsaOAuthTokenProvider(http, options);

            var tokens = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => Task.Run(async () =>
            {
                List<Task<string>> asked = [];
                do
                {
                    asked.Add(provider.GetAccessTokenAsync());
                    await Task.Yield(); // Lets the sign-in finish when there are few threads.
                }
                while (!asked[^1].IsCompleted);

                return await Task.WhenAll(asked);
            })));

            Assert.All(tokens.SelectMany(t => t), token => Assert.Equal("token", token));
        }
    }

    [Fact]
    public void JevVerifiers_EvaluatesHybridElectricByEuroStatusRatherThanZeroEmission()
    {
        var euro6Hybrid = JevVerifiers.VerifyMileageAndUlez([], "HYBRID ELECTRIC", "EURO 6 EA");
        Assert.True(euro6Hybrid.UlezCompliant);
        Assert.Contains("Euro 6 cars meet", euro6Hybrid.UlezReason);
        Assert.DoesNotContain("Electric cars", euro6Hybrid.UlezReason);

        var euro5DieselHybrid = JevVerifiers.VerifyMileageAndUlez([], "DIESEL HYBRID ELECTRIC", "EURO 5");
        Assert.False(euro5DieselHybrid.UlezCompliant);

        var pureEv = JevVerifiers.VerifyMileageAndUlez([], "ELECTRICITY", "");
        Assert.True(pureEv.UlezCompliant);
        Assert.Contains("Electric cars meet", pureEv.UlezReason);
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
    public async Task AKeptMotAnswerKeepsTheTimeItWasFetched()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero));
        var fetched = clock.GetUtcNow();
        using var cache = new InMemoryVehicleResponseCache(TimeSpan.FromHours(24), clock);
        var client = new CachingDvsaMotClient(new MockVehicleDataProvider(clock), cache, clock);

        Assert.Equal(fetched, (await client.GetVehicleMotProfileAsync("YP17KRI"))!.FetchedAtUtc);
        clock.Advance(TimeSpan.FromHours(3));
        Assert.Equal(fetched, (await client.GetVehicleMotProfileAsync("YP17KRI"))!.FetchedAtUtc);
    }

    [Theory]
    [InlineData(9, 8, 8)]
    [InlineData(8, 9, 8)]
    [InlineData(9, null, 9)]
    [InlineData(null, 9, 9)]
    [InlineData(null, null, null)]
    public void ThePageGetsTheOlderFetchTime(int? vehicleHour, int? motHour, int? expectedHour)
    {
        static DateTimeOffset? At(int? hour) => hour is { } h ? new DateTimeOffset(2026, 12, 20, h, 0, 0, TimeSpan.Zero) : null;
        var vehicle = new DvlaVehicleRecord("A", "FORD", "FIESTA", 2017, "BLUE", "PETROL", 1, 1, "EURO 6", "Taxed", "Valid", "hatchback", FetchedAtUtc: At(vehicleHour));

        Assert.Equal(At(expectedHour), DvsaMotProfile.OlderFetch(vehicle, new DvsaMotProfile("A", "FORD", "FIESTA", [], At(motHour))));
        Assert.Equal(At(vehicleHour), DvsaMotProfile.OlderFetch(vehicle, null));
    }

    [Fact]
    public async Task VehicleResponseCache_CachesDvlaAndDvsaFor24HoursAndExpiresAfterTtl()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero));
        using var cache = new InMemoryVehicleResponseCache(TimeSpan.FromHours(24), clock);

        var dvlaCalls = 0;
        using var dvlaHandler = new StubHttpMessageHandler((_, _) =>
        {
            dvlaCalls++;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""{"registrationNumber":"YD25GRI","make":"FORD","fuelType":"HYBRID ELECTRIC","euroStatus":"EURO 6 EA"}""", Encoding.UTF8, "application/json")
            });
        });

        using var dvlaHttp = new HttpClient(dvlaHandler) { BaseAddress = new Uri("https://driver-vehicle-licensing.api.gov.uk") };
        var liveDvla = new LiveDvlaVesClient(dvlaHttp, new DvlaVesOptions { ProductionApiKey = "test-key" });
        var cachedDvla = new CachingDvlaVesClient(liveDvla, cache, clock);
        var firstFetch = clock.GetUtcNow();

        var r1 = await cachedDvla.LookupVehicleAsync("yd25 gri");
        clock.Advance(TimeSpan.FromMinutes(30));
        var r2 = await cachedDvla.LookupVehicleAsync("YD25GRI");
        Assert.Equal(firstFetch, r1!.FetchedAtUtc);
        Assert.Equal(firstFetch, r2!.FetchedAtUtc);
        Assert.NotNull(r1);
        Assert.NotNull(r2);
        Assert.Equal(1, dvlaCalls);

        clock.Advance(TimeSpan.FromHours(24) + TimeSpan.FromSeconds(1));
        var r3 = await cachedDvla.LookupVehicleAsync("YD25GRI");
        Assert.NotNull(r3);
        Assert.Equal(2, dvlaCalls);
    }

    [Fact]
    public void VehicleResponseCache_EvictsExpiredEntriesAutomaticallyAndRespectsCapacityBound()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero));
        using var cache = new InMemoryVehicleResponseCache(TimeSpan.FromHours(24), clock, maxEntriesPerStore: 2);

        var rec1 = new DvlaVehicleRecord("AA11AAA", "FORD", "FIESTA", 2020, "BLUE", "PETROL", 999, 100, "EURO 6", "Taxed", "Valid", "hatchback");
        var rec2 = rec1 with { RegistrationNumber = "BB22BBB" };
        var rec3 = rec1 with { RegistrationNumber = "CC33CCC" };

        cache.SetDvla("AA11AAA", rec1);
        clock.Advance(TimeSpan.FromMinutes(1));
        cache.SetDvla("BB22BBB", rec2);
        Assert.Equal(2, cache.DvlaEntryCount);

        // Inserting a 3rd entry evicts the oldest entry without exceeding maxEntriesPerStore.
        clock.Advance(TimeSpan.FromMinutes(1));
        cache.SetDvla("CC33CCC", rec3);
        Assert.Equal(2, cache.DvlaEntryCount);
        Assert.False(cache.TryGetDvla("AA11AAA", out _));

        // After 24h, touching an unrelated key sweeps out expired entries automatically.
        clock.Advance(TimeSpan.FromHours(24) + TimeSpan.FromMinutes(1));
        Assert.False(cache.TryGetDvla("ZZ99ZZZ", out _));
        Assert.Equal(0, cache.DvlaEntryCount);
    }

    /// <summary>
    /// Another request saves a new answer after the old one is read and before it is removed (#353). The cache looks
    /// at the clock between the two, so the test's clock saves the new answer there, and no thread has to win a race.
    /// </summary>
    [Fact]
    public void ANewAnswerSavedWhileAnOldOneIsRemoved_Stays()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero));
        // Ends after 30 seconds, before the first timer run, so only the read can remove it.
        using var cache = new InMemoryVehicleResponseCache(TimeSpan.FromSeconds(90), clock);
        var vehicle = new DvlaVehicleRecord("AA11AAA", "FORD", "FIESTA", 2020, "BLUE", "PETROL", 999, 100, "EURO 6", "Taxed", "Valid", "hatchback");
        var mot = new DvsaMotProfile("AA11AAA", "FORD", "FIESTA", []);
        cache.SetDvla("AA11AAA", vehicle);
        cache.SetMotProfile("AA11AAA", mot);
        clock.Advance(TimeSpan.FromSeconds(31));

        clock.AtNextLook = () => cache.SetDvla("AA11AAA", vehicle with { Colour = "RED" });
        Assert.False(cache.TryGetDvla("AA11AAA", out _));
        clock.AtNextLook = () => cache.SetMotProfile("AA11AAA", mot with { Model = "FOCUS" });
        Assert.False(cache.TryGetMotProfile("AA11AAA", out _));

        Assert.True(cache.TryGetDvla("AA11AAA", out var keptVehicle));
        Assert.Equal("RED", keptVehicle!.Colour);
        Assert.True(cache.TryGetMotProfile("AA11AAA", out var keptMot));
        Assert.Equal("FOCUS", keptMot!.Model);
    }

    [Fact]
    public void VehicleResponseCache_ForgetsAfter24Hours_WhenNobodyChecksAnotherCar()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero));
        using var cache = new InMemoryVehicleResponseCache(TimeSpan.FromHours(24), clock);
        cache.SetDvla("AA11AAA", new DvlaVehicleRecord("AA11AAA", "FORD", "FIESTA", 2020, "BLUE", "PETROL", 999, 100, "EURO 6", "Taxed", "Valid", "hatchback"));

        clock.Advance(TimeSpan.FromHours(23));
        clock.FireTimers();
        Assert.Equal(1, cache.DvlaEntryCount);

        clock.Advance(TimeSpan.FromHours(1));
        clock.FireTimers();
        Assert.Equal(0, cache.DvlaEntryCount);
        Assert.Equal(TimeSpan.FromMinutes(1), clock.ShortestPeriod);
    }

    /// <summary>The privacy page says "up to 24 hours", so using an answer again must not keep it longer.</summary>
    [Fact]
    public async Task AnAnswerUsedAgainJustBeforeTheEndIsStillGoneAfter24Hours()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero));
        using var cache = new InMemoryVehicleResponseCache(timeProvider: clock);
        var records = new MockVehicleDataProvider(clock);
        var dvla = new CachingDvlaVesClient(records, cache, clock);
        var dvsa = new CachingDvsaMotClient(records, cache, clock);
        var fetched = clock.GetUtcNow();
        await dvla.LookupVehicleAsync("YP17KRI");
        await dvsa.GetVehicleMotProfileAsync("YP17KRI");

        clock.Advance(TimeSpan.FromHours(24) - TimeSpan.FromMinutes(2));
        Assert.Equal(fetched, (await dvla.LookupVehicleAsync("YP17KRI"))!.FetchedAtUtc);
        Assert.Equal(fetched, (await dvsa.GetVehicleMotProfileAsync("YP17KRI"))!.FetchedAtUtc);

        clock.Advance(TimeSpan.FromMinutes(2));
        Assert.Equal(clock.GetUtcNow(), (await dvla.LookupVehicleAsync("YP17KRI"))!.FetchedAtUtc);
        Assert.Equal(clock.GetUtcNow(), (await dvsa.GetVehicleMotProfileAsync("YP17KRI"))!.FetchedAtUtc);
    }

    /// <summary>The timer runs each minute, so an answer that came between two runs must go at the run before its end.</summary>
    [Fact]
    public async Task AnAnswerThatCameBetweenTwoTimerRunsIsNeverKeptOver24Hours()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero));
        using var cache = new InMemoryVehicleResponseCache(timeProvider: clock);
        var records = new MockVehicleDataProvider(clock);
        clock.Advance(TimeSpan.FromSeconds(1));
        await new CachingDvlaVesClient(records, cache, clock).LookupVehicleAsync("YP17KRI");
        await new CachingDvsaMotClient(records, cache, clock).GetVehicleMotProfileAsync("YP17KRI");
        Assert.Equal((1, 1), (cache.DvlaEntryCount, cache.MotEntryCount));

        // The last run before the answers are 24 hours old: they are 23:59:59 old, and the next run is too late.
        clock.Advance(TimeSpan.FromHours(24) - TimeSpan.FromSeconds(1));
        clock.FireTimers();
        Assert.Equal((0, 0), (cache.DvlaEntryCount, cache.MotEntryCount));
    }

    [Fact]
    public async Task AnAnswerIsGoneAfter24HoursAlsoWhenTheServersClockGoesBack()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero));
        using var cache = new InMemoryVehicleResponseCache(timeProvider: clock);
        var records = new MockVehicleDataProvider(clock);
        await new CachingDvlaVesClient(records, cache, clock).LookupVehicleAsync("YP17KRI");
        await new CachingDvsaMotClient(records, cache, clock).GetVehicleMotProfileAsync("YP17KRI");

        clock.TurnBack(TimeSpan.FromHours(1));
        clock.Advance(TimeSpan.FromHours(23));
        clock.FireTimers();
        Assert.Equal((1, 1), (cache.DvlaEntryCount, cache.MotEntryCount));

        clock.Advance(TimeSpan.FromHours(1));
        clock.FireTimers();
        Assert.Equal((0, 0), (cache.DvlaEntryCount, cache.MotEntryCount));
    }

    [Fact]
    public void DvsaMotVehicleDto_ClassifyZonePreservesLocationAndUsesNonSpecificFallback()
    {
        Assert.Equal("front_left_brake", DvsaMotVehicleDto.ClassifyZone("Nearside front brake disc worn"));
        Assert.Equal("rear_right_brake", DvsaMotVehicleDto.ClassifyZone("Offside rear brake disc worn"));
        Assert.Equal("rear_brakes", DvsaMotVehicleDto.ClassifyZone("Rear brake pads wearing thin"));
        Assert.Equal("brakes", DvsaMotVehicleDto.ClassifyZone("Brake pipe corroded"));

        Assert.Equal("front_left_suspension", DvsaMotVehicleDto.ClassifyZone("Nearside front suspension arm bush worn"));
        Assert.Equal("rear_right_suspension", DvsaMotVehicleDto.ClassifyZone("Offside rear suspension coil spring fractured"));
        Assert.Equal("suspension", DvsaMotVehicleDto.ClassifyZone("Suspension component excessively worn"));
    }

    [Fact]
    public async Task UnconfiguredDvsaMotClient_NeverReturnsMockFixtures()
    {
        var unconfigured = new UnconfiguredDvsaMotClient();
        var history = await unconfigured.GetMotHistoryAsync("MK15 CLI");
        Assert.Empty(history);
    }

    [Fact]
    public void ServiceDefaults_RedactsDvsaRegistrationPathForTelemetry()
    {
        var redacted = Microsoft.Extensions.Hosting.Extensions.RedactDvsaRegistrationPath("/v1/trade/vehicles/registration/YD25GRI");
        Assert.Equal("/v1/trade/vehicles/registration/{redacted}", redacted);
        Assert.Null(Microsoft.Extensions.Hosting.Extensions.RedactDvsaRegistrationPath("/vehicle-enquiry/v1/vehicles"));
    }

    [Fact]
    public void DotEnvLoader_LoadsKeyValuesWithoutOverwritingExistingEnvironment()
    {
        var tempFile = Path.Combine(Path.GetTempPath(), $"kerbscope-dotenv-{Guid.NewGuid():N}.env");
        var existingKey = $"KERBSCOPE_TEST_EXISTING_{Guid.NewGuid():N}";
        var newKey = $"KERBSCOPE_TEST_NEW_{Guid.NewGuid():N}";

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

    private sealed class MutableTimeProvider(DateTimeOffset startUtc) : TimeProvider
    {
        private DateTimeOffset _now = startUtc;
        public override DateTimeOffset GetUtcNow() => _now;
        private TimeSpan _elapsed;
        public override long TimestampFrequency => TimeSpan.TicksPerSecond;

        /// <summary>Runs once, at the next look at the clock: a test uses it to put another request in between.</summary>
        public Action? AtNextLook { get; set; }

        public override long GetTimestamp()
        {
            var act = AtNextLook;
            AtNextLook = null;
            act?.Invoke();
            return _elapsed.Ticks;
        }

        public void Advance(TimeSpan delta)
        {
            _now = _now.Add(delta);
            _elapsed += delta;
        }

        /// <summary>Somebody corrects the server's clock. No time passes.</summary>
        public void TurnBack(TimeSpan delta) => _now = _now.Subtract(delta);

        private readonly List<(Action Fire, TimeSpan Period)> _timers = [];
        public TimeSpan ShortestPeriod => _timers.Min(timer => timer.Period);
        public void FireTimers() => _timers.ForEach(timer => timer.Fire());

        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period)
        {
            _timers.Add((() => callback(state), period));
            return new StoppedTimer();
        }

        private sealed class StoppedTimer : ITimer
        {
            public bool Change(TimeSpan dueTime, TimeSpan period) => true;
            public void Dispose() { }
            public ValueTask DisposeAsync() => ValueTask.CompletedTask;
        }
    }

    [Fact]
    public void MissingDateDoesNotInventAnEarlierTest()
    {
        const string json = """
            {"registration":"YP17KRI","motTests":[{"completedDate":" ","testResult":"FAILED"}]}
            """;
        Assert.Empty(JsonSerializer.Deserialize<DvsaMotVehicleDto>(json)!.ToDomain().Tests);
    }

    [Fact]
    public void DamagedTimeKeepsTheKnownDayAndFault()
    {
        const string json = """
            {"registration":"YP17KRI","motTests":[{"completedDate":"2024-02-29Tbad","testResult":"FAILED",
              "defects":[{"type":"MAJOR","text":"Test fault"}]}]}
            """;
        var test = Assert.Single(JsonSerializer.Deserialize<DvsaMotVehicleDto>(json)!.ToDomain().Tests);
        Assert.Equal(new DateOnly(2024, 2, 29), test.CompletedDate);
        Assert.Null(test.CompletedAtUtc);
        Assert.Equal("Test fault", Assert.Single(test.Defects).Text);
    }
}
