using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>The running API gives the harness the registered clock (#493).</summary>
public sealed class HarnessClockApiTests
{
    private static readonly DateTimeOffset Now = new(2031, 2, 3, 4, 5, 6, TimeSpan.Zero);

    private sealed class FixedClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Now;
    }

    [Fact]
    public async Task EventsAndToolReceipts_CarryTheTimeOfTheRegisteredClock()
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services => services.AddSingleton<TimeProvider>(new FixedClock())));
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            "/v1/assistant/run",
            new { message = "What is its MOT history?", registrationNumber = "YP17 KRI", topic = "History" });

        response.EnsureSuccessStatusCode();
        var answer = await response.Content.ReadFromJsonAsync<JsonElement>();
        var events = answer.GetProperty("events").EnumerateArray().ToList();
        var receipts = answer.GetProperty("toolReceipts").EnumerateArray().ToList();
        Assert.NotEmpty(events);
        Assert.All(events, evt => Assert.Equal(Now, evt.GetProperty("occurredAt").GetDateTimeOffset()));
        Assert.NotEmpty(receipts);
        Assert.All(receipts, receipt => Assert.Equal(Now, receipt.GetProperty("executedAt").GetDateTimeOffset()));
    }
}
