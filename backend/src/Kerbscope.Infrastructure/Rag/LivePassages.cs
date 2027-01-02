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

    /// <summary>
    /// For each question every live passage, or <paramref name="most"/> of them, in the order of the questions. Reading all is exact,
    /// and the caller sees when one is missing. One command reads them all, so that several searches take the time of one.
    /// </summary>
    public async Task<IReadOnlyList<IReadOnlyList<LivePassage>>> ReadAsync(IReadOnlyList<ReadOnlyMemory<float>> questions, int most, CancellationToken ct)
    {
        await using var db = await Database.CreateDbContextAsync(ct);
        var live = db.RagChunks.AsNoTracking()
            .Where(row => row.EmbeddingModel == model)
            .Join(
                db.RagSources.Where(source => source.Kind == RagSourceKind.OwnFile && source.State == RagSourceState.Watched),
                row => new { row.SourceId, Generation = (int?)row.Generation },
                source => new { source.SourceId, Generation = source.LiveGeneration },
                (row, _) => row);
        var found = await questions
            .Select((question, number) =>
            {
                var asked = new Vector(question);
                return live.Select(row => new { Number = number, row.SectionRef, row.ContentHash, Distance = row.Embedding.CosineDistance(asked) }).Take(most);
            })
            .Aggregate((all, next) => all.Concat(next))
            .ToListAsync(ct);
        var ofEach = found.ToLookup(row => row.Number, row => new LivePassage(row.SectionRef, row.ContentHash, 1 - row.Distance));
        return [.. questions.Select((_, number) => (IReadOnlyList<LivePassage>)[.. ofEach[number]])];
    }

    public void Dispose() => KerbscopeDb.Close(_connectionString);
}
