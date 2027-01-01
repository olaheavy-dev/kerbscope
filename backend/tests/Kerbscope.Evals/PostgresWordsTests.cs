using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.Persistence;
using Kerbscope.Infrastructure.Rag;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Pgvector;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>
/// Does PostgreSQL's own word search help the search by meaning (#671)? Free: the saved vectors, and a real database for the
/// words. The rule for winning is in docs/superpowers/plans/2027-01-01-rag-database-search.md, written before the first result.
/// </summary>
public sealed class PostgresWordsTests(ITestOutputHelper output)
{
    private static readonly IReadOnlyList<RagDocumentChunk> Passages = RagQuestions.Passages();
    private static readonly Dictionary<string, RagDocumentChunk> BySection = Passages.ToDictionary(p => p.SectionRef, StringComparer.Ordinal);
    private static readonly EmbeddingTrial Trial = new(
        Passages, new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed")));
    private static readonly EmbeddingVectors Vectors =
        EmbeddingVectors.Load(Path.Combine(AppContext.BaseDirectory, "Data", EmbeddingTrialData.FileOf(EmbeddingClient.Large)));

    [PostgresFact]
    public async Task WordsFromTheDatabase_AgainstMeaningAlone()
    {
        var questions = EmbeddingTrialData.ToChooseWith();
        var danger = questions.Where(q => q.Expected.Any(section => RagQuestionTests.SaysDanger(BySection[section]))).ToList();
        await using var words = await Words.MakeAsync();

        var alone = await RagQuestions.ScoreAsync(questions, AloneAsync);
        var joined = new List<(RagScore Score, int DangerLost)>();
        foreach (var anyWord in new[] { false, true })
        {
            foreach (var coverDensity in new[] { false, true })
            {
                async Task<IReadOnlyList<string>> JoinedAsync(RagQuestion question) => ForTheSituation(question, EmbeddingTrial.Join(
                    await Trial.SearchAsync(Vectors, EmbeddingTrial.Winner, question),
                    await words.FindAsync(EmbeddingTrial.Typed(question), anyWord, coverDensity)));
                joined.Add((await RagQuestions.ScoreAsync(questions, JoinedAsync), (await RagQuestions.LostAsync(danger, AloneAsync, JoinedAsync)).Count));
            }
        }

        output.WriteLine($"Alone: {alone}\n{string.Join('\n', joined)}");
        Assert.Equal(new RagScore(112, 86, 91, 10), alone);
        // All words by ts_rank and ts_rank_cd, then any word by the same two.
        Assert.Equal(
            [(new(112, 86, 91, 15), 0), (new(112, 86, 91, 15), 0), (new(112, 75, 83, 27), 2), (new(112, 72, 82, 28), 2)],
            joined);
    }

    private static async Task<IReadOnlyList<string>> AloneAsync(RagQuestion question) =>
        ForTheSituation(question, await Trial.SearchAsync(Vectors, EmbeddingTrial.Winner, question));

    private static IReadOnlyList<string> ForTheSituation(RagQuestion question, IReadOnlyList<string> sections) =>
    [
        .. HybridRrfRanker.ForTheSituation(question.Question, [.. NamedFirst(question, sections).Select(passage =>
            new RagSearchHit(passage, 0, 0, 0, new RagCitation(passage.SectionRef, passage.Title, passage.CanonicalUrl, passage.Licence)))])
            .Select(hit => hit.Chunk.SectionRef)
    ];

    /// <summary>A section that the question names comes first, also when it is less alike than the cut-off.</summary>
    private static IEnumerable<RagDocumentChunk> NamedFirst(RagQuestion question, IReadOnlyList<string> sections) =>
        Passages.Where(passage => HybridRrfRanker.NamesSection(question.Question, passage))
            .Union(sections.Select(section => BySection[section]));

    /// <summary>Our passages in the real table, in a schema of their own.</summary>
    private sealed class Words : IAsyncDisposable
    {
        private readonly string _schema = $"words_{Guid.NewGuid():N}";
        private string Connection => TestDatabase.In(_schema).ConnectionString;

        public static async Task<Words> MakeAsync()
        {
            var words = new Words();
            await RunAsync($"CREATE SCHEMA {words._schema}");
            await DatabaseSchema.MigrateAsync(words.Connection);
            var version = Guid.NewGuid();
            var now = DateTimeOffset.UtcNow;
            var numbers = new float[RagTables.Numbers];
            numbers[0] = 1;
            await using var db = words.Open();
            db.Add(new RagSourceRow
            {
                SourceId = "ours", Collection = RagCollection.Statutes, Kind = RagSourceKind.OwnFile, Address = "ours",
                Licence = "ours", State = RagSourceState.Watched, CheckEveryDays = 1, LiveGeneration = 1
            });
            await db.SaveChangesAsync();
            db.Add(new RagDocumentVersionRow { VersionId = version, SourceId = "ours", Content = "c", ContentHash = "h", FetchedAt = now });
            await db.SaveChangesAsync();
            db.AddRange(Passages.Select(passage => new RagChunkRow
            {
                ChunkId = Guid.NewGuid(), SourceId = "ours", Generation = 1, VersionId = version, Collection = passage.Collection,
                SectionRef = passage.SectionRef, Title = passage.Title, Content = passage.Content, SearchText = passage.SearchText,
                CanonicalUrl = passage.CanonicalUrl, EffectiveDate = new DateOnly(2027, 1, 1), ContentHash = "h",
                ReviewState = "approved", EmbeddingModel = "none", Embedding = new Vector(numbers), IngestedAt = now
            }));
            await db.SaveChangesAsync();
            return words;
        }

        public async Task<IReadOnlyList<string>> FindAsync(string question, bool anyWord, bool coverDensity)
        {
            await using var db = Open();
            // plainto_tsquery leaves only words and "&", so the change to "|" cannot break the query.
            return await db.Database.SqlQuery<string>($"""
                SELECT c.section_ref AS "Value"
                FROM rag_chunks c,
                     LATERAL (SELECT CASE WHEN {anyWord} THEN replace(plainto_tsquery('english', {question})::text, '&', '|')::tsquery
                                          ELSE plainto_tsquery('english', {question}) END AS words) q
                WHERE c.search_words @@ q.words
                ORDER BY CASE WHEN {coverDensity} THEN ts_rank_cd(c.search_words, q.words) ELSE ts_rank(c.search_words, q.words) END DESC,
                         c.section_ref COLLATE "C"
                LIMIT {EmbeddingTrial.Joined}
                """).ToListAsync();
        }

        public async ValueTask DisposeAsync()
        {
            KerbscopeDb.Close(Connection);
            await RunAsync($"DROP SCHEMA {_schema} CASCADE");
        }

        private KerbscopeDbContext Open() => new(KerbscopeDb.Options(Connection));

        private static async Task RunAsync(string statement)
        {
            await using var source = NpgsqlDataSource.Create(TestDatabase.In("public").ConnectionString);
#pragma warning disable CA2100 // The name is made in this file.
            await using var command = source.CreateCommand(statement);
#pragma warning restore CA2100
            await command.ExecuteNonQueryAsync();
        }
    }

    [AttributeUsage(AttributeTargets.Method)]
    private sealed class PostgresFactAttribute : FactAttribute
    {
        public PostgresFactAttribute()
        {
            if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("KERBSCOPE_TEST_DATABASE")))
            {
                Skip = "Set KERBSCOPE_TEST_DATABASE to a PostgreSQL database.";
            }
        }
    }
}
