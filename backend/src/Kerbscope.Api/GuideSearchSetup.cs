using Kerbscope.Agents.Llm;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.Rag;

namespace Kerbscope.Api;

/// <summary>The search by meaning (#671). Off unless GuideSearch__IsOn says true, and then nothing of it is made.</summary>
internal static class GuideSearchSetup
{
    public const string Switch = "GuideSearch:IsOn";

    /// <returns>True when it is on, so that the daily limit on money is needed.</returns>
    public static bool AddGuideSearch(this WebApplicationBuilder builder, string? connectionString)
    {
        if (!builder.Configuration.GetValue<bool>(Switch)) return false;

        var options = builder.Configuration.GetSection(EmbeddingOptions.SectionName).Get<EmbeddingOptions>() ?? new EmbeddingOptions();
        if (options.ApiKey.Length == 0)
        {
            throw new InvalidOperationException("GuideSearch__IsOn is true. Set Embeddings__ApiKey to the key of OpenAI, or switch it off.");
        }

        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException("GuideSearch__IsOn is true. Set ConnectionStrings__kerbscope to the database, or switch it off.");
        }

        builder.Services.AddSingleton(_ => new LivePassages(connectionString, EmbeddingOptions.Model));
        // One client for all questions, so that its connection stays open.
        builder.Services.AddKeyedSingleton(Switch, (_, _) => options.Connect());
        builder.Services.AddScoped<IGuideSearch>(sp => new MeaningSearch(
            sp.GetRequiredService<SeedCorpusKnowledgeStore>(),
            new MeteredEmbeddingGenerator(
                sp.GetRequiredKeyedService<Microsoft.Extensions.AI.IEmbeddingGenerator<string, Microsoft.Extensions.AI.Embedding<float>>>(Switch),
                sp.GetRequiredService<AiDailyLimit>(),
                sp.GetRequiredService<LlmOptions>(),
                sp.GetRequiredService<ILogger<MeteredEmbeddingGenerator>>(),
                sp.GetRequiredService<IPaidQuestionCount>()),
            sp.GetRequiredService<LivePassages>(),
            sp.GetRequiredService<TimeProvider>(),
            sp.GetRequiredService<ILogger<MeaningSearch>>()));
        return true;
    }
}
