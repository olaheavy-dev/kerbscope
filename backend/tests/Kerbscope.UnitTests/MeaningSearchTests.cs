using System.Data.Common;
using System.Diagnostics;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.Persistence;
using Kerbscope.Infrastructure.Rag;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;

namespace Kerbscope.UnitTests;

/// <summary>The search by meaning, and what it does when a part of it does not answer (#671).</summary>
public sealed class MeaningSearchTests
{
    private const string Model = "model-one";

    /// <summary>Today's search finds the rule on brake discs for it.</summary>
    private const string Question = "My MOT says brake disc fractured";

    private static readonly SeedCorpusKnowledgeStore Passages = new(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));

    [DatabaseAccessTests.DatabaseFact]
    public async Task TheMostAlikeComesFirst_WithTheWordsOfOurFiles_InOneCommand()
    {
        await using var site = await Site.MakeAsync();
        // Nothing in the words points there, so only the vector can find it.
        site.Asked = Near("UK-VED-V149", "UK-WRITEOFF-CAT");

        var hits = await site.AskAsync(Question);

        Assert.Equal(["UK-VED-V149", "UK-WRITEOFF-CAT"], hits.Select(hit => hit.Chunk.SectionRef));
        Assert.Same(Passages.Passages.Single(passage => passage.SectionRef == "UK-VED-V149"), hits[0].Chunk);
        Assert.Equal(1, site.Commands.Count);
        Assert.Empty(site.Log.Lines);
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task ASectionThatTheQuestionNames_ComesFirst_AlsoWhenItIsNotAlike()
    {
        await using var site = await Site.MakeAsync();
        site.Asked = Near("UK-VED-V149");

        Assert.Equal(["CCA 1974 s.99", "UK-VED-V149"], Sections(await site.AskAsync("Section 99 voluntary termination")));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task APassageOfAnotherSituation_DoesNotShow()
    {
        await using var site = await Site.MakeAsync();
        site.Asked = Near("CCR 2013 reg.29", "CRA 2015 s.22");

        Assert.Equal(["CRA 2015 s.22"], Sections(await site.AskAsync("picked it up 9 days ago from a dealer and the engine light is on")));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task NothingIsAlikeEnough_IsAnAnswer_AndNotAFailure()
    {
        await using var site = await Site.MakeAsync();
        var away = new float[RagTables.Numbers];
        away[^1] = 1f;
        site.Asked = away;

        Assert.Empty(await site.AskAsync(Question));
        Assert.Empty(site.Log.Lines);
    }

    /// <summary>Both are as alike, so the section decides, and the same question always gets the same answer.</summary>
    [DatabaseAccessTests.DatabaseFact]
    public async Task EquallyAlike_GoesByTheSection()
    {
        await using var site = await Site.MakeAsync();
        string[] sections = ["UK-WRITEOFF-CAT", "UK-VED-V149", "PLAYBOOK-01"];
        var asked = new float[RagTables.Numbers];
        foreach (var section in sections) asked[Place(section)] = 1f;
        site.Asked = asked;

        Assert.Equal(["PLAYBOOK-01", "UK-VED-V149"], Sections(await site.AskAsync(Question)));
    }

    /// <summary>A later step adds pages and Acts, which this release does not have in its files.</summary>
    [DatabaseAccessTests.DatabaseFact]
    public async Task APassageThatIsNotFromOurFiles_ChangesNothing()
    {
        await using var site = await Site.MakeAsync();
        await site.RunAsync("""
            INSERT INTO rag_sources (source_id, collection, kind, address, licence, state, check_every_days, live_generation)
                VALUES ('page', 'MotManual', 'GovUkPage', 'a', 'OGL-3.0', 'Watched', 1, 1);
            INSERT INTO rag_document_versions (version_id, source_id, content, content_hash, fetched_at)
                VALUES ('00000000-0000-0000-0000-000000000001', 'page', 'c', 'h', now());
            INSERT INTO rag_chunks (chunk_id, source_id, generation, version_id, collection, section_ref, title, content, search_text, canonical_url,
                effective_date, content_hash, review_state, embedding_model, embedding, ingested_at)
            SELECT gen_random_uuid(), 'page', 1, '00000000-0000-0000-0000-000000000001', collection, 'MOT 9.9.9', title, content, search_text, canonical_url,
                effective_date, content_hash, review_state, embedding_model, embedding, ingested_at FROM rag_chunks LIMIT 1
            """);

        Assert.Equal(["UK-VED-V149"], Sections(await site.AskAsync(Question)));
        Assert.Empty(site.Log.Lines);
    }

    /// <summary>One question can have eight searches, and they share the time of one (#674).</summary>
    [DatabaseAccessTests.DatabaseFact]
    public async Task ManySearches_TakeOneCallAndOneCommand_AndEachKeepsItsOwnHits()
    {
        await using var site = await Site.MakeAsync();
        string[] sections = ["UK-VED-V149", "MOT 5.2.3", "UK-WRITEOFF-CAT"];
        string[] texts = [.. sections.Select(section => EmbeddingText.Of(Passages.Passages.Single(passage => passage.SectionRef == section)))];

        var found = await site.Search().SearchAllAsync(texts, 1, CancellationToken.None);

        Assert.Equal(sections, found.Select(hits => Assert.Single(hits).Chunk.SectionRef));
        Assert.Equal((1, 1), (site.Calls, site.Commands.Count));
        Assert.Empty(site.Log.Lines);
    }

    [Fact]
    public async Task ManySearches_WithoutOpenAi_EachGetTodaysHits()
    {
        await using var site = new Site("Host=127.0.0.1;Port=1") { OpenAi = "fails" };
        string[] texts = [Question, "a lump in my tyre from a pothole"];

        var found = await site.Search().SearchAllAsync(texts, 2, CancellationToken.None);

        foreach (var (text, hits) in texts.Zip(found))
        {
            Assert.Equal(Sections(await Passages.SearchAsync(new RagSearchRequest(text, TopK: 2))), Sections(hits));
        }

        Assert.Single(site.Log.Lines);
        Assert.Empty(await site.Search().SearchAllAsync([], 2, CancellationToken.None));
    }

    [Fact]
    public async Task ABlankQuestion_AsksNobody()
    {
        await using var site = new Site("Host=127.0.0.1;Port=1");

        Assert.Empty(await site.AskAsync(" "));
        Assert.Empty(site.Texts);
    }

    [Fact]
    public async Task TheLimitIsTheOneOfTheTimeBudget()
    {
        await using var site = new Site("Host=127.0.0.1;Port=1") { OpenAi = "fails" };
        var clock = new Timers();

        await site.Search(clock).SearchAsync(Question, Question, 2, CancellationToken.None);

        Assert.Equal([TimeSpan.FromMilliseconds(800)], clock.Asked);
    }

    /// <summary>So a release whose job has not run yet never loses a passage.</summary>
    [DatabaseAccessTests.DatabaseTheory]
    [InlineData("UPDATE rag_chunks SET content_hash = 'older' WHERE section_ref = 'MOT 5.2.3'")]
    [InlineData("UPDATE rag_chunks SET embedding_model = 'another' WHERE section_ref = 'MOT 5.2.3'")]
    [InlineData("UPDATE rag_chunks SET section_ref = 'MOT 9.9.9' WHERE section_ref = 'MOT 5.2.3'")]
    [InlineData("UPDATE rag_sources SET live_generation = NULL")]
    [InlineData("UPDATE rag_sources SET live_generation = 2")]
    [InlineData("UPDATE rag_sources SET state = 'Stopped'")]
    [InlineData("DELETE FROM rag_chunks WHERE section_ref = 'MOT 5.2.3'")]
    [InlineData("DELETE FROM rag_chunks")]
    [InlineData("DROP TABLE rag_chunks")]
    [InlineData("""
        INSERT INTO rag_chunks (chunk_id, source_id, generation, version_id, collection, section_ref, title, content, search_text, canonical_url,
            effective_date, content_hash, review_state, embedding_model, embedding, ingested_at)
        SELECT gen_random_uuid(), source_id, generation, version_id, collection, 'MOT 9.9.9', title, content, search_text, canonical_url,
            effective_date, content_hash, review_state, embedding_model, embedding, ingested_at FROM rag_chunks LIMIT 1
        """)]
    public async Task ADatabaseWithOtherPassagesThanThisRelease_MeansTodaysSearch(string change)
    {
        await using var site = await Site.MakeAsync();
        await site.RunAsync(change);

        await AssertTodaysAsync(site);
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task ASlowDatabase_MeansTodaysSearch_WithinTheLimit()
    {
        await using var site = await Site.MakeAsync();
        await using var other = new KerbscopeDbContext(KerbscopeDb.Options(site.Connection));
        await using var busy = await other.Database.BeginTransactionAsync();
        await other.Database.ExecuteSqlRawAsync("LOCK TABLE rag_chunks IN ACCESS EXCLUSIVE MODE");

        var started = Stopwatch.GetTimestamp();
        await AssertTodaysAsync(site);

        // Npgsql alone could wait 2 seconds more for the database to stop.
        Assert.InRange(Stopwatch.GetElapsedTime(started).TotalSeconds, 0.7, 1.9);

        // The query that nobody waits for is stopped too, or a busy database would use up the connections.
        for (var i = 0; i < 50 && await WaitingAsync() > 0; i++) await Task.Delay(100);
        Assert.Equal(0, await WaitingAsync());

        Task<int> WaitingAsync() => other.Database
            .SqlQuery<int>($"SELECT count(*)::int AS \"Value\" FROM pg_locks WHERE relation = 'rag_chunks'::regclass AND NOT granted").SingleAsync();
    }

    [Fact]
    public async Task ADatabaseThatIsNotThere_MeansTodaysSearch()
    {
        await using var site = new Site("Host=127.0.0.1;Port=1;Username=nobody;Password=made-up");

        await AssertTodaysAsync(site);
    }

    [Theory]
    [InlineData("fails")]
    [InlineData("waits")]
    [InlineData("ignores the token")]
    [InlineData("zeros")]
    [InlineData("almost zeros")]
    [InlineData("no numbers")]
    [InlineData("nothing")]
    public async Task OpenAiThatDoesNotAnswer_MeansTodaysSearch(string how)
    {
        await using var site = new Site("Host=127.0.0.1;Port=1;Username=nobody;Password=made-up") { OpenAi = how };

        var started = Stopwatch.GetTimestamp();
        await AssertTodaysAsync(site);

        Assert.True(Stopwatch.GetElapsedTime(started) < TimeSpan.FromSeconds(1.9));
        Assert.Contains("the vector", site.Log.Lines.Single(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task WhenThePersonLeaves_NothingElseIsDone()
    {
        await using var site = new Site("Host=127.0.0.1;Port=1;Username=nobody;Password=made-up") { OpenAi = "waits" };
        using var person = new CancellationTokenSource(50);

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => site.AskAsync(Question, person.Token));

        Assert.Empty(site.Log.Lines);
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task OnlyTheTextWithoutThePlateIsSent_AndNoTableKeepsTheQuestion()
    {
        await using var site = await Site.MakeAsync();
        site.Asked = Near("UK-VED-V149");
        var before = await site.CountsAsync();

        await site.Search().SearchAsync("Is YP17 KRI taxed", "Is [registration] taxed", 2, CancellationToken.None);

        Assert.Equal(["Is [registration] taxed"], site.Texts);
        Assert.Equal(before, await site.CountsAsync());
    }

    private static async Task AssertTodaysAsync(Site site)
    {
        var expected = await Passages.SearchAsync(new RagSearchRequest(Question, TopK: 2));
        Assert.NotEmpty(expected);

        var hits = await site.AskAsync(Question);

        Assert.Equal(Sections(expected), Sections(hits));
        Assert.DoesNotContain("brake", Assert.Single(site.Log.Lines), StringComparison.OrdinalIgnoreCase);
    }

    private static IEnumerable<string> Sections(IEnumerable<RagSearchHit> hits) => hits.Select(hit => hit.Chunk.SectionRef);

    /// <summary>Each passage has a direction of its own, so a question is as near to one as the test says.</summary>
    private static float[] Near(params string[] sections)
    {
        var numbers = new float[RagTables.Numbers];
        for (var i = 0; i < sections.Length; i++) numbers[Place(sections[i])] = 1f - (i * 0.1f);
        return numbers;
    }

    private static int Place(string section) => Passages.Passages.Select((passage, place) => (passage, place)).Single(item => item.passage.SectionRef == section).place;

    private sealed class Site(string connection) : IAsyncDisposable, IEmbeddingGenerator<string, Embedding<float>>
    {
        private RagTablesTests.Tables? _tables;
        private LivePassages? _live;

        public string Connection => connection;
        public string OpenAi { get; init; } = "answers";
        public float[] Asked { get; set; } = Near("UK-VED-V149");
        public List<string> Texts { get; } = [];
        public int Calls { get; private set; }
        public LogBook Log { get; } = new();
        public Counter Commands { get; } = new();

        /// <summary>With every passage of ours, written by the real job.</summary>
        public static async Task<Site> MakeAsync()
        {
            var tables = await RagTablesTests.Tables.MakeAsync();
            var site = new Site(tables.Connection) { _tables = tables };
            var folder = Path.Combine(AppContext.BaseDirectory, "data", "rag-seed");
            var files = Directory.GetFiles(folder, "*.md", SearchOption.AllDirectories).ToDictionary(path => path, File.ReadAllText, StringComparer.Ordinal);
            Assert.True(await new RagIngestion(tables.Connection, site, Model, TimeProvider.System, _ => { }).RunAsync(files, null));
            site.Texts.Clear();
            site.Calls = 0;
            return site;
        }

        public MeaningSearch Search(TimeProvider? clock = null) =>
            new(Passages, this, _live ??= new LivePassages(connection, Model, Commands), clock ?? TimeProvider.System, Log);

        public Task<IReadOnlyList<RagSearchHit>> AskAsync(string question, CancellationToken ct = default) =>
            Search().SearchAsync(question, question, 2, ct);

        public async Task RunAsync(string sql)
        {
            await using var db = new KerbscopeDbContext(KerbscopeDb.Options(connection));
            await db.Database.ExecuteSqlRawAsync(sql);
        }

        public async Task<(int, int, int)> CountsAsync()
        {
            await using var db = new KerbscopeDbContext(KerbscopeDb.Options(connection));
            return (await db.RagEmbeddings.CountAsync(), await db.RagChunks.CountAsync(), await db.RagIngestionRuns.CountAsync());
        }

        public async Task<GeneratedEmbeddings<Embedding<float>>> GenerateAsync(
            IEnumerable<string> values, EmbeddingGenerationOptions? options = null, CancellationToken cancellationToken = default)
        {
            var texts = values.ToList();
            Texts.AddRange(texts);
            Calls++;
            switch (OpenAi)
            {
                case "fails": throw new HttpRequestException($"no: {texts[0]}");
                case "waits": await Task.Delay(Timeout.Infinite, cancellationToken); break;
                case "ignores the token": await Task.Delay(TimeSpan.FromSeconds(3), CancellationToken.None); break;
                case "zeros": return [new Embedding<float>(new float[RagTables.Numbers])];
                case "almost zeros": return [new Embedding<float>(Enumerable.Repeat(1e-30f, RagTables.Numbers).ToArray())];
                case "no numbers": return [new Embedding<float>(Enumerable.Repeat(float.NaN, RagTables.Numbers).ToArray())];
                case "nothing": return [];
            }

            return new(texts.Select(text =>
            {
                var passage = Passages.Passages.FirstOrDefault(one => EmbeddingText.Of(one) == text);
                return new Embedding<float>(passage is null ? Asked : Near(passage.SectionRef));
            }));
        }

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        void IDisposable.Dispose()
        {
        }

        public async ValueTask DisposeAsync()
        {
            _live?.Dispose();
            if (_tables is not null) await _tables.DisposeAsync();
        }
    }

    private sealed class LogBook : ILogger<MeaningSearch>
    {
        public List<string> Lines { get; } = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            Lines.Add($"{formatter(state, exception)} {exception}");
    }

    private sealed class Timers : TimeProvider
    {
        public List<TimeSpan> Asked { get; } = [];

        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period)
        {
            Asked.Add(dueTime);
            return base.CreateTimer(callback, state, dueTime, period);
        }
    }

    private sealed class Counter : DbCommandInterceptor
    {
        public int Count { get; private set; }

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
        {
            Count++;
            return ValueTask.FromResult(result);
        }
    }
}
