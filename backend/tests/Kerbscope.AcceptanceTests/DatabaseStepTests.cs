using System.Diagnostics;
using System.Net;
using System.Text.RegularExpressions;
using Kerbscope.Api;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Infrastructure.Persistence;
using Kerbscope.Infrastructure.Rag;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace Kerbscope.AcceptanceTests;

/// <summary>The tables are made by "Kerbscope.Api migrate", so the app's own role only reads and changes rows (#256).</summary>
public sealed partial class DatabaseStepTests
{
    private const string Marker = "made-up-marker-9c1d";

    // Nothing listens on port 1.
    private const string Unreachable = $"Host=127.0.0.1;Port=1;Database=kerbscope;Username=kerbscope;Password={Marker};Timeout=2";

    private static string? Database => Environment.GetEnvironmentVariable("KERBSCOPE_TEST_DATABASE");

    /// <summary>Needs a real database, with a user who can make schemas and roles.</summary>
    internal sealed class DatabaseFactAttribute : FactAttribute
    {
        public DatabaseFactAttribute()
        {
            // On GitHub a skip would hide them, so there they run, and fail without a database.
            if (string.IsNullOrEmpty(Database) && Environment.GetEnvironmentVariable("GITHUB_ACTIONS") != "true")
            {
                Skip = "Set KERBSCOPE_TEST_DATABASE to a PostgreSQL database.";
            }
        }
    }

    /// <summary>Runs the real program, as a release does.</summary>
    private static Task<(int Code, string Output)> MigrateAsync(string connectionString) =>
        RunProgramAsync(connectionString, "migrate");

    private static Task<(int Code, string Output)> RunProgramAsync(string connectionString, params string[] args) =>
        RunAsync(
            AppContext.BaseDirectory,
            [Path.Combine(AppContext.BaseDirectory, "Kerbscope.Api.dll"), .. args],
            connectionString,
            TimeSpan.FromSeconds(60));

    private static async Task<(int Code, string Output)> RunAsync(
        string folder, IEnumerable<string> arguments, string connectionString, TimeSpan most)
    {
        var start = new ProcessStartInfo("dotnet", arguments)
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            WorkingDirectory = folder
        };
        // This computer's keys and database must not reach the program.
        foreach (var name in start.Environment.Keys
                     .Where(name => SettingName().IsMatch(name))
                     .ToList())
        {
            start.Environment.Remove(name);
        }

        start.Environment["ASPNETCORE_ENVIRONMENT"] = "Production";
        start.Environment["ConnectionStrings__kerbscope"] = connectionString;
        // A build server left running would hold the output open.
        start.Environment["MSBUILDDISABLENODEREUSE"] = "1";
        start.Environment["UseSharedCompilation"] = "false";

        using var process = Process.Start(start)!;
        var output = process.StandardOutput.ReadToEndAsync();
        var errors = process.StandardError.ReadToEndAsync();
        using var limit = new CancellationTokenSource(most);
        try
        {
            await process.WaitForExitAsync(limit.Token);
        }
        catch (OperationCanceledException)
        {
            process.Kill(entireProcessTree: true);
            Assert.Fail("The command did not end.");
        }

        return (process.ExitCode, await output + await errors);
    }

    private static string RepositoryRoot()
    {
        var folder = new DirectoryInfo(AppContext.BaseDirectory);
        while (!File.Exists(Path.Combine(folder.FullName, "docs", "DATABASE.md")))
        {
            folder = folder.Parent!;
        }

        return folder.FullName;
    }

    /// <summary>The live website, on one database.</summary>
    private static WebApplicationFactory<Program> Live(string connectionString, string environment = "Production") =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder => MadeUpCarsTests.AsLive(builder)
            .UseEnvironment(environment)
            .UseSetting("Llm:ApiKey", string.Empty)
            .UseSetting("ConnectionStrings:kerbscope", connectionString));

    [Theory]
    [InlineData("")]
    [InlineData(Unreachable)]
    [InlineData($"Host=127.0.0.1;Password=x;{Marker}=1")]
    public async Task TheCommandThatCannotPrepareTheDatabase_EndsWith1_AndShowsNoPassword(string connectionString)
    {
        var (code, output) = await MigrateAsync(connectionString);

        Assert.Equal(1, code);
        Assert.Contains("could not prepare the database", output, StringComparison.Ordinal);
        Assert.DoesNotContain(Marker, output, StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData(Unreachable)]
    // A name that can never exist, as when a host's name cannot be looked up.
    [InlineData("Host=database.invalid;Database=kerbscope;Username=kerbscope;Password=x;Timeout=2")]
    public async Task ALiveServerThatCannotReachTheDatabase_StillStarts(string connectionString)
    {
        // A car check needs no database, and a paid call without one is refused.
        await using var server = Live(connectionString);
        using var client = server.CreateClient();

        using var health = await client.GetAsync("/health/live");

        Assert.True(health.IsSuccessStatusCode);
    }

    [Theory]
    [InlineData("Migrate")]
    [InlineData("migrate", "--verbose")]
    [InlineData("--migrate")]
    [InlineData("serve")]
    [InlineData("Ingest")]
    [InlineData("--ingest")]
    [InlineData("ingest", "--only", "recalls")]
    [InlineData("ingest", "--recalls-file")]
    [InlineData("ingest", "--recalls-file", "", "--downloaded-on", "2027-01-01")]
    [InlineData("ingest", "--recalls-file", "RecallsFile.csv")]
    [InlineData("ingest", "--recalls-file", "RecallsFile.csv", "--downloaded-on", "1 January")]
    [InlineData("migrate", "ingest")]
    public async Task AnUnknownArgument_EndsWith2_AndNoServerStarts(params string[] args)
    {
        var (code, output) = await RunProgramAsync(Unreachable, args);

        Assert.Equal(2, code);
        Assert.Contains("The commands are \"migrate\"", output, StringComparison.Ordinal);
    }

    /// <summary>Without a key nothing is sent, so this costs nothing.</summary>
    [Theory]
    [InlineData("", "Set ConnectionStrings__kerbscope")]
    [InlineData(Unreachable, "Set Embeddings__ApiKey")]
    public async Task TheJobWithoutItsSettings_EndsWith1_AndNamesTheSetting(string connectionString, string problem)
    {
        var (code, output) = await RunProgramAsync(connectionString, "ingest", "--only", "passages");

        Assert.Equal(1, code);
        Assert.Contains(problem, output, StringComparison.Ordinal);
        Assert.DoesNotContain(Marker, output, StringComparison.OrdinalIgnoreCase);
    }

    [DatabaseFact]
    public void ALiveServer_DoesNotStart_WithAWrongPassword_OrADatabaseThatDoesNotExist()
    {
        var wrongPassword = new NpgsqlConnectionStringBuilder(Database!) { Password = Marker, Pooling = false };
        var noDatabase = new NpgsqlConnectionStringBuilder(Database!) { Database = "kerbscope_no_such_database", Pooling = false };
        foreach (var (connection, state) in (ValueTuple<NpgsqlConnectionStringBuilder, string>[])
                 [(wrongPassword, "28P01"), (noDatabase, "3D000")])
        {
            using var server = Live(connection.ConnectionString);

            var error = Assert.Throws<InvalidOperationException>(() => server.CreateClient());

            Assert.Contains(state, error.Message, StringComparison.Ordinal);
            Assert.DoesNotContain(Marker, error.ToString(), StringComparison.Ordinal);
        }
    }

    [DatabaseFact]
    public async Task TheCommandMakesTheTables_AndIsSafeToRunAgain_AndByTwoAtOnce()
    {
        await using var schema = await Schema.MakeAsync();

        var both = await Task.WhenAll(MigrateAsync(schema.Owner), MigrateAsync(schema.Owner));
        var again = await MigrateAsync(schema.Owner);

        Assert.All([both[0], both[1], again], run => Assert.True(run.Code == 0, run.Output));
        Assert.Contains("_InitialCreate.", both[0].Output + both[1].Output, StringComparison.Ordinal);
        Assert.DoesNotContain("Applying", again.Output, StringComparison.Ordinal);
        Assert.EndsWith("Kerbscope's tables are ready.", again.Output.TrimEnd(), StringComparison.Ordinal);
        Assert.Equal(
            "__EFMigrationsHistory,ai_spend_days,answer_rating_days,answer_ratings,rag_chunks,rag_document_versions,rag_embedding_cache," +
            "rag_ingestion_runs,rag_recall_chunks,rag_sources,recall_files,vehicle_case_files,vehicle_case_runs",
            await schema.ReadAsync($"SELECT string_agg(tablename, ',' ORDER BY tablename COLLATE \"C\") FROM pg_tables WHERE schemaname = '{schema.Name}'"));
    }

    [DatabaseFact]
    public async Task TheCommandNeedsOnlyOneConnection()
    {
        await using var schema = await Schema.MakeAsync();

        var (code, output) = await MigrateAsync(schema.Owner + ";Maximum Pool Size=1;Timeout=5");

        Assert.True(code == 0, output);
    }

    /// <summary>The lock of another run, which lets go when the connection that is returned is closed.</summary>
    private static async Task<NpgsqlConnection> HoldMigrateLockAsync(Schema schema)
    {
        var other = new NpgsqlConnection(new NpgsqlConnectionStringBuilder(schema.Owner) { Pooling = false }.ConnectionString);
        await other.OpenAsync();
        await using var take = new NpgsqlCommand(
            "SELECT pg_advisory_lock(hashtextextended('kerbscope migrate ' || current_schema(), 0))", other);
        await take.ExecuteNonQueryAsync();
        return other;
    }

    /// <summary>A run that must wait is not stopped by the time limit of an ordinary command.</summary>
    [DatabaseFact]
    public async Task ASecondRun_WaitsLongerThanAnOrdinaryCommand()
    {
        await using var schema = await Schema.MakeAsync();
        await using var other = await HoldMigrateLockAsync(schema);

        var running = MigrateAsync(schema.Owner + ";Command Timeout=1");
        await Task.Delay(TimeSpan.FromSeconds(5));
        await other.CloseAsync();
        var (code, output) = await running;

        Assert.True(code == 0, output);
    }

    [DatabaseFact]
    public async Task ARunThatNeverGetsItsTurn_SaysSo_AndChangesNothing()
    {
        await using var schema = await Schema.MakeAsync();
        await using var other = await HoldMigrateLockAsync(schema);

        var error = await Assert.ThrowsAsync<NpgsqlException>(
            () => DatabaseSchema.MigrateAsync(schema.Owner, longestWait: TimeSpan.FromSeconds(1)));

        Assert.StartsWith("Another run of migrate did not end in time.", error.Message, StringComparison.Ordinal);
        Assert.Equal("0", await schema.ReadAsync($"SELECT count(*) FROM pg_tables WHERE schemaname = '{schema.Name}'"));
    }

    /// <summary>The tables as the app made them before there was a command, with a row in each.</summary>
    private const string EarlierDatabase = """
        CREATE TABLE ai_spend_days (
            day DATE PRIMARY KEY, spent_pounds NUMERIC(14, 8) NOT NULL, held_pounds NUMERIC(14, 8) NOT NULL);
        CREATE TABLE answer_ratings (
            id UUID PRIMARY KEY, topic TEXT NOT NULL, fact_ids TEXT[] NOT NULL, is_helpful BOOLEAN NOT NULL,
            reasons TEXT[] NOT NULL, rated_on DATE NOT NULL);
        CREATE TABLE answer_rating_days (day DATE PRIMARY KEY, new_ratings INTEGER NOT NULL);
        CREATE TABLE vehicle_case_files (
            case_id UUID NOT NULL, owner_id TEXT NOT NULL, registration_number TEXT NOT NULL,
            vehicle_source TEXT NULL, mot_source TEXT NULL, latest_vehicle_json TEXT NULL,
            latest_verification_json TEXT NULL, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL,
            PRIMARY KEY (owner_id, registration_number));
        CREATE TABLE vehicle_case_runs (
            run_id UUID PRIMARY KEY, owner_id TEXT NOT NULL, registration_number TEXT NOT NULL,
            agent_id TEXT NOT NULL, agent_name TEXT NOT NULL, intent TEXT NOT NULL, reason_code TEXT NOT NULL,
            status TEXT NOT NULL, user_message TEXT NOT NULL, summary TEXT NOT NULL,
            requires_human_approval BOOLEAN NOT NULL, draft_letter TEXT NULL, created_at TIMESTAMPTZ NOT NULL,
            FOREIGN KEY (owner_id, registration_number)
                REFERENCES vehicle_case_files (owner_id, registration_number) ON DELETE CASCADE);
        CREATE INDEX ix_vehicle_case_runs_owner_reg_created
            ON vehicle_case_runs (owner_id, registration_number, created_at ASC);
        INSERT INTO ai_spend_days VALUES ('2026-12-01', 0.5, 0.01);
        INSERT INTO answer_ratings VALUES (gen_random_uuid(), 'topic', '{a}', true, '{}', '2026-12-01');
        INSERT INTO answer_rating_days VALUES ('2026-12-01', 1);
        INSERT INTO vehicle_case_files VALUES (
            gen_random_uuid(), 'owner', 'AA19AAA', NULL, NULL, '{}', '{}', now(), now());
        INSERT INTO vehicle_case_runs VALUES (
            gen_random_uuid(), 'owner', 'AA19AAA', 'a', 'A', 'i', 'r', 's', 'm', 's', false, NULL, now());
        """;

    private const string EveryRow = """
        SELECT concat_ws('|',
            (SELECT string_agg(t::text, ';') FROM ai_spend_days t),
            (SELECT string_agg(t::text, ';') FROM answer_ratings t),
            (SELECT string_agg(t::text, ';') FROM answer_rating_days t),
            (SELECT string_agg(t::text, ';') FROM (SELECT case_id, owner_id, registration_number, vehicle_source,
                mot_source, latest_vehicle_json, latest_verification_json, created_at, updated_at
                FROM vehicle_case_files) t),
            (SELECT string_agg(t::text, ';') FROM (SELECT run_id, owner_id, registration_number, agent_id, agent_name,
                intent, reason_code, status, user_message, summary, requires_human_approval, draft_letter, created_at
                FROM vehicle_case_runs) t));
        """;

    [DatabaseFact]
    public async Task ADatabaseInUse_KeepsEveryRow()
    {
        await using var schema = await Schema.MakeAsync();
        await schema.RunAsync(EarlierDatabase);
        var before = await schema.ReadAsync(EveryRow);

        var first = await MigrateAsync(schema.Owner);
        var second = await MigrateAsync(schema.Owner);

        Assert.Equal((0, 0), (first.Code, second.Code));
        Assert.Equal(before, await schema.ReadAsync(EveryRow));
        await using var server = Live(schema.Owner);
        using var client = server.CreateClient();
    }

    /// <summary>What the last release saved has no colour, no shape, no answer and no conversation (#584).</summary>
    [DatabaseFact]
    public async Task WhatTheLastReleaseSaved_StillOpens_AndTheLastReleaseCanStillSave()
    {
        await using var schema = await Schema.MakeAsync();
        await using (var db = new KerbscopeDbContext(KerbscopeDb.Options(schema.Owner)))
        {
            await db.Database.MigrateAsync("20261230225153_AddSavedCarColumns");
        }

        // As the last release writes them: it knows none of the new columns.
        static string Rows(string plate) => $"""
            INSERT INTO vehicle_case_files (case_id, owner_id, registration_number, vehicle_source, mot_source,
                make, model, mot_expiry_date, checked_on, created_at, updated_at)
            VALUES (gen_random_uuid(), 'owner', '{plate}', 'mock', 'mock', 'FORD', 'FIESTA', '2027-03-13', '2026-12-30', now(), now());
            INSERT INTO vehicle_case_runs VALUES (
                gen_random_uuid(), 'owner', '{plate}', 'a', 'A', 'i', 'r', 's', 'm', 's', false, NULL, now());
            """;
        await schema.RunAsync(Rows("AA19AAA"));
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        await schema.RunAsync(Rows("BB19BBI"));

        await using var store = new PostgresVehicleCaseMemoryStore(schema.Owner);
        Assert.Equal(2, (await store.ListSavedAsync("owner")).Cars.Count);
        foreach (var plate in (string[])["AA19AAA", "BB19BBI"])
        {
            var car = (await store.GetCaseAsync("owner", plate))!;
            Assert.Equal(("FORD", new DateOnly(2026, 12, 30), 1), (car.Make, car.CheckedOn, car.RunCount));
            Assert.Equal((null, null, null), (car.Colour, car.BodyArchetype, car.ShortAnswer));
            Assert.Null(Assert.Single(car.Runs).ConversationId);
        }

        // An answer with no conversation is in none, so it takes no room from the new ones.
        await using var full = new PostgresVehicleCaseMemoryStore(schema.Owner) { Limits = new SavedLimits { Conversations = 1 } };
        var run = new VehicleCaseRunRecord(
            Guid.NewGuid(), "owner", "", "a", "A", "i", "r", "s", "m", "s", false, null, DateTimeOffset.UtcNow);
        Assert.Equal(SaveConversationResult.Saved, await full.SaveConversationAsync(Guid.NewGuid(), [run]));
    }

    [DatabaseFact]
    public async Task WithTheRightsInTheDocs_EveryStoreWorks_AndTheRoleCanDoNothingElse()
    {
        await using var schema = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        var app = await schema.MakeAppRoleAsync();

        await using var server = Live(app);
        using var client = server.CreateClient();
        var ratings = server.Services.GetRequiredService<IAnswerRatingStore>();
        var cases = server.Services.GetRequiredService<IVehicleCaseMemoryStore>();
        // The live server has no AI key here, so it has no spend store of its own.
        await using var spend = new PostgresAiSpendStore(app);

        var day = new DateOnly(2026, 12, 1);
        Assert.True(await spend.TryHoldAsync(day, 0.03m, 1m));
        Assert.Equal(new AiSpend(0.01m, 0m), await spend.SettleAsync(day, 0.03m, 0.01m));
        Assert.Equal(new AiSpend(0.01m, 0m), await spend.ReadAsync(day));

        var rating = new AnswerRating(Guid.NewGuid(), "topic", ["fact"], true, [], day);
        Assert.True(await ratings.TrySaveAsync(rating, 1));
        Assert.True(await ratings.TrySaveAsync(rating with { IsHelpful = false }, 1));
        Assert.Single(await ratings.ReadAllAsync());
        await ratings.DeleteUpToAsync(day);
        Assert.Empty(await ratings.ReadAllAsync());

        var car = new SavedCar("AA19 AAA", "mock", "mock", "FORD", null, null, new DateOnly(2026, 12, 1), "BLUE", "hatchback", new ShortAnswer("items", 2));
        await cases.SaveCarAsync("owner", car);
        Assert.True((await cases.SaveCarAsync("owner", car, keepSavedCheck: true)).KeptEarlier);
        var run = new VehicleCaseRunRecord(
            Guid.NewGuid(), "owner", "AA19 AAA", "a", "A", "i", "r", "s", "m", "s", false, null, DateTimeOffset.UtcNow);
        await cases.SaveConversationAsync(Guid.NewGuid(), [run]);
        await cases.SaveConversationAsync(Guid.NewGuid(), [run]);
        Assert.Single((await cases.GetCaseAsync("owner", "AA19 AAA"))!.Runs);
        Assert.Single((await cases.ListSavedAsync("owner")).Cars);
        // The runs go with their car by the foreign key.
        await cases.DeleteCarAsync("owner", "AA19 AAA");
        Assert.Equal("0", await schema.ReadAsync("SELECT (SELECT count(*) FROM vehicle_case_files) + (SELECT count(*) FROM vehicle_case_runs)"));
        await cases.SaveConversationAsync(Guid.NewGuid(), [run]);
        var conversation = Guid.NewGuid();
        await cases.SaveConversationAsync(conversation, [run with { RunId = Guid.NewGuid() }]);
        await cases.DeleteConversationAsync("owner", conversation);
        Assert.Equal("1", await schema.ReadAsync("SELECT count(*) FROM vehicle_case_runs"));
        await cases.DeleteAllAsync("owner");
        Assert.Equal("0", await schema.ReadAsync("SELECT (SELECT count(*) FROM vehicle_case_files) + (SELECT count(*) FROM vehicle_case_runs)"));

        foreach (var forbidden in (string[])
                 [
                     "CREATE TABLE anything (id int)",
                     "ALTER TABLE ai_spend_days ADD COLUMN anything int",
                     "DROP TABLE answer_ratings",
                     "TRUNCATE ai_spend_days",
                     "DELETE FROM ai_spend_days",
                     "TRUNCATE vehicle_case_runs",
                     "UPDATE vehicle_case_runs SET status = 'x'",
                     "DELETE FROM \"__EFMigrationsHistory\"",
                     // Only the ingestion job writes what the search reads (#669).
                     "UPDATE rag_sources SET live_generation = 1",
                     "DELETE FROM rag_chunks",
                     "DELETE FROM rag_recall_chunks",
                     "SELECT FROM rag_document_versions",
                     "SELECT FROM rag_embedding_cache",
                     "SELECT FROM rag_ingestion_runs",
                     "UPDATE recall_files SET downloaded_on = now()"
                 ])
        {
            var error = await Assert.ThrowsAsync<PostgresException>(() => Schema.RunAsync(app, forbidden));
            Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, error.SqlState);
        }
    }

    /// <summary>The whole job with our real passages, its own login and a file of recalls. OpenAI is a stand-in.</summary>
    [DatabaseFact]
    public async Task WithTheRightsInTheDocs_TheJobFillsTheTables_AndASecondRunCallsNobody()
    {
        await using var schema = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        var settings = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:kerbscope"] = await schema.MakeRoleAsync("ingestion"),
            ["Embeddings:ApiKey"] = "made-up"
        }).Build();
        var file = Path.Combine(Path.GetTempPath(), $"recalls-{Guid.NewGuid():N}.csv");
        using var service = new StandInForOpenAi();
        using var toOpenAi = new HttpClient(service);
        try
        {
            await WriteAsync("LEAK", 10_001);
            Assert.Equal(0, await IngestAsync());
            Assert.Empty(FixedQuestion.Read(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed")).Select(one => one.Question).Except(service.Texts));
            var calls = service.Calls;
            Assert.Equal("20", await schema.ReadAsync("SELECT count(*) FROM rag_chunks c JOIN rag_sources s ON s.source_id = c.source_id AND s.live_generation = c.generation"));
            Assert.Equal("10001", await schema.ReadAsync("SELECT count(*) FROM rag_recall_chunks"));
            Assert.Equal("10001 2027-01-01", await schema.ReadAsync("SELECT concat(line_count, ' ', downloaded_on) FROM recall_files"));

            Assert.Equal(0, await IngestAsync());
            Assert.Equal(calls, service.Calls);

            // Other words for every recall, and one recall less.
            await WriteAsync("BREAK", 10_000);
            Assert.Equal(0, await IngestAsync());
            Assert.Equal("10000", await schema.ReadAsync("SELECT count(*) FROM rag_recall_chunks WHERE content LIKE '%break%'"));
            Assert.Equal("10001", await schema.ReadAsync("SELECT count(*) FROM rag_document_versions WHERE content LIKE '%leak%' AND source_id = 'dvsa-recalls'"));
        }
        finally
        {
            File.Delete(file);
        }

        Task<int> IngestAsync() => IngestStep.RunAsync(
            IngestStep.Read(["ingest", "--recalls-file", file, "--downloaded-on", "2027-01-01"])!, settings, Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"), toOpenAi);

        Task WriteAsync(string fault, int count) => File.WriteAllLinesAsync(file, RecallLines(fault, count));
    }

    /// <summary>It costs nothing, so it can run before the owner approves a run that does (#698).</summary>
    [DatabaseFact]
    public async Task TheRecallCardAlone_NeedsNoKey_AndHasOneDownload()
    {
        await using var schema = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        var settings = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:kerbscope"] = await schema.MakeRoleAsync("ingestion")
        }).Build();
        using var service = new StandInForOpenAi();
        using var toOpenAi = new HttpClient(service);
        var dvsa = new StandInForDvsa();
        using var toDvsa = new HttpClient(dvsa);

        // DVSA refuses, so the command fails and says so.
        Assert.Equal(1, await LoadAsync());
        Assert.Equal((1, 0), (dvsa.Calls, service.Calls));
        Assert.Equal("dvsa-recalls-card: The download was refused (403).",
            await schema.ReadAsync("SELECT string_agg(source_id || ': ' || problem, ',') FROM rag_ingestion_runs"));

        dvsa.File = RecallLines("LEAK", 10_001);
        Assert.Equal(0, await LoadAsync());
        Assert.Equal((2, 0), (dvsa.Calls, service.Calls));
        Assert.Equal("10001", await schema.ReadAsync("SELECT line_count FROM recall_files"));
        Assert.Equal("0", await schema.ReadAsync("SELECT count(*) FROM rag_recall_chunks"));

        // No folder of passages: they belong to the search, and must not stop this.
        Task<int> LoadAsync() => IngestStep.RunAsync(
            IngestStep.Read(["ingest", "--only", "recall-card"])!, settings, Path.Combine(AppContext.BaseDirectory, "no-such-folder"), toOpenAi, toDvsa);
    }

    /// <summary>The card and the search get the same file, and DVSA is asked once.</summary>
    [DatabaseFact]
    public Task TheWholeJob_DownloadsTheRecallsOnce() => TheWholeJobAsync(isRefused: false);

    [DatabaseFact]
    public Task WhenDvsaRefuses_TheWholeJobAsksOnce_AndBothSourcesSaySo() => TheWholeJobAsync(isRefused: true);

    private static async Task TheWholeJobAsync(bool isRefused)
    {
        await using var schema = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        var settings = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:kerbscope"] = await schema.MakeRoleAsync("ingestion"),
            ["Embeddings:ApiKey"] = "made-up"
        }).Build();
        using var service = new StandInForOpenAi();
        using var toOpenAi = new HttpClient(service);
        var dvsa = new StandInForDvsa { File = isRefused ? null : RecallLines("LEAK", 10_001) };
        using var toDvsa = new HttpClient(dvsa);

        var code = await IngestStep.RunAsync(
            IngestStep.Read(["ingest"])!, settings, Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"), toOpenAi, toDvsa);

        Assert.Equal((isRefused ? 1 : 0, 1), (code, dvsa.Calls));
        Assert.Equal(
            isRefused
                ? "dvsa-recalls: The download was refused (403)., dvsa-recalls-card: The download was refused (403)."
                : "dvsa-recalls: , dvsa-recalls-card: ",
            await schema.ReadAsync("SELECT string_agg(concat(source_id, ': ', problem), ', ' ORDER BY source_id) FROM rag_ingestion_runs WHERE source_id IN ('dvsa-recalls', 'dvsa-recalls-card')"));
    }

    /// <summary>The likely mistake of a first release (docs/architecture/PRODUCTION.md).</summary>
    [DatabaseFact]
    public async Task WithoutItsRight_TheJobNamesTheFault()
    {
        await using var schema = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        var job = await schema.MakeRoleAsync("ingestion");
        await Schema.RunAsync(schema.Owner, "REVOKE ALL ON recall_files FROM " + new NpgsqlConnectionStringBuilder(job).Username);
        var settings = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["ConnectionStrings:kerbscope"] = job }).Build();
        using var toDvsa = new HttpClient(new StandInForDvsa { File = RecallLines("LEAK", 10_001) });

        Assert.Equal(1, await IngestStep.RunAsync(IngestStep.Read(["ingest", "--only", "recall-card"])!, settings, "", toDvsa: toDvsa));

        Assert.Equal("The database refused it (42501).", await schema.ReadAsync("SELECT problem FROM rag_ingestion_runs"));
    }

    private static string[] RecallLines(string fault, int count) =>
    [
        "Launch Date,Recalls Number,Make,Concern,Defect,Remedy,Vehicle Numbers,Model,Build Start,Build End",
        .. Enumerable.Range(1, count).Select(i => $"05/05/2020,R/2020/{i},FORD,RISK OF FIRE,THE PUMP MAY {fault},REPLACE IT,1,FIESTA,,")
    ];

    private sealed class StandInForDvsa : HttpMessageHandler
    {
        public int Calls { get; private set; }

        /// <summary>Null when it refuses.</summary>
        public string[]? File { get; set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls++;
            return Task.FromResult(File is null
                ? new HttpResponseMessage(HttpStatusCode.Forbidden)
                : new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(string.Join('\n', File)) });
        }
    }

    /// <summary>The login of the ingestion job (#670) fills the tables of the new search, and reaches nothing of a person.</summary>
    [DatabaseFact]
    public async Task WithTheRightsInTheDocs_TheIngestionRole_ReachesOnlyItsOwnTables()
    {
        await using var schema = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        var job = await schema.MakeRoleAsync("ingestion");

        await Schema.RunAsync(job, """
            INSERT INTO rag_sources (source_id, collection, kind, address, licence, state, check_every_days)
                VALUES ('s', 'MotManual', 'OwnFile', 'a', 'OGL-3.0', 'Watched', 7);
            INSERT INTO rag_document_versions (version_id, source_id, content, content_hash, fetched_at)
                VALUES (gen_random_uuid(), 's', 'c', 'h', now());
            INSERT INTO rag_ingestion_runs (run_id, source_id, started_at, result, added, changed, removed)
                VALUES (gen_random_uuid(), 's', now(), 'Running', 0, 0, 0);
            UPDATE rag_ingestion_runs SET finished_at = now();
            UPDATE rag_sources SET live_generation = 1 WHERE source_id = 's';
            SELECT FROM rag_document_versions;
            DELETE FROM rag_chunks WHERE generation = 1;
            DELETE FROM rag_recall_chunks WHERE recall_number = 'x';
            DELETE FROM rag_embedding_cache WHERE embedding_model = 'x';
            INSERT INTO recall_files (source_id, content, content_hash, line_count, downloaded_on) VALUES ('s', 'c', 'h', 1, now());
            UPDATE recall_files SET downloaded_on = now() WHERE source_id = 's';
            """);

        foreach (var forbidden in (string[])
                 [
                     "SELECT FROM vehicle_case_files",
                     "SELECT FROM vehicle_case_runs",
                     "SELECT FROM answer_ratings",
                     "SELECT FROM ai_spend_days",
                     "UPDATE rag_document_versions SET content = 'x'",
                     "DELETE FROM rag_document_versions",
                     "DELETE FROM rag_sources",
                     "DELETE FROM recall_files",
                     "CREATE TABLE anything (id int)"
                 ])
        {
            var error = await Assert.ThrowsAsync<PostgresException>(() => Schema.RunAsync(job, forbidden));
            Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, error.SqlState);
        }
    }

    [DatabaseFact]
    public async Task ALiveServer_DoesNotStart_WithAMissingOrOldTable_OrAMissingRight()
    {
        await using var schema = await Schema.MakeAsync();

        AssertStops(schema.Owner, "the table ai_spend_days is missing");
        // It made nothing.
        Assert.Equal("0", await schema.ReadAsync($"SELECT count(*) FROM pg_tables WHERE schemaname = '{schema.Name}'"));

        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        var app = await schema.MakeAppRoleAsync();
        await schema.RunAsync($"REVOKE UPDATE ON answer_ratings FROM {schema.Role}");
        AssertStops(app, "may not UPDATE answer_ratings");
        // The right that a release for deleting needs before it starts (#565).
        await schema.RunAsync($"REVOKE DELETE ON vehicle_case_files FROM {schema.Role}");
        AssertStops(app, "may not DELETE vehicle_case_files");

        // And the one for deleting one conversation (#587).
        await schema.RunAsync($"REVOKE DELETE ON vehicle_case_runs FROM {schema.Role}");
        AssertStops(app, "may not DELETE vehicle_case_runs");

        // And the three that the new search needs (#669), and the one of the recall card (#698).
        foreach (var table in (string[])["rag_sources", "rag_chunks", "rag_recall_chunks", "recall_files"])
        {
            await schema.RunAsync($"REVOKE SELECT ON {table} FROM {schema.Role}");
            AssertStops(app, $"may not SELECT {table}");
        }

        await schema.RunAsync($"REVOKE USAGE ON SCHEMA {schema.Name} FROM {schema.Role}");
        AssertStops(app, $"this database role may not use the schema {schema.Name}");

        // The tables as they were before the command: no history, and none of the columns that came later.
        await schema.RunAsync("""DELETE FROM "__EFMigrationsHistory" """);
        await schema.RunAsync(
            "ALTER TABLE vehicle_case_files DROP COLUMN make, DROP COLUMN model, DROP COLUMN short_answer, " +
            "DROP COLUMN mot_expiry_date, DROP COLUMN checked_on, DROP COLUMN colour, DROP COLUMN body_archetype, " +
            "DROP COLUMN short_answer_count");
        await schema.RunAsync("ALTER TABLE vehicle_case_runs DROP COLUMN conversation_id");
        await schema.RunAsync(
            "DROP TABLE recall_files, rag_chunks, rag_recall_chunks, rag_document_versions, rag_ingestion_runs, rag_embedding_cache, rag_sources");
        AssertStops(schema.Owner, "_InitialCreate is not applied");
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);

        await schema.RunAsync("ALTER TABLE answer_ratings DROP COLUMN reasons");
        var (code, output) = await MigrateAsync(schema.Owner);
        Assert.True(code == 1, output);
        Assert.Contains("the column answer_ratings.reasons is missing", output, StringComparison.Ordinal);
        Assert.DoesNotContain("are ready", output, StringComparison.Ordinal);
        AssertStops(schema.Owner, "the column answer_ratings.reasons is missing");

        await schema.RunAsync("DROP TABLE answer_ratings");
        AssertStops(schema.Owner, "the table answer_ratings is missing");
        return;

        static void AssertStops(string connectionString, string problem)
        {
            using var server = Live(connectionString);
            var error = Assert.Throws<InvalidOperationException>(() => server.CreateClient());
            Assert.Contains(problem, error.Message, StringComparison.Ordinal);
            Assert.Contains("Kerbscope.Api.dll migrate", error.Message, StringComparison.Ordinal);
        }
    }

    /// <summary>Columns, their types, keys and indexes, from PostgreSQL's own catalogue.</summary>
    private const string Shape = """
        SELECT concat_ws('|',
            (SELECT string_agg(c.relname || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod) || ' ' || a.attnotnull,
                    ',' ORDER BY c.relname, a.attname)
                FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
                WHERE c.relnamespace = current_schema()::regnamespace AND c.relkind = 'r' AND a.attnum > 0
                    AND c.relname <> '__EFMigrationsHistory'),
            (SELECT string_agg(conname || ' ' || pg_get_constraintdef(oid), ',' ORDER BY conname) FROM pg_constraint
                WHERE connamespace = current_schema()::regnamespace AND conname NOT LIKE '%EFMigrations%'
                    AND contype IN ('p', 'f', 'u')),
            (SELECT string_agg(indexname, ',' ORDER BY indexname) FROM pg_indexes
                WHERE schemaname = current_schema() AND tablename <> '__EFMigrationsHistory'));
        """;

    /// <summary>The first migration is written by hand, so it is held against what EF makes from the model.</summary>
    [DatabaseFact]
    public async Task TheFirstMigration_MakesWhatTheModelSays()
    {
        await using var migrated = await Schema.MakeAsync();
        await using var modelled = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(migrated.Owner)).Code);
        await using (var db = new KerbscopeDbContext(KerbscopeDb.Options(modelled.Owner)))
        {
            await modelled.RunAsync(db.Database.GenerateCreateScript());
        }

        Assert.Equal(await modelled.ReadAsync(Shape), await migrated.ReadAsync(Shape));
    }

    /// <summary>As during a release, or after going back to the last version of the app.</summary>
    [DatabaseFact]
    public async Task AnOlderApp_StartsOnANewerDatabase()
    {
        await using var schema = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        await schema.RunAsync("""
            ALTER TABLE ai_spend_days ADD COLUMN added_later int;
            CREATE TABLE added_later (id int);
            ALTER TABLE ai_spend_days ALTER COLUMN spent_pounds TYPE numeric;
            ALTER TABLE answer_ratings ALTER COLUMN topic DROP NOT NULL;
            INSERT INTO "__EFMigrationsHistory" VALUES ('29990101000000_AddedLater', '11.0.0');
            """);

        var (code, output) = await MigrateAsync(schema.Owner);

        Assert.True(code == 0, output);
        Assert.EndsWith(
            "are ready. The database is newer than this app, so types and empty values were not compared.",
            output.TrimEnd(),
            StringComparison.Ordinal);

        await using var server = Live(await schema.MakeAppRoleAsync());
        using var client = server.CreateClient();
    }

    [DatabaseFact]
    public async Task AnAppThatStartsWhileMigrateRuns_StillStarts()
    {
        await using var schema = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        // What a migration holds while it runs.
        await using var release = new NpgsqlConnection(
            new NpgsqlConnectionStringBuilder(schema.Owner) { Pooling = false }.ConnectionString);
        await release.OpenAsync();
        await using var transaction = await release.BeginTransactionAsync();
        await using var hold = new NpgsqlCommand("LOCK TABLE \"__EFMigrationsHistory\" IN ACCESS EXCLUSIVE MODE", release, transaction);
        await hold.ExecuteNonQueryAsync();

        await using var server = Live(new NpgsqlConnectionStringBuilder(schema.Owner) { CommandTimeout = 2 }.ConnectionString);
        using var client = server.CreateClient();
        using var health = await client.GetAsync("/health/live");

        Assert.True(health.IsSuccessStatusCode);
    }

    /// <summary>"make ratings" is a file-based app, built with other defaults than the server (PublishAot).</summary>
    [DatabaseFact]
    public async Task TheRatingsTool_PrintsWhatIsKept()
    {
        await using var schema = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        await using (var store = new PostgresAnswerRatingStore(schema.Owner))
        {
            foreach (var helpful in (bool[])[true, true, false])
            {
                await store.TrySaveAsync(
                    new AnswerRating(Guid.NewGuid(), "made-up-topic", ["a"], helpful, [], new DateOnly(2026, 12, 1)), 10);
            }
        }

        var (code, output) = await RunAsync(RepositoryRoot(), ["run", "tools/ratings.cs"], schema.Owner, TimeSpan.FromMinutes(5));

        Assert.True(code == 0, output);
        await using var same = new PostgresAnswerRatingStore(schema.Owner);
        Assert.Contains(RatingReport.Write(await same.ReadAllAsync()).Trim(), output, StringComparison.Ordinal);
        Assert.Contains("made-up-topic", output, StringComparison.Ordinal);
    }

    /// <summary>A column of another type, or a key that is gone, breaks a store as surely as a missing column.</summary>
    [DatabaseFact]
    public async Task TablesWithAnotherTypeOrWithoutAKey_AreNotReady()
    {
        await using var schema = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        await schema.RunAsync("""
            ALTER TABLE answer_ratings DROP CONSTRAINT answer_ratings_pkey;
            ALTER TABLE answer_ratings ALTER COLUMN is_helpful TYPE text;
            ALTER TABLE ai_spend_days ALTER COLUMN spent_pounds TYPE numeric(14, 2);
            ALTER TABLE vehicle_case_runs DROP CONSTRAINT vehicle_case_runs_owner_id_registration_number_fkey;
            """);

        var (code, output) = await MigrateAsync(schema.Owner);

        Assert.True(code == 1, output);
        foreach (var problem in (string[])
                 [
                     "the column answer_ratings.is_helpful is text, not boolean",
                     "the column ai_spend_days.spent_pounds is numeric(14,2), not numeric(14,8)",
                     "the table answer_ratings has no primary key on id",
                     "the table vehicle_case_runs has no foreign key on owner_id, registration_number to vehicle_case_files"
                 ])
        {
            Assert.Contains(problem, output, StringComparison.Ordinal);
        }
    }

    /// <summary>A save without the value fails in the first, and a read of an empty one fails in the second.</summary>
    [DatabaseFact]
    public async Task AColumnThatMayBeEmpty_OrMayNot_AgainstTheModel_IsNotReady()
    {
        await using var schema = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        await schema.RunAsync("""
            ALTER TABLE vehicle_case_files ALTER COLUMN vehicle_source SET NOT NULL;
            ALTER TABLE answer_ratings ALTER COLUMN topic DROP NOT NULL;
            """);

        var (code, output) = await MigrateAsync(schema.Owner);

        Assert.True(code == 1, output);
        Assert.Contains("the column vehicle_case_files.vehicle_source needs a value, but the app may leave it empty", output, StringComparison.Ordinal);
        Assert.Contains("the column answer_ratings.topic may be empty, but the app needs a value", output, StringComparison.Ordinal);
    }

    /// <summary>Only a migration later than the app's own excuses another type, and never a missing column or key.</summary>
    [DatabaseFact]
    public async Task AnUnknownMigration_HidesNoMissingColumnOrKey()
    {
        await using var schema = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        await schema.RunAsync("""
            ALTER TABLE ai_spend_days ALTER COLUMN spent_pounds TYPE numeric;
            ALTER TABLE answer_ratings DROP COLUMN reasons;
            ALTER TABLE answer_ratings DROP CONSTRAINT answer_ratings_pkey;
            INSERT INTO "__EFMigrationsHistory" VALUES ('20000101000000_Earlier', '11.0.0');
            """);
        const string anotherType = "the column ai_spend_days.spent_pounds is numeric, not numeric(14,8)";
        const string noColumn = "the column answer_ratings.reasons is missing";
        const string noKey = "the table answer_ratings has no primary key on id";

        Assert.Equal([anotherType, noColumn, noKey], (await DatabaseSchema.FindProblemsAsync(schema.Owner)).Problems);

        await schema.RunAsync("""INSERT INTO "__EFMigrationsHistory" VALUES ('29990101000000_AddedLater', '11.0.0')""");

        Assert.Equal([noColumn, noKey], (await DatabaseSchema.FindProblemsAsync(schema.Owner)).Problems);
    }

    /// <summary>The limit that docs/DATABASE.md records.</summary>
    [DatabaseFact]
    public async Task ACarWithMoreThan200Runs_GivesTheNewest200_AndTheListCountsThemAll()
    {
        await using var schema = await Schema.MakeAsync();
        Assert.Equal(0, (await MigrateAsync(schema.Owner)).Code);
        await using var store = new PostgresVehicleCaseMemoryStore(schema.Owner);
        var start = new DateTimeOffset(2026, 12, 1, 0, 0, 0, TimeSpan.Zero);
        // One conversation holds at most 100 answers.
        Guid[] conversations = [Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid()];
        for (var i = 0; i < 205; i++)
        {
            await store.SaveConversationAsync(conversations[i / 100], [new VehicleCaseRunRecord(
                Guid.NewGuid(), "owner", "AA19AAA", "a", "A", "i", "r", "s", $"{i}", "s", false, null, start.AddSeconds(i))]);
        }

        var runs = (await store.GetCaseAsync("owner", "AA19AAA"))!.Runs;

        Assert.Equal(Enumerable.Range(5, 200).Select(i => $"{i}"), runs.Select(run => run.UserMessage));
        Assert.Equal(205, Assert.Single((await store.ListSavedAsync("owner")).Cars).RunCount);
    }

    [DatabaseFact]
    public async Task InOurOwnTesting_TheServerMakesTheTables()
    {
        await using var schema = await Schema.MakeAsync();

        await using var server = Live(schema.Owner, "Testing");
        using var client = server.CreateClient();

        Assert.Equal("13", await schema.ReadAsync($"SELECT count(*) FROM pg_tables WHERE schemaname = '{schema.Name}'"));
    }

    /// <summary>A schema and a role of a test's own, so a database in use is not touched.</summary>
    internal sealed class Schema : IAsyncDisposable
    {
        public string Name { get; } = $"database_step_{Guid.NewGuid():N}";
        public string Role => $"{Name}_app";
        public string Owner => TestDatabase.In(Name).ConnectionString;

        public static async Task<Schema> MakeAsync()
        {
            var schema = new Schema();
            await RunAsync(Database!, $"CREATE SCHEMA {schema.Name}");
            return schema;
        }

        public Task<string> MakeAppRoleAsync() => MakeRoleAsync("app");

        /// <summary>A role with the rights that docs/DATABASE.md lists for it, and no others.</summary>
        public async Task<string> MakeRoleAsync(string kind)
        {
            var docs = await File.ReadAllTextAsync(Path.Combine(RepositoryRoot(), "docs", "DATABASE.md"));
            var password = Guid.NewGuid().ToString("N");
            var database = new NpgsqlConnectionStringBuilder(Database!).Database ?? "postgres";
            var statements = Grants().Matches(docs).Select(block => block.Groups[1].Value)
                .Single(block => block.Contains($"CREATE ROLE <{kind}_role>", StringComparison.Ordinal))
                .Replace($"<{kind}_password>", password, StringComparison.Ordinal)
                .Replace($"<{kind}_role>", Role, StringComparison.Ordinal)
                .Replace("<database>", database, StringComparison.Ordinal)
                .Replace("public", Name, StringComparison.Ordinal);
            await RunAsync(statements);
            return new NpgsqlConnectionStringBuilder(Owner) { Username = Role, Password = password }.ConnectionString;
        }

        public Task RunAsync(string sql) => RunAsync(Owner, sql);

        public static async Task RunAsync(string connectionString, string sql)
        {
            // No pool: each test has its own role and schema, and a hosted database allows few connections.
            await using var connection = new NpgsqlConnection(
                new NpgsqlConnectionStringBuilder(connectionString) { Pooling = false }.ConnectionString);
            await connection.OpenAsync();
            await using var command = new NpgsqlCommand(sql, connection);
            await command.ExecuteNonQueryAsync();
        }

        public async Task<string?> ReadAsync(string sql)
        {
            await using var connection = new NpgsqlConnection(
                new NpgsqlConnectionStringBuilder(Owner) { Pooling = false }.ConnectionString);
            await connection.OpenAsync();
            await using var command = new NpgsqlCommand(sql, connection);
            return (await command.ExecuteScalarAsync())?.ToString();
        }

        public async ValueTask DisposeAsync()
        {
            await RunAsync(Database!, $"DROP SCHEMA {Name} CASCADE");
            await RunAsync(Database!, $"""
                DO $$ BEGIN
                    IF EXISTS (SELECT FROM pg_roles WHERE rolname = '{Role}') THEN
                        DROP OWNED BY {Role};
                        DROP ROLE {Role};
                    END IF;
                END $$;
                """);
        }
    }

    [GeneratedRegex("```sql\n(.*?)```", RegexOptions.Singleline)]
    private static partial Regex Grants();

    [GeneratedRegex("^(DvlaVes|DvsaMot|Llm|Embeddings|ConnectionStrings)(__|:)", RegexOptions.IgnoreCase)]
    private static partial Regex SettingName();
}
