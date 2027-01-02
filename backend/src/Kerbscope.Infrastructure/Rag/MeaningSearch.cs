using Kerbscope.Core.Rag;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;

namespace Kerbscope.Infrastructure.Rag;

/// <summary>
/// Finds passages by meaning (decision 0013). When OpenAI or the database does not answer in time, or the database does not
/// hold the passages of this release, today's search answers from memory. A failure never looks like "nothing fits".
/// </summary>
public sealed class MeaningSearch(
    SeedCorpusKnowledgeStore today,
    IEmbeddingGenerator<string, Embedding<float>> embeddings,
    LivePassages live,
    TimeProvider clock,
    ILogger<MeaningSearch> logger) : IGuideSearch
{
    /// <summary>A passage that is less alike is not shown. Chosen in the trial of #668, for its model only.</summary>
    public const double CutOff = 0.32;

    /// <summary>For the vector and the query together, from the time budget of #667.</summary>
    public static readonly TimeSpan LongestTime = TimeSpan.FromMilliseconds(800);

    public async Task<IReadOnlyList<RagSearchHit>> SearchAsync(string question, string withoutPlate, int topK, CancellationToken ct) =>
        string.IsNullOrWhiteSpace(question) ? [] : (await SearchAllAsync([question], [withoutPlate], topK, ct))[0];

    /// <summary>One call to OpenAI and one command to the database for all of them, in the time of one search.</summary>
    public Task<IReadOnlyList<IReadOnlyList<RagSearchHit>>> SearchAllAsync(IReadOnlyList<string> withoutPlates, int topK, CancellationToken ct) =>
        SearchAllAsync(withoutPlates, withoutPlates, topK, ct);

    private async Task<IReadOnlyList<IReadOnlyList<RagSearchHit>>> SearchAllAsync(
        IReadOnlyList<string> questions, IReadOnlyList<string> withoutPlates, int topK, CancellationToken ct)
    {
        if (questions.Count == 0 || topK <= 0) return [.. questions.Select(_ => (IReadOnlyList<RagSearchHit>)[])];

        var step = "the vector";
        using var limit = new CancellationTokenSource(LongestTime, clock);
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(ct, limit.Token);
        try
        {
            // A frozen database can ignore the token for a while, so the wait ends by itself.
            var found = await FindAsync(stop.Token).WaitAsync(stop.Token);
            var likenesses = found.Select(Likenesses).OfType<Dictionary<string, double>>().ToList();
            if (likenesses.Count == questions.Count)
            {
                return [.. likenesses.Zip(questions, (likeness, question) => Best(question, today.Passages, passage => likeness[passage.SectionRef], topK))];
            }

            logger.LogWarning("The database does not hold the passages of this release, so today's search answered.");
        }
        catch (Exception error) when (!ct.IsCancellationRequested)
        {
            // Only the kind of an error: its words can hold a part of the key or of the question.
            logger.LogWarning("The search by meaning stopped at {Step} ({ExceptionType}), so today's search answered.", step, error.GetType().Name);
        }

        return await Task.WhenAll(questions.Select(question => today.SearchAsync(new RagSearchRequest(question, TopK: topK), ct)));

        async Task<IReadOnlyList<IReadOnlyList<LivePassage>>> FindAsync(CancellationToken token)
        {
            var vectors = (await embeddings.GenerateAsync(withoutPlates, cancellationToken: token)).Select(made => made.Vector).ToList();
            if (vectors.Count != withoutPlates.Count) throw new InvalidDataException("There is not one vector for each text.");
            // OpenAI's vectors have length 1. One of almost no length has no direction, and the database can then call every
            // passage a perfect match, or none.
            if (!vectors.TrueForAll(HasADirection)) throw new InvalidDataException("The vector has no direction.");
            step = "the database";
            return await live.ReadAsync(vectors, today.ChunkCount + 1, token);
        }

        static bool HasADirection(ReadOnlyMemory<float> vector)
        {
            var squares = 0d;
            foreach (var number in vector.Span) squares += (double)number * number;
            return squares > 0.01;
        }
    }

    /// <summary>Null when a passage of this release is missing, has other words or is one too many.</summary>
    private Dictionary<string, double>? Likenesses(IReadOnlyList<LivePassage> found)
    {
        if (found.Count != today.ChunkCount) return null;
        var hashes = found.ToLookup(row => row.SectionRef, StringComparer.Ordinal);
        return today.Passages.All(passage => hashes[passage.SectionRef].SingleOrDefault()?.ContentHash == RagIngestion.HashOf(passage))
            ? found.ToDictionary(row => row.SectionRef, row => row.Likeness, StringComparer.Ordinal)
            : null;
    }

    /// <summary>The ingestion job asks its fixed questions with this too, so that it tests what people get.</summary>
    internal static IReadOnlyList<RagSearchHit> Best(
        string question, IReadOnlyList<RagDocumentChunk> passages, Func<RagDocumentChunk, double> likeness, int topK)
    {
        var isNamed = HybridRrfRanker.SectionsNamedIn(question);
        var bestFirst = passages
            .Select(passage => (Passage: passage, IsNamed: isNamed(passage), Likeness: likeness(passage)))
            .Where(hit => hit.IsNamed || hit.Likeness >= CutOff)
            .OrderByDescending(hit => hit.IsNamed)
            .ThenByDescending(hit => hit.Likeness)
            .ThenBy(hit => hit.Passage.SectionRef, StringComparer.Ordinal)
            .Select((hit, place) => new RagSearchHit(
                hit.Passage, Math.Round(hit.Likeness, 6), LexicalRank: 0, SemanticRank: place + 1,
                new RagCitation(hit.Passage.SectionRef, hit.Passage.Title, hit.Passage.CanonicalUrl, hit.Passage.Licence)))
            .ToList();
        return [.. HybridRrfRanker.ForTheSituation(question, bestFirst).Take(topK)];
    }
}
