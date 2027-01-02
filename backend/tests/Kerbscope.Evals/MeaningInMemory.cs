using System.Diagnostics;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.Rag;
using Microsoft.Extensions.AI;

namespace Kerbscope.Evals;

/// <summary>
/// The search by meaning (#671) for a run with no database: the real rules and cut-off, the saved vectors of our passages, and
/// a vector of each question from <paramref name="embeddings"/>. As the real one, it searches for words when the vector does
/// not come. It tries twice more first, so that a short fault of the service is not counted against the AI that chooses.
/// </summary>
public sealed class MeaningInMemory(IEmbeddingGenerator<string, Embedding<float>> embeddings) : IGuideSearch
{
    private static readonly IReadOnlyList<RagDocumentChunk> Passages = RagQuestions.Passages();

    private static readonly Dictionary<string, float[]> Saved = SavedVectors();

    private static readonly SeedCorpusKnowledgeStore Words = new(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));

    private int _searches, _forWords, _slow;

    public string Report =>
        $"{_searches} searches. {_forWords} got no vector and searched for words. {_slow} took longer than the {MeaningSearch.LongestTime.TotalMilliseconds:0} ms that the live search waits.";

    public async Task<IReadOnlyList<RagSearchHit>> SearchAsync(string question, string withoutPlate, int topK, CancellationToken ct)
    {
        Interlocked.Increment(ref _searches);
        var time = Stopwatch.StartNew();
        var vector = await VectorAsync(withoutPlate, ct);
        if (time.Elapsed > MeaningSearch.LongestTime)
        {
            Interlocked.Increment(ref _slow);
        }

        if (vector is null)
        {
            Interlocked.Increment(ref _forWords);
            return await Words.SearchAsync(new RagSearchRequest(question, TopK: topK), ct);
        }

        return MeaningSearch.Best(question, Passages, passage => Likeness(vector, Saved[passage.SectionRef]), topK);
    }

    private async Task<float[]?> VectorAsync(string text, CancellationToken ct)
    {
        for (var wait = 250; wait <= 1_000; wait *= 2)
        {
            try
            {
                return (await embeddings.GenerateAsync([text], cancellationToken: ct)).Single().Vector.ToArray();
            }
            catch (Exception) when (!ct.IsCancellationRequested)
            {
                await Task.Delay(wait, ct);
            }
        }

        return null;
    }

    private static Dictionary<string, float[]> SavedVectors()
    {
        var vectors = EmbeddingVectors.Load(Path.Combine(AppContext.BaseDirectory, "Data", EmbeddingTrialData.FileOf(EmbeddingClient.Large)));
        return Passages.ToDictionary(passage => passage.SectionRef, passage => vectors.Of(EmbeddingText.Of(passage)), StringComparer.Ordinal);
    }

    private static double Likeness(float[] one, float[] other) =>
        one.Zip(other, (a, b) => (double)a * b).Sum() / Math.Sqrt(one.Sum(a => (double)a * a) * other.Sum(b => (double)b * b));
}
