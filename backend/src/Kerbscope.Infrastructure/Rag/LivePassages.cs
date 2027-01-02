using Kerbscope.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Npgsql;
using Pgvector;
using Pgvector.EntityFrameworkCore;

namespace Kerbscope.Infrastructure.Rag;

/// <summary>A passage that people can find, and how alike it is to a question: 1 is the same direction.</summary>
public sealed record LivePassage(string SectionRef, string ContentHash, double Likeness);

/// <summary>Our passages in the database, as the ingestion job wrote them (#670).</summary>
public sealed class LivePassages(string connectionString, string model, params IInterceptor[] interceptors) : IDisposable
{
    // The same text as the store that counts the AI's money has, so that both use one pool.
    private readonly string _connectionString = new NpgsqlConnectionStringBuilder(connectionString) { MaxPoolSize = 10 }.ConnectionString;
    private PooledDbContextFactory<KerbscopeDbContext>? _factory;

    private PooledDbContextFactory<KerbscopeDbContext> Database =>
        LazyInitializer.EnsureInitialized(ref _factory, () => KerbscopeDb.Factory(_connectionString, interceptors));

    /// <summary>Every live passage, or <paramref name="most"/> of them. Reading all is exact, and the caller sees when one is missing.</summary>
    public async Task<IReadOnlyList<LivePassage>> ReadAsync(ReadOnlyMemory<float> question, int most, CancellationToken ct)
    {
        var asked = new Vector(question);
        await using var db = await Database.CreateDbContextAsync(ct);
        return await db.RagChunks.AsNoTracking()
            .Where(row => row.EmbeddingModel == model)
            .Join(
                db.RagSources.Where(source => source.Kind == RagSourceKind.OwnFile && source.State == RagSourceState.Watched),
                row => new { row.SourceId, Generation = (int?)row.Generation },
                source => new { source.SourceId, Generation = source.LiveGeneration },
                (row, _) => new LivePassage(row.SectionRef, row.ContentHash, 1 - row.Embedding.CosineDistance(asked)))
            .Take(most)
            .ToListAsync(ct);
    }

    public void Dispose() => KerbscopeDb.Close(_connectionString);
}
