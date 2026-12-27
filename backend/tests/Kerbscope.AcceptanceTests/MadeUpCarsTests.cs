using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Kerbscope.Infrastructure.Providers;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using ModelContextProtocol.Client;

namespace Kerbscope.AcceptanceTests;

/// <summary>Made-up cars are for our own testing, and never for a person who uses the website (#314).</summary>
public sealed class MadeUpCarsTests
{
    private const string Key = "test-value";

    /// <summary>A server with one key, as the live website has. It never calls DVLA or DVSA.</summary>
    internal static IWebHostBuilder AsLive(IWebHostBuilder builder, string environment = "Production") => builder
        .UseEnvironment(environment)
        .UseSetting("DvlaVes:ApiKey", Key)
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

    private static async Task<string> WhyItStopsAsync(Action<IWebHostBuilder> configure)
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            // The keys of this computer must not change the answer.
            foreach (var setting in (string[])["DvlaVes:ApiKey", "DvlaVes:ProductionApiKey", "DvlaVes:UatApiKey", "DvsaMot:ApiKey"])
            {
                builder.UseSetting(setting, "");
            }
            configure(builder);
        });
        return Assert.Throws<InvalidOperationException>(() => factory.CreateClient()).Message;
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
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => AsLive(builder));
        using var http = factory.CreateClient();
        await using var mcp = await McpClient.CreateAsync(new HttpClientTransport(
            new HttpClientTransportOptions { Endpoint = new Uri(http.BaseAddress!, "/mcp") }, http));

        var tools = await mcp.ListToolsAsync();

        Assert.NotEmpty(tools);
        var words = string.Concat(tools.Select(tool => $"{tool.Description} {tool.JsonSchema}")).Replace(" ", "", StringComparison.Ordinal);
        Assert.DoesNotContain(MockVehicleDataProvider.SamplePlates, plate =>
            words.Contains(plate.Replace(" ", "", StringComparison.Ordinal), StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task WithAKey_TheLiveServerStarts_AndOffersNoMadeUpCar() =>
        Assert.Equal(0, await CountSampleCarsAsync(builder => AsLive(builder)));

    [Theory]
    [InlineData("Development")]
    [InlineData("Testing")]
    public async Task OurOwnTesting_HasTheMadeUpCars(string environment) =>
        Assert.Equal(8, await CountSampleCarsAsync(builder => builder.UseEnvironment(environment)));
}
