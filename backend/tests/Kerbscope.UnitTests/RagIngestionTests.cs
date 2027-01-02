using System.Net;
using System.Text;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Rag;
using Kerbscope.Core.Recalls;
using Kerbscope.Infrastructure.Persistence;
using Kerbscope.Infrastructure.Rag;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.AI;

namespace Kerbscope.UnitTests;

/// <summary>The job that fills the tables of the new search, on a real database and with a stand-in for OpenAI (#670).</summary>
public sealed class RagIngestionTests
{
    private const string Model = "model-one";

    [DatabaseAccessTests.DatabaseFact]
    public async Task ASecondRun_WritesNothing_AndCallsNobody()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();

        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "One"), Passage("b", "Two")), Recalls(1200)));
        // One for each file, and 1,200 recalls in batches of 500.
        Assert.Equal(5, openAi.Calls);
        var first = await StateAsync(tables);
        Assert.Equal((2, 1200, 1), (first.Passages.Count, first.RecallRows.Count, first.Passages[0].Generation));

        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "One"), Passage("b", "Two")), Recalls(1200)));

        Assert.Equal(5, openAi.Calls);
        var second = await StateAsync(tables);
        Assert.Equal(first.Passages, second.Passages);
        Assert.Equal(first.RecallRows, second.RecallRows);
        Assert.Equal((first.Versions.Count, first.Cached), (second.Versions.Count, second.Cached));
        Assert.Equal(
            ["Published", "Published", "Published", "Unchanged", "Unchanged", "Unchanged"],
            second.Runs.Select(run => run.Result.ToString()));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task ARunThatFails_KeepsWhatWasSaved_AndTheNextOnePaysOnlyForTheRest()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn { FailsAt = 3 };

        Assert.False(await RunAsync(tables, openAi, null, Recalls(1200)));

        var half = await StateAsync(tables);
        Assert.Equal(1000, half.RecallRows.Count);
        Assert.Equal((RagRunResult.Failed, 1000, "HttpRequestException"), (half.Runs[0].Result, half.Runs[0].Added, half.Runs[0].Problem));
        // An error that is not ours can name the key.
        Assert.DoesNotContain("sk-", half.Runs[0].Problem, StringComparison.Ordinal);

        openAi.Texts.Clear();
        Assert.True(await RunAsync(tables, openAi, null, Recalls(1200)));
        Assert.Equal(200, openAi.Texts.Count);
        Assert.Equal(1200, (await StateAsync(tables)).RecallRows.Count);
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task AFailedPassage_LeavesTheLiveGeneration_AndAReaderNeverSeesHalfOfANewOne()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "Old one", "Old two"))));

        openAi.FailsAt = openAi.Calls + 1;
        Assert.False(await RunAsync(tables, openAi, Files(Passage("a", "New one", "New two"))));
        Assert.Equal(["Old one.", "Old two."], await LiveAsync(tables));

        openAi.FailsAt = null;
        openAi.Before = async () => Assert.Equal(["Old one.", "Old two."], await LiveAsync(tables));
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "New one", "New two"))));
        Assert.Equal(["New one.", "New two."], await LiveAsync(tables));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task OneChangedPassage_IsTheOnlyOneAskedFor_AndOneOlderGenerationStays()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "One", "Two"))));
        openAi.Texts.Clear();

        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "One", "Changed"))));
        Assert.Equal("Changed.", Assert.Single(openAi.Texts).Split('\n')[1]);
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "One", "Again"))));

        Assert.Equal([2, 2, 3, 3], (await StateAsync(tables)).Passages.Select(row => row.Generation));
        Assert.Equal(["Again.", "One."], await LiveAsync(tables));

        // Going back to words that we have already costs nothing.
        openAi.Texts.Clear();
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "One", "Two"))));
        Assert.Empty(openAi.Texts);
        Assert.Equal(3, (await StateAsync(tables)).Versions.Count);
    }

    /// <summary>Its own passage changed.</summary>
    [DatabaseAccessTests.DatabaseFact]
    public async Task WhenAFixedQuestionLosesItsPassage_NothingChanges_AndTheRunNamesIt()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var one = Passage("a", "Brakes");
        FixedQuestion[] questions = [Alike(one)];
        var openAi = new StandIn();
        var files = Files(one, Passage("b", "Something else"), Passage("c", "And a third one"));
        Assert.True(await RunAsync(tables, openAi, files, questions: questions));
        Assert.True(await RunAsync(tables, openAi, files, questions: questions));
        Assert.Equal(1, openAi.Calls);
        var before = await StateAsync(tables);

        // Another length: it is not alike any more. File "b" is gone, and its passage must stay as well.
        Assert.False(await RunAsync(tables, openAi, Files(Passage("a", "Brakes and much more"), Passage("c", "And a third one")), questions: questions));

        var after = await StateAsync(tables);
        Assert.Equal(before.Passages, after.Passages);
        Assert.Equal(3, (await LiveAsync(tables)).Count);
        var failed = after.Runs.Skip(before.Runs.Count).ToList();
        Assert.Equal(2, failed.Count);
        Assert.All(failed, run => Assert.Equal(
            (RagRunResult.Failed, $"\"{questions[0].Question}\" no longer finds {questions[0].Section}."), (run.Result, run.Problem)));
    }

    /// <summary>An answer shows two passages, so two changed files can push out the passage of a third that did not change.</summary>
    [DatabaseAccessTests.DatabaseFact]
    public async Task WhenOtherPassagesPushOneOut_NothingChanges()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        var last = Passage("z", "Brakes");
        FixedQuestion[] questions = [Alike(last)];
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "Something else"), Passage("b", "And a third one"), last), questions: questions));
        // One other passage that is as alike leaves room for it.
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "Wheels"), Passage("b", "And a third one"), last), questions: questions));
        var before = await LiveAsync(tables);

        Assert.False(await RunAsync(tables, openAi, Files(Passage("a", "Wheels"), Passage("b", "Lights"), last), questions: questions));

        Assert.Equal(before, await LiveAsync(tables));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task AQuestionWhoseFileWasRefused_DoesNotBlockTheOthers()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var (good, other) = (Passage("a", "Brakes"), Passage("b", "Second one"));
        FixedQuestion[] questions = [Alike(good), Alike(other)];
        var refused = other.Replace("licence: OGL-3.0", "licence: All rights reserved", StringComparison.Ordinal);

        Assert.False(await RunAsync(tables, new StandIn(), Files(good, refused), questions: questions));

        Assert.Equal(["Brakes."], await LiveAsync(tables));
    }

    /// <summary>OpenAI takes 2,048 texts in one request at most.</summary>
    [DatabaseAccessTests.DatabaseFact]
    public async Task ManyNewPassages_AreSentInParts()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();

        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", [.. Enumerable.Range(1, 501).Select(i => $"Part {i}")]))));

        Assert.Equal((2, 501), (openAi.Calls, openAi.Texts.Count));
    }

    /// <summary>The stand-in gives texts of the same length the same vector, and others nothing in common.</summary>
    private static FixedQuestion Alike(string file)
    {
        var passage = MarkdownRagChunker.ParseDocument(file)[0];
        return new(new string('q', EmbeddingText.Of(passage).Length), passage.SectionRef);
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task WhenTheFixedQuestionsCannotBeAsked_NothingChanges()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var one = Passage("a", "Brakes");
        FixedQuestion[] questions = [new("anything", MarkdownRagChunker.ParseDocument(one)[0].SectionRef)];

        Assert.False(await RunAsync(tables, new StandIn { FailsAt = 1 }, Files(one), questions: questions));

        Assert.Empty(await LiveAsync(tables));
        Assert.Equal("HttpRequestException", Assert.Single((await StateAsync(tables)).Runs).Problem);
    }

    [Fact]
    public void EachPassageOfOurs_HasOneFixedQuestion()
    {
        var folder = Path.Combine(AppContext.BaseDirectory, "data", "rag-seed");

        Assert.Equal(
            new SeedCorpusKnowledgeStore(folder).Passages.Select(passage => passage.SectionRef).Order(StringComparer.Ordinal),
            FixedQuestion.Read(folder).Select(question => question.Section).Order(StringComparer.Ordinal));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task AFileThatIsGone_IsNotFound_AndCanComeBack()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "First"), Passage("b", "Second"))));

        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "First"))));
        Assert.Equal(["First."], await LiveAsync(tables));

        var calls = openAi.Calls;
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "First"), Passage("b", "Second"))));
        Assert.Equal(["First.", "Second."], await LiveAsync(tables));
        Assert.Equal(calls, openAi.Calls);
    }

    [DatabaseAccessTests.DatabaseTheory]
    [InlineData("licence: All rights reserved")]
    [InlineData("licence:")]
    [InlineData("other: nothing")]
    public async Task ALicenceThatIsNotAllowed_IsRefused_BeforeAnythingIsSent(string line)
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "First"), Passage("b", "Second"))));
        openAi.Texts.Clear();

        var refused = Passage("b", "Changed").Replace("licence: OGL-3.0", line, StringComparison.Ordinal);
        Assert.False(await RunAsync(tables, openAi, Files(Passage("a", "First"), refused)));

        Assert.Empty(openAi.Texts);
        // A file that is refused is not a file that is gone.
        Assert.Equal(["First.", "Second."], await LiveAsync(tables));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task NoFilesAtAll_ChangesNothing()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        Assert.True(await RunAsync(tables, new StandIn(), Files(Passage("a", "First"))));

        Assert.False(await RunAsync(tables, new StandIn(), Files()));

        Assert.Equal(["First."], await LiveAsync(tables));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task TwoFilesWithOneSource_AreBothRefused_AndTheOthersStillLoad()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "Right"))));

        Assert.False(await RunAsync(tables, openAi, Files(Passage("a", "Wrong"), Passage("a", "Wrong too"), Passage("b", "Other"))));

        Assert.Equal(["Other.", "Right."], await LiveAsync(tables));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task AFileThatIsGone_IsNotFound_AlsoWhenOpenAIFailsForAnother()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "First"), Passage("b", "Second"))));

        openAi.FailsAt = openAi.Calls + 1;
        Assert.False(await RunAsync(tables, openAi, Files(Passage("a", "Changed"))));

        Assert.Equal(["First."], await LiveAsync(tables));
    }

    /// <summary>The database refuses the last step, so a half refresh would stay if the steps did not belong together.</summary>
    [DatabaseAccessTests.DatabaseFact]
    public async Task ARefreshThatTheDatabaseStops_LeavesNothingBehind()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a", "Old")), File(Lines(100))));
        var before = await StateAsync(tables);
        await RefuseAsync(tables, "rag_sources", "UPDATE OF live_generation");
        await RefuseAsync(tables, "rag_recall_chunks", "INSERT");

        string[] changed = [Lines(1)[0].Replace("LEAK", "BREAK", StringComparison.Ordinal), .. Lines(100)[1..]];
        Assert.False(await RunAsync(tables, openAi, Files(Passage("a", "New")), File(changed)));

        var after = await StateAsync(tables);
        Assert.Equal(before.Passages, after.Passages);
        Assert.Equal(before.RecallRows, after.RecallRows);
        Assert.Equal(before.Versions, after.Versions);
        // What we paid for is kept.
        Assert.Equal(before.Cached + 1, after.Cached);
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task ARunThatFails_TakesNoRecallAway()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        Assert.True(await RunAsync(tables, openAi, null, File(Lines(100))));

        openAi.FailsAt = openAi.Calls + 1;
        string[] changed = [Lines(1)[0].Replace("LEAK", "BREAK", StringComparison.Ordinal), .. Lines(99)[1..]];
        Assert.False(await RunAsync(tables, openAi, null, File(changed)));

        Assert.Equal(100, (await StateAsync(tables)).RecallRows.Count);
    }

    [DatabaseAccessTests.DatabaseTheory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task ARunThatLosesItsLock_WritesNothingMore(bool hasQuestions)
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        openAi.Before = async () =>
        {
            openAi.Before = null;
            await using var db = tables.Open();
            // Only the lock of this schema: other tests have their own.
            await db.Database.ExecuteSqlAsync($"""
                SELECT pg_terminate_backend(pid) FROM pg_locks WHERE locktype = 'advisory' AND objsubid = 1
                AND (classid::bigint << 32) + objid::bigint = hashtextextended('kerbscope ingest ' || current_schema(), 0)
                """);
        };

        // By the next step EF Core has a new connection, without the lock. The whole run stops there.
        var error = await Assert.ThrowsAsync<IngestionException>(() => RunAsync(
            tables, openAi, Files(Passage("a")), Recalls(100), questions: hasQuestions ? [Alike(Passage("a"))] : null));

        Assert.Equal("This run lost its lock, so it stopped.", error.Message);

        var state = await StateAsync(tables);
        Assert.Equal((1, 0, 0, 0), (openAi.Calls, state.Passages.Count, state.RecallRows.Count, state.Cached));
        // Only a source that had already begun says that it failed.
        Assert.Equal(hasQuestions ? 0 : 1, state.Runs.Count(run => run.Result == RagRunResult.Failed));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task ADayThatIsStillToCome_DoesNotBlockTheFileThatCorrectsIt()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        Assert.True(await RunAsync(tables, openAi, null, File([.. Lines(99), Line("R/2020/0100", launched: "05/05/2999")])));

        Assert.True(await RunAsync(tables, openAi, null, File(Lines(100))));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task ACharacterThatTheDatabaseRefuses_IsTakenOut()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();

        Assert.True(await RunAsync(tables, new StandIn(), null, File([Line("R/2020/1", defect: "THE\0PUMP\0MAY LEAK")])));

        await using var db = tables.Open();
        Assert.Contains("The pump may leak", (await db.RagRecallChunks.SingleAsync()).Content, StringComparison.Ordinal);
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task ASecondRunAtTheSameTime_DoesNothing()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var (openAi, other, said) = (new StandIn(), new StandIn(), new List<string>());
        openAi.Before = async () => Assert.False(await RunAsync(tables, other, Files(Passage("b")), say: said.Add));

        Assert.True(await RunAsync(tables, openAi, Files(Passage("a"))));

        Assert.Equal("Another run is working, so this one did nothing.", Assert.Single(said));
        Assert.Equal(0, other.Calls);
        // The lock ends with the run.
        Assert.True(await RunAsync(tables, other, Files(Passage("a"))));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task AChangedRecall_ANewModelLine_AndARemovedOne_KeepTheOldWords()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        var lines = Lines(100);
        Assert.True(await RunAsync(tables, openAi, null, File(lines)));
        openAi.Texts.Clear();

        string[] changed =
        [
            lines[0].Replace("THE PUMP MAY LEAK", "THE PUMP MAY BREAK", StringComparison.Ordinal),
            .. lines[1..^1],
            lines[1].Replace("FIESTA", "FOCUS", StringComparison.Ordinal)
        ];
        Assert.True(await RunAsync(tables, openAi, null, File(changed)));

        Assert.Equal(2, openAi.Texts.Count);
        var state = await StateAsync(tables);
        Assert.Equal(99, state.RecallRows.Count);
        var run = state.Runs[^1];
        Assert.Equal((0, 2, 1), (run.Added, run.Changed, run.Removed));
        await using var db = tables.Open();
        Assert.Equal(["FIESTA", "FOCUS"], (await db.RagRecallChunks.AsNoTracking().SingleAsync(row => row.RecallNumber == "R/2020/0002")).Models);
        Assert.Equal(3, state.Versions.Count);
        Assert.Contains(state.Versions, version => version.Contains("R/2020/0001", StringComparison.Ordinal) && version.Contains("The pump may leak", StringComparison.Ordinal));
        Assert.Contains(state.Versions, version => version.Contains("R/2020/0100", StringComparison.Ordinal));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task EveryKindOfRecall_IsKeptWithItsKind()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        string[] lines = [Line("R/2020/1"), Line("RM/2020/1"), Line("RTW/2020/1"), Line("RX/2020/1")];

        Assert.True(await RunAsync(tables, new StandIn(), null, File(lines), least: 1));

        await using var db = tables.Open();
        Assert.Equal(
            [RecallKind.Vehicle, RecallKind.Motorcycle, RecallKind.TyreOrWheel, RecallKind.Other],
            await db.RagRecallChunks.OrderBy(row => row.RecallNumber).Select(row => row.Kind).ToListAsync());
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task ANewModel_StandsBesideTheOldOne_AndTheNextFileIsNotRefused()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a")), Recalls(100)));

        Assert.True(await RunAsync(tables, openAi, Files(Passage("a")), Recalls(100), model: "model-two"));
        Assert.True(await RunAsync(tables, openAi, Files(Passage("a")), Recalls(101), model: "model-two"));

        var state = await StateAsync(tables);
        Assert.Equal(201, state.RecallRows.Count);
        Assert.Equal([1, 2], state.Passages.Select(row => row.Generation));
        Assert.Single(state.Versions);
    }

    public static TheoryData<string, string> WrongFiles => new()
    {
        { "short", "The recall file has only 80 recalls, and the table has 100." },
        { "old", "The recall file is older than the recalls in the table." },
        { "page", "The recall file does not have the columns that we know." },
        { "refused", "The download was refused (403)." }
    };

    [DatabaseAccessTests.DatabaseTheory]
    [MemberData(nameof(WrongFiles))]
    public async Task AWrongFile_ChangesNoRecall_AndThePassagesStillLoad(string file, string problem)
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var openAi = new StandIn();
        Assert.True(await RunAsync(tables, openAi, null, File([.. Lines(99), Line("R/2020/0100", launched: "01/06/2020")])));

        Func<CancellationToken, Task<byte[]>> wrong = file switch
        {
            "short" => File([.. Lines(79), Line("R/2020/0100", launched: "01/06/2020")]),
            "old" => File(Lines(100)),
            "page" => _ => Task.FromResult("<html>Loading</html>"u8.ToArray()),
            _ => _ => throw new HttpRequestException("No", null, HttpStatusCode.Forbidden)
        };
        Assert.False(await RunAsync(tables, openAi, Files(Passage("a")), wrong, least: 50));

        var state = await StateAsync(tables);
        Assert.Equal((100, 1), (state.RecallRows.Count, state.Passages.Count));
        Assert.Equal((RagRunResult.Failed, problem), (state.Runs[^1].Result, state.Runs[^1].Problem));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task TheFirstFile_MustNotBeFarTooShort()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();

        Assert.False(await RunAsync(tables, new StandIn(), null, Recalls(10), least: RagIngestion.LeastRecalls));

        Assert.Empty((await StateAsync(tables)).RecallRows);
    }

    [DatabaseAccessTests.DatabaseTheory]
    [InlineData("short")]
    [InlineData("zero")]
    [InlineData("few")]
    public async Task AnAnswerThatDoesNotFit_IsNotSaved(string answer)
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();

        Assert.False(await RunAsync(tables, new StandIn { Answer = answer }, Files(Passage("a", "One", "Two")), Recalls(100)));

        var state = await StateAsync(tables);
        Assert.Equal((0, 0, 0), (state.Passages.Count, state.RecallRows.Count, state.Cached));
    }

    /// <summary>The whole file has 9,095 recalls with 3,081,264 bytes, as measured on 1 January 2027.</summary>
    [DatabaseAccessTests.DatabaseFact]
    public async Task AFirstLoadOfTheFullSize_StaysUnderTheLimit()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var options = new EmbeddingOptions();
        // A token is about 4 characters.
        using var capped = new CappedEmbeddingGenerator(
            new StandIn { CharactersForAToken = 4 }, AiPrice.For(EmbeddingOptions.Model), options.RunLimitPounds, new LlmOptions().DollarsPerPound);
        var lines = Enumerable.Range(1, 9_095).Select(i => Line($"R/2020/{i:0000}", defect: new string('a', 300))).ToArray();

        Assert.True(await RunAsync(tables, capped, null, File(lines), least: RagIngestion.LeastRecalls));

        Assert.Equal(9_095, (await StateAsync(tables)).RecallRows.Count);
    }

    private static async Task RefuseAsync(RagTablesTests.Tables tables, string table, string change)
    {
        await using var db = tables.Open();
#pragma warning disable EF1002 // The words are this test's own.
        await db.Database.ExecuteSqlRawAsync($"""
            CREATE OR REPLACE FUNCTION refuse() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refused'; END $$;
            CREATE TRIGGER refuse BEFORE {change} ON {table} FOR EACH ROW EXECUTE FUNCTION refuse();
            """);
#pragma warning restore EF1002
    }

    private static Task<bool> RunAsync(
        RagTablesTests.Tables tables,
        IEmbeddingGenerator<string, Embedding<float>> openAi,
        IReadOnlyDictionary<string, string>? passages,
        Func<CancellationToken, Task<byte[]>>? recalls = null,
        string model = Model,
        int least = 1,
        Action<string>? say = null,
        IReadOnlyList<FixedQuestion>? questions = null) =>
        new RagIngestion(tables.Connection, openAi, model, TimeProvider.System, say ?? (_ => { }), least).RunAsync(passages, recalls, questions);

    private static Dictionary<string, string> Files(params string[] texts) =>
        texts.Select((text, place) => (text, place)).ToDictionary(file => $"{file.place}.md", file => file.text, StringComparer.Ordinal);

    private static string Passage(string source, params string[] words) =>
        $"""
        ---
        source_id: {source}
        collection: MotManual
        canonical_url: https://www.gov.uk/
        licence: OGL-3.0
        effective_date: 2026-01-01
        ---

        {string.Join("\n\n", (words.Length == 0 ? ["Words"] : words).Select((text, place) => $"## [{source}.{place}] Title {place}\n\n{text}."))}
        """;

    private static Func<CancellationToken, Task<byte[]>> Recalls(int count) => File(Lines(count));

    private static string[] Lines(int count) => [.. Enumerable.Range(1, count).Select(i => Line($"R/2020/{i:0000}"))];

    private static Func<CancellationToken, Task<byte[]>> File(string[] lines) => _ => Task.FromResult(Encoding.UTF8.GetBytes(
        "Launch Date,Recalls Number,Make,Concern,Defect,Remedy,Vehicle Numbers,Model,Build Start,Build End\n" + string.Join('\n', lines)));

    private static string Line(string number, string launched = "05/05/2020", string defect = "THE PUMP MAY LEAK") =>
        $"{launched},{number},FORD,RISK OF FIRE,{defect},REPLACE THE PUMP,100,FIESTA,,";

    /// <summary>The words that search would find, as the app reads them.</summary>
    private static async Task<List<string>> LiveAsync(RagTablesTests.Tables tables)
    {
        await using var db = tables.Open();
        return await db.RagChunks
            .Join(db.RagSources, chunk => chunk.SourceId, source => source.SourceId, (chunk, source) => new { chunk, source })
            .Where(row => row.chunk.Generation == row.source.LiveGeneration)
            .OrderBy(row => row.chunk.SearchText).Select(row => row.chunk.SearchText).ToListAsync();
    }

    private sealed record State(
        List<(Guid Id, int Generation)> Passages, List<(string Number, DateTimeOffset At)> RecallRows, List<string> Versions, int Cached, List<RagIngestionRunRow> Runs);

    private static async Task<State> StateAsync(RagTablesTests.Tables tables)
    {
        await using var db = tables.Open();
        return new State(
            [.. (await db.RagChunks.OrderBy(row => row.Generation).ThenBy(row => row.ChunkId).Select(row => new { row.ChunkId, row.Generation }).ToListAsync())
                .Select(row => (row.ChunkId, row.Generation))],
            [.. (await db.RagRecallChunks.OrderBy(row => row.RecallNumber).Select(row => new { row.RecallNumber, row.IngestedAt }).ToListAsync())
                .Select(row => (row.RecallNumber, row.IngestedAt))],
            await db.RagDocumentVersions.Select(row => row.Content).ToListAsync(),
            await db.RagEmbeddings.CountAsync(),
            await db.RagIngestionRuns.AsNoTracking().OrderBy(row => row.StartedAt).ThenBy(row => row.RunId).ToListAsync());
    }

    /// <summary>Gives each text a vector of its own, and counts what it was asked for.</summary>
    private sealed class StandIn : IEmbeddingGenerator<string, Embedding<float>>
    {
        public int Calls { get; private set; }
        public List<string> Texts { get; } = [];
        public int? FailsAt { get; set; }
        public Func<Task>? Before { get; set; }
        public string? Answer { get; init; }
        public int CharactersForAToken { get; init; } = 1;

        public async Task<GeneratedEmbeddings<Embedding<float>>> GenerateAsync(
            IEnumerable<string> values, EmbeddingGenerationOptions? options = null, CancellationToken cancellationToken = default)
        {
            var texts = values.ToList();
            Calls++;
            if (Before is not null) await Before();
            if (Calls == FailsAt) throw new HttpRequestException("Incorrect API key provided: sk-made-up");
            Texts.AddRange(texts);
            var vectors = texts.Skip(Answer == "few" ? 1 : 0).Select(text =>
            {
                var numbers = new float[Answer == "short" ? 3 : RagTables.Numbers];
                if (Answer != "zero") numbers[text.Length % numbers.Length] = 1f;
                return new Embedding<float>(numbers);
            });
            return new(vectors) { Usage = new() { InputTokenCount = texts.Sum(text => text.Length) / CharactersForAToken } };
        }

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}
