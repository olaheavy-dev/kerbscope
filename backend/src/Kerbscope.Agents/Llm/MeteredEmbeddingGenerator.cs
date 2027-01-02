using System.ClientModel;
using System.Text;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;

namespace Kerbscope.Agents.Llm;

/// <summary>Counts a person's question against the same £1 a day as every other AI call, and against the visitor's questions (#671).</summary>
public sealed class MeteredEmbeddingGenerator(
    IEmbeddingGenerator<string, Embedding<float>> inner,
    AiDailyLimit dailyLimit,
    LlmOptions llmOptions,
    ILogger<MeteredEmbeddingGenerator> logger,
    IPaidQuestionCount? visitorCount = null) : DelegatingEmbeddingGenerator<string, Embedding<float>>(inner)
{
    private static readonly AiPrice Price = AiPrice.For(EmbeddingOptions.Model);

    /// <exception cref="AiLimitReachedException">There is no room for this call, so it was not made.</exception>
    public override async Task<GeneratedEmbeddings<Embedding<float>>> GenerateAsync(
        IEnumerable<string> values, EmbeddingGenerationOptions? options = null, CancellationToken cancellationToken = default)
    {
        var texts = values.ToList();
        // A token is at least one byte, so this is more than the call can cost.
        var most = Price.Pounds(texts.Sum(text => (long)Encoding.UTF8.GetByteCount(text)), 0, llmOptions.DollarsPerPound);
        var hold = await dailyLimit.HoldAsync(most, visitorCount, cancellationToken);
        // A call that ends with no count may have cost the most that it can.
        var pounds = hold.Pounds;
        long? tokens = null;
        try
        {
            var made = await base.GenerateAsync(texts, options, cancellationToken);
            tokens = made.Usage?.InputTokenCount;
            if (tokens is { } counted) pounds = Price.Pounds(counted, 0, llmOptions.DollarsPerPound);
            return made;
        }
        // OpenAI answered with an error in place of numbers, so there is nothing to pay.
        catch (ClientResultException error) when (error.Status != 0)
        {
            pounds = 0m;
            throw;
        }
        finally
        {
            // Not awaited: the answer does not wait for the count. It never throws, and when it fails the most stays.
            _ = dailyLimit.SettleAsync(hold, pounds);
            if (logger.IsEnabled(LogLevel.Information))
            {
                logger.LogInformation("AI call: {Model}, {TokensIn} tokens in, £{Pounds:0.00000000}.", EmbeddingOptions.Model, tokens, pounds);
            }
        }
    }
}
