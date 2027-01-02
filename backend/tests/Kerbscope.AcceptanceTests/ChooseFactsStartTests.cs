using System.Net;
using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Interfaces;
using Kerbscope.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>The switch between today's path and the AI that finds the facts (#674), on the real server. No call leaves it.</summary>
public sealed class ChooseFactsStartTests
{
    private static WebApplicationFactory<Program> With(string? way, HttpMessageHandler? service = null, bool searches = true) => new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
    {
        builder.UseSetting("Llm:Provider", "Anthropic");
        builder.UseSetting("Llm:ApiKey", "test-only-not-a-key");
        if (way is not null)
        {
            builder.UseSetting("AgentHarness:ChooseWith", way);
            builder.UseSetting("GuideSearch:IsOn", searches ? "true" : "false");
            builder.UseSetting("Embeddings:ApiKey", "test-only-not-a-key");
            // Nobody answers there, so the search by meaning fails and today's search finds the guides.
            builder.UseSetting("Embeddings:Address", "http://127.0.0.1:9/v1");
            builder.UseSetting("ConnectionStrings:kerbscope", "Host=127.0.0.1;Port=9;Database=none;Username=none;Timeout=1");
        }

        if (service is not null)
        {
            builder.ConfigureServices(services =>
            {
                // There is no database here, and without a count of the money no call is made.
                services.AddSingleton<IAiSpendStore, InMemoryAiSpendStore>();
                services.AddHttpClient<AnthropicChatClient>().ConfigurePrimaryHttpMessageHandler(() => service);
                services.AddHttpClient("openai-chat").ConfigurePrimaryHttpMessageHandler(() => service);
            });
        }
    });

    [Theory]
    [InlineData(null, null)]
    [InlineData("Steps", null)]
    [InlineData("FoundGuides", "FactFinder")]
    public async Task TheServer_StartsWithEachWay(string? way, string? finder)
    {
        await using var factory = With(way);
        await using var scope = factory.Services.CreateAsyncScope();

        Assert.NotNull(scope.ServiceProvider.GetRequiredService<IKerbscopeAgentHarness>());
        Assert.Equal(finder, scope.ServiceProvider.GetService<FactFinder>()?.GetType().Name);
    }

    /// <summary>A hidden retry is a request that the daily limit does not see (#709).</summary>
    [Fact]
    public async Task ABusyService_GetsOneRequestForEachCountedCall()
    {
        using var busy = new BusyService();
        await using var factory = With("FoundGuides", busy);
        await using var scope = factory.Services.CreateAsyncScope();

        var found = await scope.ServiceProvider.GetRequiredService<FactFinder>().FindAsync(
            new(new AgentRunRequest("Does a tyre with a lump fail the MOT?"), [], MayShowRights: false, MayLookUpCodes: true), CancellationToken.None, CancellationToken.None);

        Assert.Null(found);
        // One call writes the searches, and one chooses.
        Assert.Equal(2, busy.Requests);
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
    public void WithoutTheSearchByMeaning_TheStartStops_AndSaysWhatToDo()
    {
        using var factory = With("FoundGuides", searches: false);

        var error = Assert.Throws<InvalidOperationException>(() => factory.Services);
        Assert.Contains("GuideSearch__IsOn", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void WithoutAKeyForTheFirstStep_TheStartStops_AndSaysWhatToDo()
    {
        using var factory = With("FoundGuides").WithWebHostBuilder(builder => builder.UseSetting("Llm:ApiKey", ""));

        var error = Assert.Throws<InvalidOperationException>(() => factory.Services);
        Assert.Contains("Llm__ApiKey", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void AMisspeltWay_StopsTheStart()
    {
        using var factory = With("Agents");

        Assert.ThrowsAny<Exception>(() => factory.Services);
    }
}
