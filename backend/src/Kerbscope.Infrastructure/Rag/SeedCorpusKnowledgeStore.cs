using Kerbscope.Core.Rag;

namespace Kerbscope.Infrastructure.Rag;

/// <summary>
/// Loads Kerbscope's structured Markdown RAG seed corpus from disk and serves
/// deterministic hybrid RRF search results with verifiable citations.
/// </summary>
public sealed class SeedCorpusKnowledgeStore : IRagKnowledgeStore
{
    private readonly List<RagDocumentChunk> _chunks;

    public SeedCorpusKnowledgeStore(string seedDirectoryPath)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(seedDirectoryPath);

        if (!Directory.Exists(seedDirectoryPath))
        {
            throw new DirectoryNotFoundException(
                $"RAG seed corpus directory not found at '{seedDirectoryPath}'.");
        }

        var loaded = new List<RagDocumentChunk>();
        var files = Directory
            .EnumerateFiles(seedDirectoryPath, "*.md", SearchOption.AllDirectories)
            .OrderBy(p => p, StringComparer.Ordinal);

        foreach (var file in files)
        {
            var markdown = File.ReadAllText(file);
            loaded.AddRange(MarkdownRagChunker.ParseDocument(markdown));
        }

        _chunks = loaded;
    }

    public IReadOnlyList<RagDocumentChunk> Passages => _chunks;

    public int ChunkCount => _chunks.Count;

    public Task<IReadOnlyList<RagSearchHit>> SearchAsync(
        RagSearchRequest request,
        CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        ct.ThrowIfCancellationRequested();

        IReadOnlyList<RagDocumentChunk> candidates = request.Collection is { } collection
            ? _chunks.Where(c => c.Collection == collection).ToList()
            : _chunks;

        var hits = HybridRrfRanker.Rank(request.Query, candidates, request.TopK);
        return Task.FromResult(hits);
    }
}
