using System.ClientModel;
using System.ClientModel.Primitives;
using Microsoft.Extensions.AI;
using OpenAI;
using OpenAI.Embeddings;

namespace Kerbscope.Agents.Llm;

/// <summary>OpenAI's embeddings, for the search (decision 0011). Bound from the <c>Embeddings</c> config section.</summary>
public sealed class EmbeddingOptions
{
    public const string SectionName = "Embeddings";

    /// <summary>The model that won the trial of #668. Another one needs a trial first.</summary>
    public const string Model = "text-embedding-3-large";

    /// <summary>As many as the columns hold. The model gives 3,072 when nobody asks for fewer.</summary>
    public const int Numbers = 1536;

    // Trimmed, because a secret file with a Windows line ending keeps a "\r" (#273), and a header cannot hold one.
    public string ApiKey { get; set => field = value.Trim(); } = string.Empty;

    public Uri Address { get; set; } = new("https://api.openai.com/v1");

    /// <summary>The most that one run of the ingestion job may cost, before any VAT.</summary>
    public decimal RunLimitPounds { get; set; } = 0.20m;

    /// <summary>A failed call is not tried again here: a second try could cost money twice, and the next run carries on.</summary>
    public IEmbeddingGenerator<string, Embedding<float>> Connect(HttpClient? http = null)
    {
        var client = new OpenAIClientOptions
        {
            Endpoint = Address,
            NetworkTimeout = TimeSpan.FromMinutes(2),
            RetryPolicy = new ClientRetryPolicy(maxRetries: 0)
        };
        if (http is not null) client.Transport = new HttpClientPipelineTransport(http);
        return new EmbeddingClient(Model, new ApiKeyCredential(ApiKey), client).AsIEmbeddingGenerator(Numbers);
    }
}
