using Kerbscope.Core.Recalls;

namespace Kerbscope.Core.Rag;

/// <summary>
/// The text that a vector is made from. A change here makes every vector again, which costs money, and the scores of the trial
/// (docs/evals/2027-01-01-embedding-trial.md) then no longer count.
/// </summary>
public static class EmbeddingText
{
    public static string Of(RagDocumentChunk passage) => $"{passage.Title}\n{passage.SearchText}";

    public static string Of(RecallText recall) => $"{recall.Make} {string.Join(", ", recall.Models)}\n{recall.Words}";
}
