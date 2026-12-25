namespace Kerbscope.Core.Rag;

[System.Diagnostics.CodeAnalysis.SuppressMessage(
    "Naming",
    "CA1711:Identifiers should not have incorrect suffix",
    Justification = "A collection here is a named set of documents, not a .NET collection type.")]
public enum RagCollection
{
    Statutes,
    MotManual,
    Recalls,
    UkRules,
    Playbooks
}

public sealed record RagDocumentChunk(
    string SourceId,
    RagCollection Collection,
    string SectionRef,
    string Title,
    string Content,
    string CanonicalUrl,
    string Licence,
    DateOnly EffectiveDate,
    string ContentHash);

public sealed record RagCitation(
    string SectionRef,
    string Title,
    string CanonicalUrl,
    string Licence);

public sealed record RagSearchHit(
    RagDocumentChunk Chunk,
    double Score,
    int LexicalRank,
    int SemanticRank,
    RagCitation Citation);

public sealed record RagSearchRequest(
    string Query,
    RagCollection? Collection = null,
    int TopK = 5);

public interface IRagKnowledgeStore
{
    int ChunkCount { get; }

    Task<IReadOnlyList<RagSearchHit>> SearchAsync(
        RagSearchRequest request,
        CancellationToken ct = default);
}
