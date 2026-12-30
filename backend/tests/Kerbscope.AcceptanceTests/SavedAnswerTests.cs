using System.Net;
using System.Text.Json;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Infrastructure.Providers;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// Nothing is saved until the person asks, and a saved car then holds our short result only, and none of
/// the records from DVLA or DVSA (#559).
/// </summary>
public sealed class SavedAnswerTests
{
    private const string Plate = "YP17KRI";
    private const string Driver = "driver-saved";
    private const string Save = "/v1/cases/save-car";
    private const string Lookup = "/v1/cases/lookup";

    /// <summary>Gives the sample cars, counts what it is asked, and can be out of order.</summary>
    private sealed class Records(MockVehicleDataProvider inner) : IDvlaVesClient, IDvsaMotClient
    {
        public int Lookups { get; private set; }
        public bool IsDvsaDown { get; set; }

        public Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default)
        {
            Lookups++;
            return inner.LookupVehicleAsync(registrationNumber, ct);
        }

        public Task<IReadOnlyList<MotTestRecord>> GetMotHistoryAsync(string registrationNumber, CancellationToken ct = default) =>
            inner.GetMotHistoryAsync(registrationNumber, ct);

        public Task<DvsaMotProfile?> GetVehicleMotProfileAsync(string registrationNumber, CancellationToken ct = default)
        {
            Lookups++;
            return IsDvsaDown
                ? throw new ProviderException("DVSA", ProviderFailure.Unavailable)
                : inner.GetVehicleMotProfileAsync(registrationNumber, ct);
        }
    }

    private static WebApplicationFactory<Program> Server(Records? records = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseSetting("Llm:ApiKey", string.Empty)
            .UseSetting("ConnectionStrings:kerbscope", string.Empty)
            .ConfigureTestServices(services =>
            {
                if (records is null)
                {
                    return;
                }

                services.RemoveAll<IDvlaVesClient>();
                services.RemoveAll<IDvsaMotClient>();
                services.AddSingleton<IDvlaVesClient>(records);
                services.AddSingleton<IDvsaMotClient>(records);
            }));

    private static HttpClient SignedIn(WebApplicationFactory<Program> server, string driver = Driver)
    {
        var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", driver);
        return client;
    }

    private static async Task<JsonElement> PostOkAsync(HttpClient client, string path, object request)
    {
        using var response = await client.PostAsJsonAsync(path, request);
        var text = await response.Content.ReadAsStringAsync();
        Assert.True(response.StatusCode == HttpStatusCode.OK, $"{response.StatusCode}: {text}");
        return JsonElement.Parse(text);
    }

    private static string[] Names(JsonElement item) => [.. item.EnumerateObject().Select(p => p.Name).Order(StringComparer.Ordinal)];

    [Theory]
    [InlineData("History", "Check the MOT history and mileage")]
    [InlineData("Recall", "Any recalls on this car?")]
    [InlineData("Letter", "Write a letter")]
    public async Task ASignedInPerson_ChecksACarAndAsks_AndNothingIsSaved(string topic, string message)
    {
        await using var server = Server();
        using var client = SignedIn(server);
        var question = new { message, registrationNumber = Plate, topic = topic == "Recall" ? null : topic, recallQuestion = topic == "Recall" };

        using var car = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = Plate });
        using var answer = await client.PostAsJsonAsync("/v1/assistant/run", question);
        using var stream = await client.PostAsJsonAsync("/v1/assistant/stream", question);
        Assert.Equal(HttpStatusCode.OK, car.StatusCode);
        Assert.Equal(HttpStatusCode.OK, answer.StatusCode);
        Assert.Contains("event: final-result", await stream.Content.ReadAsStringAsync(), StringComparison.Ordinal);

        var store = server.Services.GetRequiredService<IVehicleCaseMemoryStore>();
        Assert.Empty(await store.ListRecentCasesAsync(Driver));
    }

    [Fact]
    public async Task ASavedCar_KeepsOurShortResult_AndNoneOfTheRecords()
    {
        await using var server = Server();
        using var client = SignedIn(server);
        var sample = await PostOkAsync(client, "/v1/vehicles/audit", new { registrationNumber = Plate });

        var saved = await PostOkAsync(client, Save, new { registrationNumber = "yp17 kri" });
        var looked = (await PostOkAsync(client, Lookup, new { registrationNumber = Plate })).GetProperty("caseFile");

        Assert.False(saved.GetProperty("keptEarlier").GetBoolean());
        // No short answer yet, so the reply leaves it out.
        Assert.Equal(["checkedOn", "keptEarlier", "make", "model", "motExpiryDate", "registrationNumber"], Names(saved));
        Assert.Equal(
            ["caseId", "checkedOn", "createdAt", "make", "model", "motExpiryDate", "motSource", "ownerId",
                "registrationNumber", "runs", "updatedAt", "vehicleSource"],
            Names(looked));
        foreach (var kept in (JsonElement[])[saved, looked])
        {
            Assert.Equal(Plate, kept.GetProperty("registrationNumber").GetString());
            Assert.Equal(sample.GetProperty("vehicle").GetProperty("make").GetString(), kept.GetProperty("make").GetString());
            Assert.Equal(sample.GetProperty("vehicle").GetProperty("model").GetString(), kept.GetProperty("model").GetString());
            Assert.Equal(sample.GetProperty("vehicle").GetProperty("motExpiryDate").GetString(), kept.GetProperty("motExpiryDate").GetString());
            var london = TimeZoneInfo.FindSystemTimeZoneById("Europe/London");
            Assert.Equal(
                DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, london).DateTime).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture),
                kept.GetProperty("checkedOn").GetString());
        }
    }

    /// <summary>The browser only names the car. Anything else that it sends is not kept.</summary>
    [Fact]
    public async Task TheResult_IsTheServersOwn_AndNotWhatTheBrowserSends()
    {
        await using var server = Server();
        using var client = SignedIn(server);

        var saved = await PostOkAsync(client, Save, new { registrationNumber = Plate, make = "ROCKET", motExpiryDate = "2099-01-01" });

        Assert.Equal("FORD", saved.GetProperty("make").GetString());
        Assert.NotEqual("2099-01-01", saved.GetProperty("motExpiryDate").GetString());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public async Task WithNoSignIn_SaveIsRefused_AndNoCarIsLookedUp(string? driver)
    {
        var records = new Records(new MockVehicleDataProvider());
        await using var server = Server(records);
        using var client = server.CreateClient();
        if (driver is not null)
        {
            client.DefaultRequestHeaders.Add("X-Dev-User", driver);
        }

        using var response = await client.PostAsJsonAsync(Save, new { registrationNumber = Plate });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(0, records.Lookups);
    }

    [Theory]
    [InlineData(" ", HttpStatusCode.BadRequest)]
    [InlineData("ZZ19ZZI", HttpStatusCode.NotFound)]
    public async Task ACarThatCannotBeFound_IsNotSaved(string plate, HttpStatusCode expected)
    {
        await using var server = Server();
        using var client = SignedIn(server);

        using var response = await client.PostAsJsonAsync(Save, new { registrationNumber = plate });

        Assert.Equal(expected, response.StatusCode);
        Assert.Empty(await server.Services.GetRequiredService<IVehicleCaseMemoryStore>().ListRecentCasesAsync(Driver));
    }

    [Fact]
    public async Task OnePersonsSavedCar_IsNotShownToAnother()
    {
        await using var server = Server();
        using var alice = SignedIn(server, "alice");
        using var bob = SignedIn(server, "bob");

        await PostOkAsync(alice, Save, new { registrationNumber = Plate });
        using var response = await bob.PostAsJsonAsync(Lookup, new { registrationNumber = Plate });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    /// <summary>A save while DVSA is out of order never replaces what was saved before, and says so.</summary>
    [Fact]
    public async Task ASaveWithoutDvsa_KeepsTheEarlierSave_AndSaysSo()
    {
        var records = new Records(new MockVehicleDataProvider());
        await using var server = Server(records);
        using var client = SignedIn(server);

        records.IsDvsaDown = true;
        var first = await PostOkAsync(client, Save, new { registrationNumber = "LD21VWI" });
        records.IsDvsaDown = false;
        var full = await PostOkAsync(client, Save, new { registrationNumber = Plate });
        records.IsDvsaDown = true;
        var again = await PostOkAsync(client, Save, new { registrationNumber = Plate });
        var looked = (await PostOkAsync(client, Lookup, new { registrationNumber = Plate })).GetProperty("caseFile");

        Assert.False(first.GetProperty("keptEarlier").GetBoolean());
        Assert.False(full.GetProperty("keptEarlier").GetBoolean());
        Assert.True(again.GetProperty("keptEarlier").GetBoolean());
        Assert.NotEqual("unavailable", looked.GetProperty("motSource").GetString());
        Assert.Equal(full.GetProperty("motExpiryDate").GetString(), again.GetProperty("motExpiryDate").GetString());
    }
}
