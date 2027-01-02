using System.Data.Common;
using System.Text;
using Kerbscope.Core.Models;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Persistence;
using Kerbscope.Infrastructure.Rag;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging.Abstractions;

namespace Kerbscope.UnitTests;

/// <summary>The job stores DVSA's recall file, and the server reads it for the recall card (#698).</summary>
public sealed class RecallCardTests
{
    private static readonly DateTimeOffset Morning = new(2027, 1, 2, 9, 0, 0, TimeSpan.Zero);
    private static readonly DvlaVehicleRecord Fiesta = new("YP17 KRI", "FORD", "FIESTA ZETEC", 2017, "", "", null, null, "", "", "", "");

    [DatabaseAccessTests.DatabaseFact]
    public async Task TheCardHasWhatTheJobStored_WithTheDayOfTheDownload()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var commands = new Commands();
        using var server = new LoadedRecallFile(tables.Connection, NullLogger<LoadedRecallFile>.Instance, commands);

        // No job has run yet.
        Assert.True(await server.RefreshAsync(CancellationToken.None));
        Assert.Equal(ModelRecallsStatus.Unavailable, server.Find(Fiesta).Status);

        Assert.True(await LoadAsync(tables, Lines(20), Morning));
        Assert.True(await server.RefreshAsync(CancellationToken.None));
        AssertCard(server, 20, new DateOnly(2027, 1, 2));

        // The same file a day later: the day changes, and the 8 MB are not read again.
        Assert.True(await LoadAsync(tables, Lines(20), Morning.AddDays(1)));
        commands.Texts.Clear();
        Assert.True(await server.RefreshAsync(CancellationToken.None));
        AssertCard(server, 20, new DateOnly(2027, 1, 3));
        Assert.DoesNotMatch(@"\bcontent\b", Assert.Single(commands.Texts));

        Assert.True(await LoadAsync(tables, Lines(21), Morning.AddDays(2)));
        Assert.True(await server.RefreshAsync(CancellationToken.None));
        AssertCard(server, 21, new DateOnly(2027, 1, 4));
        Assert.Equal(["Added 1", "Unchanged 0", "Changed 1"], await RunsAsync(tables));
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task WhatTheServerCannotRead_LeavesTheLastCopy()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var commands = new Commands();
        using var server = new LoadedRecallFile(tables.Connection, NullLogger<LoadedRecallFile>.Instance, commands);
        Assert.True(await LoadAsync(tables, Lines(20), Morning));
        Assert.True(await server.RefreshAsync(CancellationToken.None));

        // A file that is not DVSA's is an answer, and the server does not read it again and again.
        await using (var db = tables.Open())
        {
            await db.RecallFiles.ExecuteUpdateAsync(set => set
                .SetProperty(row => row.Content, Encoding.UTF8.GetBytes("<html>Sorry</html>"))
                .SetProperty(row => row.ContentHash, "other")
                .SetProperty(row => row.DownloadedOn, new DateOnly(2027, 1, 5)));
        }

        Assert.True(await server.RefreshAsync(CancellationToken.None));
        commands.Texts.Clear();
        Assert.True(await server.RefreshAsync(CancellationToken.None));
        Assert.Single(commands.Texts);
        AssertCard(server, 20, new DateOnly(2027, 1, 2));

        // And a database that fails is asked again soon.
        await using (var db = tables.Open())
        {
            await db.Database.ExecuteSqlAsync($"ALTER TABLE recall_files RENAME TO gone");
        }

        Assert.False(await server.RefreshAsync(CancellationToken.None));
        AssertCard(server, 20, new DateOnly(2027, 1, 2));
    }

    [Theory]
    [InlineData("Host=127.0.0.1;Port=1;Timeout=2", false)]
    [InlineData("", true)]
    [InlineData(null, true)]
    public async Task WithoutAnyCopy_TheCardSaysThatItCannotCheck(string? connection, bool isAnswered)
    {
        using var server = new LoadedRecallFile(connection, NullLogger<LoadedRecallFile>.Instance);

        Assert.Equal(isAnswered, await server.RefreshAsync(CancellationToken.None));

        Assert.Equal(ModelRecallsStatus.Unavailable, server.Find(Fiesta).Status);
    }

    /// <summary>At 23:30 in London's summer, the day in UTC is the one before.</summary>
    [DatabaseAccessTests.DatabaseFact]
    public async Task TheDayIsTheUkDay()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();

        Assert.True(await LoadAsync(tables, Lines(20), new DateTimeOffset(2027, 7, 1, 23, 30, 0, TimeSpan.Zero)));

        Assert.Equal(new DateOnly(2027, 7, 2), (await StoredAsync(tables)).DownloadedOn);
    }

    [DatabaseAccessTests.DatabaseTheory]
    [InlineData("other columns", "The recall file does not have the columns that we know.")]
    [InlineData("cut off", "The recall file has only 17 lines for the card, and the last one had 20.")]
    [InlineData("too short", "The recall file has only 21 lines for the card, and the last one had 20.")]
    [InlineData("old", "The recall file was downloaded before the one in the table.")]
    [InlineData("to come", "The day of the download is still to come.")]
    [InlineData("refused", "The download was refused (403).")]
    public async Task AWrongFile_DoesNotReplaceTheLastOne(string what, string problem)
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        Assert.True(await LoadAsync(tables, Lines(20), Morning));
        var before = await StoredAsync(tables);

        var isDone = what switch
        {
            "other columns" => await LoadAsync(tables, "not,a,recall,file\n"u8.ToArray(), Morning),
            "cut off" => await LoadAsync(tables, Lines(17), Morning),
            "too short" => await LoadAsync(tables, Lines(21), Morning, least: RecallCardFile.Least),
            "old" => await LoadAsync(tables, Lines(21), Morning, new DateOnly(2027, 1, 1)),
            "to come" => await LoadAsync(tables, Lines(21), Morning, new DateOnly(2027, 1, 3)),
            _ => await LoadAsync(tables, null, Morning)
        };

        Assert.False(isDone);
        var after = await StoredAsync(tables);
        Assert.Equal((before.ContentHash, before.DownloadedOn, before.LineCount), (after.ContentHash, after.DownloadedOn, after.LineCount));
        await using var db = tables.Open();
        Assert.Equal(problem, (await db.RagIngestionRuns.OrderBy(run => run.StartedAt).ThenBy(run => run.RunId).LastAsync()).Problem);
    }

    [DatabaseAccessTests.DatabaseFact]
    public async Task AFileThatAPersonDownloaded_KeepsItsOwnDay()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();

        Assert.True(await LoadAsync(tables, Lines(20), Morning, new DateOnly(2026, 12, 28)));

        Assert.Equal(new DateOnly(2026, 12, 28), (await StoredAsync(tables)).DownloadedOn);
    }

    /// <summary>The search needs vectors and the card does not. The search also changes a byte that PostgreSQL's text refuses.</summary>
    [DatabaseAccessTests.DatabaseFact]
    public async Task WhenOpenAiFails_TheCardStillGetsItsFile_AsItCame()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        var file = Lines(20);
        file[^1] = 0;
        var asItCame = file.ToArray();
        using var openAi = new Broken();

        Assert.False(await new RagIngestion(tables.Connection, openAi, "model", TimeProvider.System, _ => { }, leastRecalls: 1)
            .RunAsync(null, _ => Task.FromResult(file), card: new RecallCardFile(_ => Task.FromResult(file), LeastLines: 1)));

        Assert.NotEqual(asItCame, file);
        Assert.Equal(asItCame, (await StoredAsync(tables)).Content);
        Assert.Equal(1, openAi.Calls);
    }

    /// <summary>The search pays for each new text, and the day shows that this may be the wrong file.</summary>
    [DatabaseAccessTests.DatabaseFact]
    public async Task ACopyThatTheCardRefuses_IsNotPaidForByTheSearch()
    {
        await using var tables = await RagTablesTests.Tables.MakeAsync();
        using var openAi = new Broken();

        Assert.False(await new RagIngestion(tables.Connection, openAi, "model", new Clock(Morning), _ => { }, leastRecalls: 1)
            .RunAsync(null, _ => Task.FromResult(Lines(20)), card: new RecallCardFile(_ => Task.FromResult(Lines(20)), new DateOnly(2027, 1, 3), LeastLines: 1)));

        Assert.Equal(0, openAi.Calls);
    }

    private static void AssertCard(LoadedRecallFile server, int recalls, DateOnly day)
    {
        var card = server.Find(Fiesta);
        Assert.Equal((ModelRecallsStatus.Ready, recalls, day), (card.Status, card.Items!.Count, card.ReadOn));
    }

    private static async Task<bool> LoadAsync(
        RagTablesTests.Tables tables, byte[]? file, DateTimeOffset now, DateOnly? downloadedOn = null, int least = 1) =>
        await new RagIngestion(tables.Connection, null, "model", new Clock(now), _ => { }).RunAsync(null, null, card: new RecallCardFile(
            _ => file is null
                ? throw new HttpRequestException("No", null, System.Net.HttpStatusCode.Forbidden)
                : Task.FromResult(file),
            downloadedOn,
            least));

    private static async Task<RecallFileRow> StoredAsync(RagTablesTests.Tables tables)
    {
        await using var db = tables.Open();
        return await db.RecallFiles.AsNoTracking().SingleAsync();
    }

    private static async Task<List<string>> RunsAsync(RagTablesTests.Tables tables)
    {
        await using var db = tables.Open();
        var runs = await db.RagIngestionRuns.AsNoTracking().OrderBy(run => run.StartedAt).ToListAsync();
        Assert.All(runs, run => Assert.Equal(RagIngestion.RecallCardSource, run.SourceId));
        Assert.Equal([RagRunResult.Published, RagRunResult.Unchanged, RagRunResult.Published], runs.Select(run => run.Result));
        return [.. runs.Select(run => run.Added > 0 ? $"Added {run.Added}" : run.Changed > 0 ? $"Changed {run.Changed}" : "Unchanged 0")];
    }

    private static byte[] Lines(int count) => Encoding.UTF8.GetBytes(
        "Launch Date,Recalls Number,Make,Concern,Defect,Remedy,Vehicle Numbers,Model,Build Start,Build End\n" +
        string.Concat(Enumerable.Range(1, count).Select(i => $"05/05/2018,R/2018/{i:000},FORD,Concern,Defect,Remedy,100,FIESTA,01/01/2017,31/12/2017\n")));

    private sealed class Clock(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private sealed class Commands : DbCommandInterceptor
    {
        public List<string> Texts { get; } = [];

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
        {
            Texts.Add(command.CommandText);
            return ValueTask.FromResult(result);
        }
    }

    private sealed class Broken : IEmbeddingGenerator<string, Embedding<float>>
    {
        public int Calls { get; private set; }

        public Task<GeneratedEmbeddings<Embedding<float>>> GenerateAsync(
            IEnumerable<string> values, EmbeddingGenerationOptions? options = null, CancellationToken cancellationToken = default)
        {
            Calls++;
            throw new HttpRequestException("No answer");
        }

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}
