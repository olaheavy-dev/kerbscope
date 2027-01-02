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
    string ContentHash)
{
    /// <summary>
    /// What search reads: <see cref="Content"/> without its end under "### More of the rule". A long passage with many
    /// everyday words would match questions about something else.
    /// </summary>
    public string SearchText { get => field ?? Content; init; }

    /// <summary>
    /// Search leaves the passage out unless the question has one of these words, or names its section. Empty for a passage
    /// that any question can find.
    /// </summary>
    public IReadOnlyList<string> OnlyFor { get; init; } = [];

    /// <summary>
    /// With one of these words and none of <see cref="OnlyFor"/>, the passage can come second, after another rule of law.
    /// </summary>
    public IReadOnlyList<string> SecondFor { get; init; } = [];

    /// <summary>Where in the UK the passage applies, from "where:" at the top of its file. It can hold a Markdown link.</summary>
    public string? Where { get; init; }

    /// <summary>The same in short words, one part or more. Empty when nobody has approved any yet. Search does not read them.</summary>
    public IReadOnlyList<ShortPart> ShortParts { get; init; } = [];
}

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

/// <summary>
/// The search for a person's own question in our chat (#671). It can pay for each question, so nothing else may call it: not a
/// letter, a lookup by section, an endpoint or another program.
/// </summary>
public interface IGuideSearch
{
    /// <param name="question">For the rules in our code only. It never leaves the server.</param>
    /// <param name="withoutPlate">The same question with every number plate hidden. This is what the AI provider gets.</param>
    /// <returns>Best first. Empty when nothing fits, and never because something failed.</returns>
    Task<IReadOnlyList<RagSearchHit>> SearchAsync(string question, string withoutPlate, int topK, CancellationToken ct);

    /// <summary>Several searches for one question, each with its own hits, in the same order.</summary>
    /// <param name="withoutPlates">Texts with every number plate hidden.</param>
    async Task<IReadOnlyList<IReadOnlyList<RagSearchHit>>> SearchAllAsync(IReadOnlyList<string> withoutPlates, int topK, CancellationToken ct) =>
        await Task.WhenAll(withoutPlates.Select(text => SearchAsync(text, text, topK, ct)));
}

public interface IRagKnowledgeStore
{
    int ChunkCount { get; }

    /// <summary>Every passage, for the AI that reads them all (#674).</summary>
    IReadOnlyList<RagDocumentChunk> Passages => [];

    Task<IReadOnlyList<RagSearchHit>> SearchAsync(
        RagSearchRequest request,
        CancellationToken ct = default);
}
