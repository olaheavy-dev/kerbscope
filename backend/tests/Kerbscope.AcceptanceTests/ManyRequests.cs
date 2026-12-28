using Microsoft.AspNetCore.Hosting;

namespace Kerbscope.AcceptanceTests;

internal static class ManyRequests
{
    /// <summary>
    /// For a test that sends more than one visitor may, to prove something else. Every request in a test comes
    /// with no visitor's code, so they all share one limit (#62). VisitorLimitTests proves the limits.
    /// </summary>
    public static IWebHostBuilder WithRoomForManyRequests(this IWebHostBuilder builder) => builder
        .UseSetting("VisitorLimits:Burst", "10000")
        .UseSetting("VisitorLimits:AtOnce", "10000")
        .UseSetting("VisitorLimits:CarChecksPerDay", "10000")
        .UseSetting("VisitorLimits:RatingsPerDay", "10000");
}
