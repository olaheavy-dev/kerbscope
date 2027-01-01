using System.ClientModel;
using System.Text;
using Kerbscope.Core.Rag;
using Microsoft.Extensions.AI;

namespace Kerbscope.Agents.Llm;

/// <summary>The next call could cost more than is left, so it was not made.</summary>
public sealed class SpendingCapException(decimal limitPounds)
    : IngestionException($"The next call could pass the limit of £{limitPounds} for one run, so it was not made.");

/// <summary>Makes no call that could pass the limit. It counts for as long as it lives, so one run needs one of its own.</summary>
public sealed class CappedEmbeddingGenerator(
    IEmbeddingGenerator<string, Embedding<float>> inner, AiPrice price, decimal limitPounds, decimal dollarsPerPound)
    : DelegatingEmbeddingGenerator<string, Embedding<float>>(inner)
{
    // With a rate below 0 every call would seem to earn money, and the limit would stop nothing.
    private readonly decimal _dollarsPerPound = dollarsPerPound > 0
        ? dollarsPerPound
        : throw new IngestionException("Llm:DollarsPerPound must be more than 0.");

    /// <summary>What the calls cost so far. A call that failed counts at the most that it could cost.</summary>
    public decimal SpentPounds { get; private set; }

    public override async Task<GeneratedEmbeddings<Embedding<float>>> GenerateAsync(
        IEnumerable<string> values, EmbeddingGenerationOptions? options = null, CancellationToken cancellationToken = default)
    {
        var texts = values.ToList();
        // A token is at least one byte, so this is more than the call can cost.
        var most = price.Pounds(texts.Sum(text => (long)Encoding.UTF8.GetByteCount(text)), 0, _dollarsPerPound);
        if (SpentPounds + most > limitPounds) throw new SpendingCapException(limitPounds);

        SpentPounds += most;
        try
        {
            var made = await base.GenerateAsync(texts, options, cancellationToken);
            if (made.Usage?.InputTokenCount is { } tokens) SpentPounds += price.Pounds(tokens, 0, _dollarsPerPound) - most;
            return made;
        }
        catch (OperationCanceledException error) when (!cancellationToken.IsCancellationRequested)
        {
            throw new IngestionException("OpenAI gave no answer in time.", error);
        }
        // OpenAI's own words can hold a part of the key, so only the number is kept.
        catch (ClientResultException error)
        {
            throw new IngestionException(error.Status == 0 ? "OpenAI gave no answer." : $"OpenAI refused the call ({error.Status}).", error);
        }
    }
}
