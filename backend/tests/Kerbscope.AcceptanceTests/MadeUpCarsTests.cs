using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;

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
            foreach (var fetch in services
                .Where(service => service.ServiceType == typeof(IHostedService) && service.ImplementationType?.Name == "RecallFileUpdates")
                .ToList())
            {
                services.Remove(fetch);
            }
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
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(configure);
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

    [Fact]
    public async Task WithAKey_TheLiveServerStarts_AndOffersNoMadeUpCar() =>
        Assert.Equal(0, await CountSampleCarsAsync(builder => AsLive(builder)));

    [Theory]
    [InlineData("Development")]
    [InlineData("Testing")]
    public async Task OurOwnTesting_HasTheMadeUpCars(string environment) =>
        Assert.Equal(8, await CountSampleCarsAsync(builder => builder.UseEnvironment(environment)));
}
