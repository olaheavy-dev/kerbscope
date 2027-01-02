using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>The switch between today's path and the two ways on trial (#674), on the real server. No call leaves it.</summary>
public sealed class ChooseFactsStartTests
{
    private static WebApplicationFactory<Program> With(string? way) => new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
    {
        builder.UseSetting("Llm:Provider", "Anthropic");
        builder.UseSetting("Llm:ApiKey", "test-only-not-a-key");
        if (way is not null)
        {
            builder.UseSetting("AgentHarness:ChooseWith", way);
        }
    });

    [Theory]
    [InlineData(null, null)]
    [InlineData("Steps", null)]
    [InlineData("Agent", "LookupAgent")]
    [InlineData("AllGuides", "GuideReader")]
    public async Task TheServer_StartsWithEachWay(string? way, string? finder)
    {
        await using var factory = With(way);
        await using var scope = factory.Services.CreateAsyncScope();

        Assert.NotNull(scope.ServiceProvider.GetRequiredService<IKerbscopeAgentHarness>());
        Assert.Equal(finder, scope.ServiceProvider.GetService<FactFinder>()?.GetType().Name);
    }

    [Fact]
    public void AMisspeltWay_StopsTheStart()
    {
        using var factory = With("Agents");

        Assert.ThrowsAny<Exception>(() => factory.Services);
    }
}
