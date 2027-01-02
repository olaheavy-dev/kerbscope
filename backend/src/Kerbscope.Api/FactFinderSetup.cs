using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;

namespace Kerbscope.Api;

/// <summary>The AI that finds the facts of an answer (#674). Off unless AgentHarness__ChooseWith says FoundGuides, and then nothing of it is made.</summary>
internal static class FactFinderSetup
{
    /// <summary>The name of its connection, so that a test can put a stand-in for OpenAI behind it.</summary>
    public const string Connection = "openai-chat";

    /// <param name="metered">Puts the daily limit on money in front of a client.</param>
    public static void AddFactFinder(
        this WebApplicationBuilder builder, AgentHarnessOptions harness, bool searchesByMeaning, Func<IServiceProvider, IChatClient, IChatClient> metered)
    {
        if (harness.ChooseWith != ChooseFactsWith.FoundGuides) return;
        if (!searchesByMeaning)
        {
            // Measured only with the search by meaning. It also has the key of OpenAI.
            throw new InvalidOperationException("AgentHarness__ChooseWith is FoundGuides. Set GuideSearch__IsOn to true, or go back to Steps.");
        }

        var openAi = builder.Configuration.GetSection(EmbeddingOptions.SectionName).Get<EmbeddingOptions>()!;
#pragma warning disable EXTEXP0001 // For evaluation only. Without it, the shared retries send a call that the daily limit does not see (#709).
        builder.Services.AddHttpClient(Connection, client => client.Timeout = Timeout.InfiniteTimeSpan).RemoveAllResilienceHandlers().RemoveAllLoggers();
#pragma warning restore EXTEXP0001
        builder.Services.AddScoped(sp => new FactFinder(
            metered(sp, new OpenAiChatClient(openAi.ApiKey, FactFinder.Model, sp.GetRequiredService<IHttpClientFactory>().CreateClient(Connection), address: openAi.Address)),
            sp.GetRequiredService<UkVehicleDataMcpTools>(),
            logger: sp.GetRequiredService<ILogger<FactFinder>>()));
    }
}
