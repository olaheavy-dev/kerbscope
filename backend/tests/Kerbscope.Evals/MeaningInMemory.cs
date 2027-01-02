using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.Rag;
using Microsoft.Extensions.AI;

namespace Kerbscope.Evals;

/// <summary>
/// The search by meaning (#671) for a run with no database: the real rules and cut-off, the saved vectors of our passages, and
/// a vector of each question from <paramref name="embeddings"/>. <see cref="MeaningSearchScoreTests"/> holds that the real one
/// with a database finds the same. It has no fallback: an error makes the whole way fall back, and the report says so.
/// </summary>
public sealed class MeaningInMemory(IEmbeddingGenerator<string, Embedding<float>> embeddings) : IGuideSearch
{
    private static readonly IReadOnlyList<RagDocumentChunk> Passages = RagQuestions.Passages();

    private static readonly Dictionary<string, float[]> Saved = SavedVectors();

    public async Task<IReadOnlyList<RagSearchHit>> SearchAsync(string question, string withoutPlate, int topK, CancellationToken ct)
    {
        var asked = (await embeddings.GenerateAsync([withoutPlate], cancellationToken: ct)).Single().Vector.ToArray();
        return MeaningSearch.Best(question, Passages, passage => Likeness(asked, Saved[passage.SectionRef]), topK);
    }

    private static Dictionary<string, float[]> SavedVectors()
    {
        var vectors = EmbeddingVectors.Load(Path.Combine(AppContext.BaseDirectory, "Data", EmbeddingTrialData.FileOf(EmbeddingClient.Large)));
        return Passages.ToDictionary(passage => passage.SectionRef, passage => vectors.Of(EmbeddingText.Of(passage)), StringComparer.Ordinal);
    }

    private static double Likeness(float[] one, float[] other) =>
        one.Zip(other, (a, b) => (double)a * b).Sum() / Math.Sqrt(one.Sum(a => (double)a * a) * other.Sum(b => (double)b * b));
}
