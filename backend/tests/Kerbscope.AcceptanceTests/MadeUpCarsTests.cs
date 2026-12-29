using System.Net;
using System.Text.Json;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;
using Kerbscope.Infrastructure.Providers;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using ModelContextProtocol.Server;

namespace Kerbscope.AcceptanceTests;

/// <summary>Made-up cars are for our own testing, and never for a person who uses the website (#314).</summary>
public sealed class MadeUpCarsTests
{
    private const string Key = "test-value";

    /// <summary>A server with both providers configured. It never calls DVLA or DVSA.</summary>
    internal static IWebHostBuilder AsLive(IWebHostBuilder builder, string environment = "Production") => builder
        .UseEnvironment(environment)
        .UseSetting("DvlaVes:ApiKey", "")
        .UseSetting("DvlaVes:Environment", "production")
        .UseSetting("DvlaVes:ProductionApiKey", Key)
        .UseSetting("DvsaMot:ApiKey", Key)
        .UseSetting("DvsaMot:ClientId", Key)
        .UseSetting("DvsaMot:ClientSecret", Key)
        .UseSetting("DvsaMot:TokenUrl", "http://localhost:1/token")
        .UseSetting("DvsaMot:BaseUrl", "http://localhost:1")
        .UseSetting("DvlaVes:BaseUrl", "http://localhost:1")
        .ConfigureServices(services =>
        {
            // This one fetches DVSA's recall file.
            services.Remove(Assert.Single(services, service =>
                service.ServiceType == typeof(IHostedService) && service.ImplementationType?.Name == "RecallFileUpdates"));
        });

    private static async Task<int> CountSampleCarsAsync(Action<IWebHostBuilder> configure)
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(configure);
        using var client = factory.CreateClient();
        var body = await client.GetFromJsonAsync<JsonElement>("/v1/vehicles/sample-cars");
        return body.GetProperty("plates").GetArrayLength();
    }

    private static void WithoutKeys(IWebHostBuilder builder)
    {
        // The keys of this computer must not change the answer.
        foreach (var setting in (string[])["DvlaVes:ApiKey", "DvlaVes:ProductionApiKey", "DvlaVes:UatApiKey", "DvsaMot:ApiKey"])
        {
            builder.UseSetting(setting, "");
        }
    }

    private static async Task<string> WhyItStopsAsync(Action<IWebHostBuilder> configure)
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            WithoutKeys(builder);
            configure(builder);
        });
        return Assert.Throws<InvalidOperationException>(() => factory.CreateClient()).Message;
    }

    public static TheoryData<string, string?> MissingSettings()
    {
        var cases = new TheoryData<string, string?>();
        foreach (var name in (string[])["DvlaVes:ProductionApiKey", "DvsaMot:ApiKey", "DvsaMot:ClientId", "DvsaMot:ClientSecret", "DvsaMot:TokenUrl"])
        {
            foreach (var value in (string?[])[null, "", "   "])
            {
                cases.Add(name, value);
            }
        }

        return cases;
    }

    [Theory]
    [MemberData(nameof(MissingSettings))]
    public async Task WithOneSettingMissing_TheLiveServerNamesItWithoutShowingValues(string name, string? value)
    {
        var reason = await WhyItStopsAsync(builder => AsLive(builder).UseSetting(name, value));
        Assert.Contains(name.Replace(":", "__", StringComparison.Ordinal), reason, StringComparison.Ordinal);
        Assert.DoesNotContain(Key, reason, StringComparison.Ordinal);
        Assert.DoesNotContain("localhost", reason, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("Production")]
    [InlineData("Staging")]
    [InlineData("Demo")]
    public async Task WithNoKeys_TheServerDoesNotStart_AndNamesTheSettings(string environment)
    {
        var reason = await WhyItStopsAsync(builder => builder.UseEnvironment(environment));

        Assert.Contains("DvlaVes__ProductionApiKey", reason, StringComparison.Ordinal);
        Assert.Contains("DvsaMot__ApiKey", reason, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("DvlaVes:Environment", "uat", "DvlaVes:UatApiKey")]
    [InlineData("DvlaVes:BaseUrl", "https://uat.driver-vehicle-licensing.api.gov.uk", "DvlaVes:ApiKey")]
    [InlineData("DvlaVes:ProductionBaseUrl", "https://uat.driver-vehicle-licensing.api.gov.uk", "DvlaVes:ProductionApiKey")]
    public async Task WithDvlasTestService_TheLiveServerDoesNotStart_AndKeepsTheKeyOutOfTheReason(
        string setting, string value, string keyName)
    {
        var reason = await WhyItStopsAsync(builder => builder
            .UseEnvironment("Production")
            .UseSetting(setting, value)
            .UseSetting(keyName, Key));

        Assert.Contains("test cars", reason, StringComparison.Ordinal);
        Assert.DoesNotContain(Key, reason, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("DvlaVes:ProductionApiKey", "replace-with-your-dvla-production-api-key")]
    [InlineData("DvsaMot:ApiKey", Key)]
    public async Task WithWordsInPlaceOfAKey_OrHalfOfTheDvsaSettings_TheLiveServerDoesNotStart(string setting, string value) =>
        Assert.Contains("no key", await WhyItStopsAsync(builder => builder
            .UseEnvironment("Production")
            .UseSetting(setting, value)), StringComparison.Ordinal);

    [Theory]
    [InlineData("Production", HttpStatusCode.Unauthorized)]
    [InlineData("Staging", HttpStatusCode.Unauthorized)]
    [InlineData("Testing", HttpStatusCode.OK)]
    public async Task OnlyOurOwnTesting_TrustsTheTestUserHeader(string environment, HttpStatusCode expected)
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => AsLive(builder, environment));
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", "anyone");

        Assert.Equal(expected, (await client.GetAsync("/v1/cases/status")).StatusCode);
    }

    [Fact]
    public async Task TheToolsForOtherAssistants_NameNoMadeUpCar()
    {
        // A live server has /mcp off (#272), so the tools are read where the server keeps them.
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => AsLive(builder));

        var tools = factory.Services.GetServices<McpServerTool>().Select(tool => tool.ProtocolTool).ToList();

        Assert.NotEmpty(tools);
        var words = string.Concat(tools.Select(tool => $"{tool.Description} {tool.InputSchema}")).Replace(" ", "", StringComparison.Ordinal);
        Assert.DoesNotContain(MockVehicleDataProvider.SamplePlates, plate =>
            words.Contains(plate.Replace(" ", "", StringComparison.Ordinal), StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task WithBothKeys_TheLiveServerStarts_AndOffersNoMadeUpCar() =>
        Assert.Equal(0, await CountSampleCarsAsync(builder => AsLive(builder)));

    [Theory]
    [InlineData("KT26ZZI", true)]
    [InlineData("NK25ZTI", false)]
    [InlineData("YP17KRI", false)]
    public async Task Audit_HasAFirstMotDateOnlyWhenSupplied(string registrationNumber, bool supplied)
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            WithoutKeys(builder);
        });
        using var client = factory.CreateClient();
        // The API lists samples only when both providers use made-up records.
        var samples = await client.GetFromJsonAsync<JsonElement>("/v1/vehicles/sample-cars");
        Assert.NotEqual(0, samples.GetProperty("plates").GetArrayLength());
        using var response = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber });
        response.EnsureSuccessStatusCode();
        var audit = await response.Content.ReadFromJsonAsync<JsonElement>();

        Assert.True(audit.GetProperty("motHistoryRead").GetBoolean());
        var date = audit.GetProperty("motTestDueDate");
        if (supplied)
        {
            var year = audit.GetProperty("vehicle").GetProperty("yearOfManufacture").GetInt32();
            Assert.Equal(FormattableString.Invariant($"{year + 1}-06-15"), date.GetString());
        }
        else
        {
            Assert.Equal(JsonValueKind.Null, date.ValueKind);
        }
    }

    /// <summary>A sample car, with a first MOT date that DVSA has never been seen to send.</summary>
    private sealed class DatedDvsa(DateOnly date) : IDvsaMotClient
    {
        public Task<IReadOnlyList<MotTestRecord>> GetMotHistoryAsync(string registrationNumber, CancellationToken ct = default) =>
            Task.FromResult<IReadOnlyList<MotTestRecord>>([]);

        public Task<DvsaMotProfile?> GetVehicleMotProfileAsync(string registrationNumber, CancellationToken ct = default) =>
            Task.FromResult<DvsaMotProfile?>(new DvsaMotProfile(registrationNumber, "TOYOTA", "YARIS", [], MotTestDueDate: date));
    }

    [Theory]
    [InlineData(-1, false)]
    [InlineData(0, true)]
    [InlineData(4, true)]
    [InlineData(6, false)]
    public async Task Audit_LeavesOutAFirstMotDateThatCannotBeTrue(int yearsAfterRegistration, bool isKept)
    {
        var today = JevVerifiers.GetUkToday();
        // The made-up car KT26ZZI was first registered in the last June.
        var date = new DateOnly((today.Month > 6 ? today.Year : today.Year - 1) + yearsAfterRegistration, 6, 15);
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            WithoutKeys(builder);
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<IDvsaMotClient>();
                services.AddSingleton<IDvsaMotClient>(new DatedDvsa(date));
            });
        });
        using var client = factory.CreateClient();
        using var response = await client.PostAsJsonAsync("/v1/vehicles/audit", new { registrationNumber = "KT26ZZI" });
        response.EnsureSuccessStatusCode();
        var audit = await response.Content.ReadFromJsonAsync<JsonElement>();

        Assert.Equal(
            FormattableString.Invariant($"{(isKept ? date : null):yyyy-MM-dd}"),
            audit.GetProperty("motTestDueDate").GetString() ?? "");
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Testing")]
    public async Task OurOwnTesting_HasTheMadeUpCars(string environment) =>
        Assert.Equal(9, await CountSampleCarsAsync(builder => builder.UseEnvironment(environment)));
}
