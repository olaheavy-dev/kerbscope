using System.Net;
using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>The switch between today's path and the two ways on trial (#674), on the real server. No call leaves it.</summary>
public sealed class ChooseFactsStartTests
{
    private static WebApplicationFactory<Program> With(string? way, HttpMessageHandler? service = null) => new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
    {
        builder.UseSetting("Llm:Provider", "Anthropic");
        builder.UseSetting("Llm:ApiKey", "test-only-not-a-key");
        if (way is not null)
        {
            builder.UseSetting("AgentHarness:ChooseWith", way);
        }

        if (service is not null)
        {
            builder.ConfigureServices(services =>
            {
                services.AddHttpClient<AnthropicChatClient>().ConfigurePrimaryHttpMessageHandler(() => service);
                services.AddHttpClient<AnthropicToolClient>().ConfigurePrimaryHttpMessageHandler(() => service);
            });
        }
    });

    [Theory]
    [InlineData(null, null)]
    [InlineData("Steps", null)]
    [InlineData("Agent", "LookupAgent")]
    [InlineData("AllGuides", "GuideReader")]
    [InlineData("FoundGuides", "FoundGuideReader")]
    public async Task TheServer_StartsWithEachWay(string? way, string? finder)
    {
        await using var factory = With(way);
        await using var scope = factory.Services.CreateAsyncScope();

        Assert.NotNull(scope.ServiceProvider.GetRequiredService<IKerbscopeAgentHarness>());
        Assert.Equal(finder, scope.ServiceProvider.GetService<FactFinder>()?.GetType().Name);
    }

    /// <summary>A hidden retry is a request that the daily limit does not see (#709).</summary>
    [Theory]
    [InlineData("Agent", 1)]
    [InlineData("AllGuides", 1)]
    // One call writes the searches, and one chooses.
    [InlineData("FoundGuides", 2)]
    public async Task ABusyService_GetsOneRequestForEachCountedCall(string way, int calls)
    {
        using var busy = new BusyService();
        await using var factory = With(way, busy);
        await using var scope = factory.Services.CreateAsyncScope();

        var found = await scope.ServiceProvider.GetRequiredService<FactFinder>().FindAsync(
            new(new AgentRunRequest("Does a tyre with a lump fail the MOT?"), [], MayShowRights: false, MayLookUpCodes: true), CancellationToken.None, CancellationToken.None);

        Assert.Null(found);
        Assert.Equal(calls, busy.Requests);
    }

    private sealed class BusyService : HttpMessageHandler
    {
        private int _requests;

        public int Requests => _requests;

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref _requests);
            return Task.FromResult(new HttpResponseMessage((HttpStatusCode)529) { Content = new StringContent("{}") });
        }
    }

    [Fact]
    public void AMisspeltWay_StopsTheStart()
    {
        using var factory = With("Agents");

        Assert.ThrowsAny<Exception>(() => factory.Services);
    }
}
