using System.Net;
using System.Text.Json;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Kerbscope.AcceptanceTests;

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
    [InlineData(ProviderFailure.Busy, HttpStatusCode.ServiceUnavailable, "wait a few seconds, then try again")]
    [InlineData(ProviderFailure.Unavailable, HttpStatusCode.ServiceUnavailable, "try again")]
    public async Task DvlaFailure_GivesAClearAnswer(ProviderFailure failure, HttpStatusCode status, string advice)
    {
        await using var factory = With(new FailingDvla(new ProviderException("DVLA", failure)));
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "YP17KRI" });

        Assert.Equal(status, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Contains(advice, body.GetProperty("error").GetString(), StringComparison.OrdinalIgnoreCase);
        Assert.Equal(status == HttpStatusCode.ServiceUnavailable, response.Headers.RetryAfter is not null);

        // The page's error box shows a failure as a title and a line (#513). A plate that is refused has neither.
        Assert.Equal(status == HttpStatusCode.ServiceUnavailable, body.TryGetProperty("title", out var title));
        if (status == HttpStatusCode.ServiceUnavailable)
        {
            Assert.EndsWith(".", title.GetString(), StringComparison.Ordinal);
            Assert.Equal(body.GetProperty("error").GetString(), $"{title.GetString()} {body.GetProperty("line").GetString()}");
        }
    }

    [Fact]
    public async Task DvlaLimitForTheDay_HasNoLineOfItsOwn_BecauseItIsNoFailure()
    {
        await using var factory = With(new FailingDvla(new ProviderException("DVLA", ProviderFailure.DailyLimit)));
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "YP17KRI" });

        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(ProviderException.NoMoreCarChecks, body.GetProperty("error").GetString());
        Assert.Equal(JsonValueKind.Null, body.GetProperty("line").ValueKind);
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

        var response = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "YP17KRI" });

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
            new { message = "Check the MOT history and mileage", registrationNumber = "YP17KRI", topic = "History" });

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
            new { message = "Check the MOT history and mileage", registrationNumber = "YP17KRI", topic = "History" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("EvidenceUnavailable", body.GetProperty("status").GetString());
        Assert.Contains("DVLA", body.GetProperty("summary").GetString(), StringComparison.Ordinal);
    }

    private sealed class Stub(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> answer) : HttpMessageHandler
    {
        public int Requests;

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref Requests);
            return answer(request, cancellationToken);
        }
    }

    /// <summary>A server with a key fetches DVSA's recall file. A test must not load the real site.</summary>
    private static void WithoutRecallFile(IServiceCollection services) =>
        services.AddHttpClient(nameof(DvsaRecallFile)).ConfigurePrimaryHttpMessageHandler(() =>
            new Stub((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound))));

    /// <summary>The app's own DVLA client, with its real retry rules, talking to a stand-in for DVLA.</summary>
    private static WebApplicationFactory<Program> WithLiveDvla(Stub stub, TimeProvider? clock = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.WithRoomForManyRequests();
            builder.UseSetting("DvlaVes:ProductionApiKey", "test-key");
            builder.ConfigureServices(services =>
            {
                if (clock is not null)
                {
                    services.RemoveAll<TimeProvider>();
                    services.AddSingleton(clock);
                }
                services.AddHttpClient<LiveDvlaVesClient>().ConfigurePrimaryHttpMessageHandler(() => stub);
                WithoutRecallFile(services);
            });
        });

    [Fact]
    public async Task LongOutage_NeverBecomesACrash_EvenWithManyPeople()
    {
        var stub = new Stub((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable)));
        await using var factory = WithLiveDvla(stub);
        using var client = factory.CreateClient();

        var answers = await Task.WhenAll(Enumerable.Range(0, 120).Select(_ =>
            client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "YP17KRI" })));

        Assert.All(answers, answer => Assert.Equal(HttpStatusCode.ServiceUnavailable, answer.StatusCode));
        // Everyone asked for the same car, so they share one request and its one retry.
        Assert.Equal(2, stub.Requests);
    }

    [Fact]
    public async Task ManyDifferentCarsAtOnce_NeverPassTheDvlaLimit_AndTheRestAreToldItIsBusy()
    {
        var sent = new System.Collections.Concurrent.ConcurrentQueue<long>();
        var stub = new Stub((_, _) =>
        {
            sent.Enqueue(System.Diagnostics.Stopwatch.GetTimestamp());
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));
        });
        await using var factory = WithLiveDvla(stub);
        using var client = factory.CreateClient();

        var answers = await Task.WhenAll(Enumerable.Range(10, 30).Select(number =>
            client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = $"YP{number}KRI" })));

        var times = sent.Order().ToList();
        Assert.InRange(times.Count, 4, 29); // Fewer than the 30 cars, although each one sent may retry once.
        for (var i = 2; i < times.Count; i++)
        {
            Assert.True(
                System.Diagnostics.Stopwatch.GetElapsedTime(times[i - 2], times[i]) > TimeSpan.FromSeconds(1),
                "Three requests went out within one second.");
        }

        Assert.All(answers, answer => Assert.Equal(HttpStatusCode.ServiceUnavailable, answer.StatusCode));
        var texts = await Task.WhenAll(answers.Select(answer => answer.Content.ReadAsStringAsync()));
        Assert.Contains(texts, text => text.Contains("We cannot check this car just yet.", StringComparison.Ordinal));
        Assert.DoesNotContain(texts, text => text.Contains("could not find", StringComparison.Ordinal));
    }

    /// <summary>The app's own DVSA client. Only the network is a stand-in.</summary>
    private static WebApplicationFactory<Program> WithLiveDvsa(Stub stub) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("DvsaMot:ApiKey", "test-key");
            builder.UseSetting("DvsaMot:ClientId", "test-client");
            builder.UseSetting("DvsaMot:ClientSecret", "test-value");
            builder.UseSetting("DvsaMot:TokenUrl", "https://login.example.test/token");
            builder.ConfigureServices(services =>
            {
                WithoutRecallFile(services);
                services.AddHttpClient<LiveDvsaMotClient>().ConfigurePrimaryHttpMessageHandler(() => stub);
                services.AddHttpClient(nameof(DvsaOAuthTokenProvider)).ConfigurePrimaryHttpMessageHandler(() =>
                    new Stub((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
                    {
                        Content = JsonContent.Create(new { access_token = "t", expires_in = 3600 })
                    })));
            });
        });

    [Fact]
    public async Task ManyDifferentMotHistoriesAtOnce_NeverPassTheDvsaLimit()
    {
        var sent = new System.Collections.Concurrent.ConcurrentQueue<long>();
        var stub = new Stub((_, _) =>
        {
            sent.Enqueue(System.Diagnostics.Stopwatch.GetTimestamp());
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        await using var factory = WithLiveDvsa(stub);

        await Task.WhenAll(Enumerable.Range(10, 25).SelectMany(number => new[] { number, number }).Select(async number =>
        {
            await using var scope = factory.Services.CreateAsyncScope();
            await scope.ServiceProvider.GetRequiredService<IDvsaMotClient>().GetVehicleMotProfileAsync($"YP{number}KRI");
        }));

        // Each car was asked for twice at the same moment.
        var times = sent.Order().ToList();
        Assert.Equal(25, times.Count);
        for (var i = 10; i < times.Count; i++)
        {
            Assert.True(
                System.Diagnostics.Stopwatch.GetElapsedTime(times[i - 10], times[i]) >= TimeSpan.FromSeconds(1),
                "Eleven requests went out within one second.");
        }
    }

    [Fact]
    public async Task AfterSlowDown_NoOtherMotHistoryIsAskedForEither()
    {
        var stub = new Stub((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.TooManyRequests)));
        await using var factory = WithLiveDvsa(stub);
        await using var scope = factory.Services.CreateAsyncScope();
        var dvsa = scope.ServiceProvider.GetRequiredService<IDvsaMotClient>();

        foreach (var plate in new[] { "YP17KRI", "LD21VWI" })
        {
            var error = await Assert.ThrowsAsync<ProviderException>(() => dvsa.GetVehicleMotProfileAsync(plate));
            Assert.Equal(ProviderFailure.RateLimited, error.Failure);
        }

        Assert.Equal(1, stub.Requests);
    }

    [Fact]
    public async Task AfterSlowDown_NoOtherCarIsSentEither()
    {
        var stub = new Stub((_, _) =>
        {
            var response = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
            response.Headers.RetryAfter = new(TimeSpan.FromSeconds(90));
            return Task.FromResult(response);
        });
        await using var factory = WithLiveDvla(stub);
        using var client = factory.CreateClient();

        await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "YP17KRI" });
        var next = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "LD21VWI" });

        Assert.Equal(1, stub.Requests);
        Assert.Contains("too many requests", await next.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.InRange(next.Headers.RetryAfter!.Delta!.Value.TotalSeconds, 60, 90);
    }

    [Fact]
    public async Task EverySampleCar_CanBeChecked_AndCannotBeARealPlate()
    {
        await using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var samples = await client.GetFromJsonAsync<JsonElement>("/v1/vehicles/sample-cars");
        var plates = samples.GetProperty("plates").EnumerateArray().Select(p => p.GetString()!).ToList();

        Assert.NotEmpty(plates);
        // "Current Style registrations cannot contain an 'I' or a 'Q'": https://dvlaregistrations.dvla.gov.uk/help/
        Assert.All(plates, plate => Assert.Matches("^[A-Z]{2}[0-9]{2} [A-Z]{2}I$", plate));
        foreach (var plate in plates)
        {
            var response = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = plate });
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }
    }

    [Fact]
    public async Task WithoutADvlaKey_TheAnswerDoesNotPromiseSampleCars()
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("DvsaMot:ApiKey", "test-key");
            builder.UseSetting("DvsaMot:ClientId", "test-client");
            builder.UseSetting("DvsaMot:ClientSecret", "test-value");
            builder.UseSetting("DvsaMot:TokenUrl", "https://login.example.test/token");
            builder.ConfigureServices(WithoutRecallFile);
        });
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "YP17KRI" });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Contains("not connected to DVLA", await response.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        var samples = await client.GetFromJsonAsync<JsonElement>("/v1/vehicles/sample-cars");
        Assert.Equal(0, samples.GetProperty("plates").GetArrayLength());
    }

    [Fact]
    public async Task UnknownPlate_IsNotFound_WhenDvlaWasAsked()
    {
        var stub = new Stub((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound)));
        await using var factory = WithLiveDvla(stub);
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "YP17KRI" });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Contains("We could not find that number plate.", await response.Content.ReadAsStringAsync(), StringComparison.Ordinal);

        var again = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "YP17 KRI" });
        Assert.Equal(HttpStatusCode.NotFound, again.StatusCode);
        Assert.Equal(1, stub.Requests);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task RateLimit_IsPassedOnAtOnce_WithoutSendingMore(bool waitIsADate)
    {
        var clock = new FixedClock();
        var stub = new Stub((_, _) =>
        {
            var response = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
            response.Headers.RetryAfter = waitIsADate
                ? new(clock.GetUtcNow().AddSeconds(90))
                : new(TimeSpan.FromSeconds(90));
            return Task.FromResult(response);
        });
        await using var factory = WithLiveDvla(stub, clock);
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "YP17KRI" });

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.InRange(response.Headers.RetryAfter!.Delta!.Value.TotalSeconds, 70, 90);
        Assert.Contains("too many requests", await response.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal(1, stub.Requests);
    }

    private sealed class FixedClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(2024, 2, 29, 12, 0, 0, TimeSpan.Zero);
    }

    private sealed class HangingDvla : IDvlaVesClient
    {
        public async Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default)
        {
            await Task.Delay(Timeout.Infinite, ct);
            return null;
        }
    }

    [Theory]
    [InlineData("/v1/assistant/run")]
    [InlineData("/v1/assistant/stream")]
    public async Task AssistantOutOfTime_SaysSo(string path)
    {
        await using var factory = With(new HangingDvla()).WithWebHostBuilder(builder =>
            builder.UseSetting("AgentHarness:MaximumRunDurationSeconds", "5"));
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync(
            path,
            new { message = "Check the MOT history and mileage", registrationNumber = "YP17KRI", topic = "History" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains("took too long", body, StringComparison.Ordinal);
        Assert.Contains("EvidenceUnavailable", body, StringComparison.Ordinal);
        Assert.Equal(path.EndsWith("stream", StringComparison.Ordinal), body.Contains("event: final-result", StringComparison.Ordinal));
    }

    /// <summary>DVSA answers from the sample data until it is switched off.</summary>
    private sealed class SwitchableDvsa(IDvsaMotClient inner) : IDvsaMotClient
    {
        public bool Down { get; set; }

        public Task<IReadOnlyList<MotTestRecord>> GetMotHistoryAsync(string registrationNumber, CancellationToken ct = default) =>
            Down ? throw new ProviderException("DVSA", ProviderFailure.Unavailable) : inner.GetMotHistoryAsync(registrationNumber, ct);

        public Task<DvsaMotProfile?> GetVehicleMotProfileAsync(string registrationNumber, CancellationToken ct = default) =>
            Down ? throw new ProviderException("DVSA", ProviderFailure.Unavailable) : inner.GetVehicleMotProfileAsync(registrationNumber, ct);
    }

    [Theory]
    [InlineData("full check first", "mock")]
    [InlineData("nothing first", "unavailable")]
    public async Task Outage_IsSavedOnlyWhenItReplacesNoFullCheck(string before, string expectedSource)
    {
        var dvsa = new SwitchableDvsa(new MockVehicleDataProvider());
        await using var factory = With(dvsa: dvsa);
        using var client = factory.CreateClient();
        var driver = Guid.NewGuid().ToString();
        client.DefaultRequestHeaders.Add("X-Dev-User", driver);
        var plate = new { registrationNumber = "YP17KRI" };

        if (before == "full check first")
        {
            await client.PostAsJsonAsync("/v1/cases/save-car", plate);
        }

        dvsa.Down = true;
        var save = await client.PostAsJsonAsync("/v1/cases/save-car", plate);
        Assert.Equal(HttpStatusCode.OK, save.StatusCode);

        var saved = await factory.Services.GetRequiredService<IVehicleCaseMemoryStore>().GetCaseAsync(driver, "YP17KRI");
        Assert.Equal(expectedSource, saved!.MotSource);
    }
}
