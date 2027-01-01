using Kerbscope.Core.Rag;
using Kerbscope.Core.Recalls;
using Kerbscope.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Pgvector;
using Pgvector.EntityFrameworkCore;

namespace Kerbscope.UnitTests;

/// <summary>The tables of the RAG system on a real database (#669).</summary>
public sealed class RagTablesTests
{
    private static readonly DateTimeOffset Now = new(2027, 1, 1, 12, 0, 0, TimeSpan.Zero);

    [DatabaseAccessTests.DatabaseFact]
    public async Task TwoGenerationsOfAPassage_StandSideBySide_AndOneGenerationHoldsItOnce()
    {
        await using var tables = await Tables.MakeAsync();
        var version = await tables.AddSourceAsync();
        await tables.AddAsync(Passage(version, 1, "Old words", 1f, 0f), Passage(version, 2, "New words", 1f, 0f));

        await using (var db = tables.Open())
        {
            Assert.Equal([1, 2], await db.RagChunks.OrderBy(row => row.Generation).Select(row => row.Generation).ToListAsync());

            // People see only the generation that the source points to, and nothing before the first one is published.
            var live = db.RagChunks.Join(db.RagSources, c => c.SourceId, s => s.SourceId, (c, s) => new { c, s })
                .Where(row => row.c.Generation == row.s.LiveGeneration).Select(row => row.c.Title);
            Assert.Empty(await live.ToListAsync());
            await db.RagSources.ExecuteUpdateAsync(set => set.SetProperty(row => row.LiveGeneration, 2));
            Assert.Equal(["New words"], await live.ToListAsync());
        }

        await AssertRefusedAsync(PostgresErrorCodes.UniqueViolation, () => tables.AddAsync(Passage(version, 2, "Again", 1f, 0f)));
    }

    /// <summary>Written straight after the migration that adds the type, in the same program.</summary>
    [DatabaseAccessTests.DatabaseFact]
    public async Task BothKindsOfVector_AreKept_AndTheNearestComesFirst()
    {
        await using var tables = await Tables.MakeAsync();
        var version = await tables.AddSourceAsync();
        await tables.AddAsync(
            Passage(version, 1, "Far", 0f, 1f, "a"), Passage(version, 1, "Near", 1f, 0.1f, "b"),
            Recall("R/2020/001", 0f, 1f), Recall("R/2020/002", 1f, 0.1f),
            new RagEmbeddingRow { TextHash = "hash", EmbeddingModel = "model", Embedding = new Vector(Numbers(0.25f, -0.5f)), CreatedAt = Now });

        await using var db = tables.Open();
        var asked = new Vector(Numbers(1f, 0f));
        var askedHalf = Halves(1f, 0f);

        Assert.Equal(["Near", "Far"], await db.RagChunks.OrderBy(row => row.Embedding.CosineDistance(asked)).Select(row => row.Title).ToListAsync());
        Assert.Equal(["R/2020/002", "R/2020/001"],
            await db.RagRecallChunks.OrderBy(row => row.Embedding.CosineDistance(askedHalf)).Select(row => row.RecallNumber).ToListAsync());
        Assert.Equal(Numbers(0.25f, -0.5f), (await db.RagEmbeddings.AsNoTracking().SingleAsync()).Embedding.ToArray());
        var half = (await db.RagRecallChunks.AsNoTracking().SingleAsync(row => row.RecallNumber == "R/2020/001")).Embedding.ToArray();
        Assert.Equal((RagTables.Numbers, (Half)0f, (Half)1f), (half.Length, half[0], half[1]));
    }

    /// <summary>The vector types once brought a pool that Close could not reach, and its connections stayed open.</summary>
    [DatabaseAccessTests.DatabaseFact]
    public async Task AStoreThatEnds_LeavesNoConnectionOpen()
    {
        await using var tables = await Tables.MakeAsync();
        var name = $"closes_{Guid.NewGuid():N}";
        var connection = new NpgsqlConnectionStringBuilder(tables.Connection) { ApplicationName = name }.ConnectionString;
        await using (var store = new PostgresAiSpendStore(connection))
        {
            await store.ReadAsync(new DateOnly(2027, 1, 1));
            Assert.Equal(1, await OpenAsync());
        }

        // The server needs a moment to see that a connection has gone.
        for (var i = 0; i < 50 && await OpenAsync() > 0; i++)
        {
            await Task.Delay(100);
        }

        Assert.Equal(0, await OpenAsync());

        async Task<int> OpenAsync()
        {
            await using var db = tables.Open();
            return await db.Database
                .SqlQuery<int>($"SELECT count(*)::int AS \"Value\" FROM pg_stat_activity WHERE application_name = {name}").SingleAsync();
        }
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task TheDatabaseFindsAPassageByItsWords()
    {
        await using var tables = await Tables.MakeAsync();
        var version = await tables.AddSourceAsync();
        await tables.AddAsync(Passage(version, 1, "Brake discs", 1f, 0f, "a"), Passage(version, 1, "Tyres", 1f, 0f, "b"));

        await using var db = tables.Open();

        Assert.Equal(["Brake discs"], await db.RagChunks
            .Where(row => row.SearchWords.Matches(EF.Functions.WebSearchToTsQuery("english", "brake disc"))).Select(row => row.Title).ToListAsync());
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task ASourceNeedsALicence_AndAPassageNeedsASourceAndAWholeVector()
    {
        await using var tables = await Tables.MakeAsync();
        var version = await tables.AddSourceAsync();

        await AssertRefusedAsync(PostgresErrorCodes.CheckViolation, () => tables.AddAsync(Source("no-licence", " ")));
        await AssertRefusedAsync(PostgresErrorCodes.ForeignKeyViolation, () => tables.AddAsync(Passage(Guid.NewGuid(), 1, "No document", 1f, 0f)));
        var unknown = Passage(version, 1, "No source", 1f, 0f);
        unknown.SourceId = "unknown";
        await AssertRefusedAsync(PostgresErrorCodes.ForeignKeyViolation, () => tables.AddAsync(unknown));
        var small = Passage(version, 1, "Another model", 1f, 0f);
        small.Embedding = new Vector(Numbers(1f, 2f).AsMemory(0, 2));
        // "expected 1536 dimensions, not 2"
        await AssertRefusedAsync(PostgresErrorCodes.DataException, () => tables.AddAsync(small));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task APassageCannotNameAnotherSourcesDocument_OrAnUnknownState()
    {
        await using var tables = await Tables.MakeAsync();
        var version = await tables.AddSourceAsync();
        await tables.AddAsync(Source("other"));
        var others = Passage(version, 1, "Another source's document", 1f, 0f);
        others.SourceId = "other";
        await AssertRefusedAsync(PostgresErrorCodes.ForeignKeyViolation, () => tables.AddAsync(others));
        var state = Passage(version, 1, "Unknown state", 1f, 0f);
        state.ReviewState = "Approved";
        await AssertRefusedAsync(PostgresErrorCodes.CheckViolation, () => tables.AddAsync(state));
        var collection = Passage(version, 1, "Unknown collection", 1f, 0f);
        collection.Collection = (RagCollection)99;
        await AssertRefusedAsync(PostgresErrorCodes.CheckViolation, () => tables.AddAsync(collection));
        var source = Source("no-generation");
        source.LiveGeneration = 0;
        await AssertRefusedAsync(PostgresErrorCodes.CheckViolation, () => tables.AddAsync(source));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task ARecallHasOneRowForEachModel()
    {
        await using var tables = await Tables.MakeAsync();
        await tables.AddSourceAsync();
        var newModel = Recall("R/2020/001", 1f, 0f);
        newModel.EmbeddingModel = "new model";
        await tables.AddAsync(Recall("R/2020/001", 1f, 0f), newModel);

        await AssertRefusedAsync(PostgresErrorCodes.UniqueViolation, () => tables.AddAsync(Recall("R/2020/001", 1f, 0f)));
    }

    private static async Task AssertRefusedAsync(string state, Func<Task> write)
    {
        var error = await Assert.ThrowsAsync<DbUpdateException>(write);
        Assert.Equal(state, Assert.IsType<PostgresException>(error.InnerException).SqlState);
    }

    private static float[] Numbers(float first, float second)
    {
        var numbers = new float[RagTables.Numbers];
        (numbers[0], numbers[1]) = (first, second);
        return numbers;
    }

    private static HalfVector Halves(float first, float second) => new(Array.ConvertAll(Numbers(first, second), number => (Half)number));

    private static RagSourceRow Source(string id = "source", string licence = "OGL-3.0") => new()
    {
        SourceId = id, Collection = RagCollection.MotManual, Kind = RagSourceKind.OwnFile, Address = "https://www.gov.uk/", Licence = licence, State = RagSourceState.Watched, CheckEveryDays = 7
    };

    private static RagChunkRow Passage(Guid version, int generation, string title, float first, float second, string section = "1.1.14") => new()
    {
        ChunkId = Guid.NewGuid(), SourceId = "source", Generation = generation, VersionId = version, Collection = RagCollection.MotManual,
        SectionRef = section, Title = title, Content = "c", SearchText = "c", CanonicalUrl = "https://www.gov.uk/",
        EffectiveDate = new DateOnly(2026, 1, 1), ContentHash = "h", ReviewState = "approved", EmbeddingModel = "model",
        Embedding = new Vector(Numbers(first, second)), IngestedAt = Now
    };

    private static RagRecallChunkRow Recall(string number, float first, float second) => new()
    {
        RecallNumber = number, SourceId = "source", Kind = RecallKind.Vehicle, Make = "FORD", Models = ["FIESTA"], LaunchedOn = new DateOnly(2020, 1, 1), Content = "c",
        ContentHash = "h", EmbeddingModel = "model", Embedding = Halves(first, second), IngestedAt = Now
    };

    /// <summary>A schema of its own with the migrated tables.</summary>
    internal sealed class Tables : IAsyncDisposable
    {
        private readonly string _schema = $"rag_{Guid.NewGuid():N}";
        public string Connection => TestDatabase.In(_schema).ConnectionString;

        public static async Task<Tables> MakeAsync()
        {
            var tables = new Tables();
            await tables.RunAsync("CREATE SCHEMA", string.Empty);
            await DatabaseSchema.MigrateAsync(tables.Connection);
            return tables;
        }

        public KerbscopeDbContext Open() => new(KerbscopeDb.Options(Connection));

        public async Task<Guid> AddSourceAsync()
        {
            var version = Guid.NewGuid();
            await AddAsync(Source());
            await AddAsync(new RagDocumentVersionRow { VersionId = version, SourceId = "source", Content = "c", ContentHash = "h", FetchedAt = Now });
            return version;
        }

        public async Task AddAsync(params object[] rows)
        {
            await using var db = Open();
            db.AddRange(rows);
            await db.SaveChangesAsync();
        }

        public async ValueTask DisposeAsync()
        {
            KerbscopeDb.Close(Connection);
            await RunAsync("DROP SCHEMA", "CASCADE");
        }

        private async Task RunAsync(string statement, string ending)
        {
            await using var source = NpgsqlDataSource.Create(TestDatabase.In("public").ConnectionString);
#pragma warning disable CA2100 // The name is made in this file.
            await using var command = source.CreateCommand($"{statement} {_schema} {ending}");
#pragma warning restore CA2100
            await command.ExecuteNonQueryAsync();
        }
    }
}
