using System.Data.Common;
using System.Text.RegularExpressions;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Npgsql;

namespace Kerbscope.UnitTests;

/// <summary>Every store goes through Entity Framework Core, with a known number of commands for each call (#256).</summary>
public sealed partial class DatabaseAccessTests
{
    private static string? Database => Environment.GetEnvironmentVariable("KERBSCOPE_TEST_DATABASE");

    private sealed class DatabaseFactAttribute : FactAttribute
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

    [Fact]
    public void TheModel_HasNoChangeWithoutAMigration()
    {
        using var db = new KerbscopeDbContext(KerbscopeDb.Options("Host=localhost"));

        Assert.False(
            db.Database.HasPendingModelChanges(),
            "Add one: dotnet ef migrations add <name> --project backend/src/Kerbscope.Infrastructure --output-dir Persistence/Migrations");
    }

    /// <summary>The only files that may reach the database without the context, each with its reason.</summary>
    private static readonly Dictionary<string, string> Exceptions = new()
    {
        ["KerbscopeDb.cs"] = "sets up the context, and closes a store's connections",
        ["PgVectorSchemaSql.cs"] = "SQL for a table that nothing creates or reads today"
    };

    [Fact]
    public void NoSourceFileReachesTheDatabase_ExceptThroughTheContext()
    {
        var folder = new DirectoryInfo(AppContext.BaseDirectory);
        while (!File.Exists(Path.Combine(folder.FullName, "Kerbscope.slnx")))
        {
            folder = folder.Parent!;
        }

        var files = Directory
            .EnumerateFiles(Path.Combine(folder.FullName, "src"), "*.cs", SearchOption.AllDirectories)
            .Where(file => !BuildFolder().IsMatch(file))
            .ToList();

        Assert.Contains(files, file => file.EndsWith("KerbscopeDb.cs", StringComparison.Ordinal));
        Assert.DoesNotContain(
            files.Where(file => !Exceptions.ContainsKey(Path.GetFileName(file))),
            file => DirectRoute().IsMatch(File.ReadAllText(file)));
    }

    [Theory]
    [InlineData("new NpgsqlCommand(sql)")]
    [InlineData("NpgsqlDataSource.Create(connectionString)")]
    [InlineData("new NpgsqlConnection(connectionString)")]
    [InlineData("connection.CreateCommand()")]
    [InlineData("db.Database.GetDbConnection()")]
    public void TheCheckSeesADirectRoute(string code) => Assert.Matches(DirectRoute(), code);

    /// <summary>Callers catch the database's own error, so EF Core must not hand it on inside another.</summary>
    [DatabaseFact]
    public async Task AStoreThatWaitsTooLong_GivesTheDatabasesOwnError()
    {
        var schema = $"waits_{Guid.NewGuid():N}";
        await using var admin = NpgsqlDataSource.Create(Database!);
        await using (var create = admin.CreateCommand($"CREATE SCHEMA {schema}"))
        {
            await create.ExecuteNonQueryAsync();
        }

        try
        {
            var database = new NpgsqlConnectionStringBuilder(Database!) { SearchPath = schema, CommandTimeout = 1 }.ConnectionString;
            await DatabaseSchema.MigrateAsync(database);
            await using var holder = await admin.OpenConnectionAsync();
            await using var transaction = await holder.BeginTransactionAsync();
            await using var hold = new NpgsqlCommand(
                $"LOCK TABLE {schema}.ai_spend_days IN ACCESS EXCLUSIVE MODE", holder, transaction);
            await hold.ExecuteNonQueryAsync();
            await using var store = new PostgresAiSpendStore(database);

            await Assert.ThrowsAsync<NpgsqlException>(() => store.ReadAsync(new DateOnly(2026, 12, 1)));
        }
        finally
        {
            await using var drop = admin.CreateCommand($"DROP SCHEMA {schema} CASCADE");
            await drop.ExecuteNonQueryAsync();
        }
    }

    private sealed class CommandCount : DbCommandInterceptor
    {
        private int _count;

        public int Take() => Interlocked.Exchange(ref _count, 0);

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result,
            CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref _count);
            return ValueTask.FromResult(result);
        }

        public override ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<int> result,
            CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref _count);
            return ValueTask.FromResult(result);
        }

        public override ValueTask<InterceptionResult<object>> ScalarExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<object> result,
            CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref _count);
            return ValueTask.FromResult(result);
        }
    }

    /// <summary>The real store keeps our short result, and writes neither column of the records.</summary>
    [DatabaseFact]
    public async Task ASavedCar_IsKeptWithoutTheRecords_AndAnOutageKeepsTheEarlierSave()
    {
        var schema = $"saved_{Guid.NewGuid():N}";
        await using var admin = NpgsqlDataSource.Create(Database!);
        await using (var create = admin.CreateCommand($"CREATE SCHEMA {schema}"))
        {
            await create.ExecuteNonQueryAsync();
        }

        try
        {
            var database = new NpgsqlConnectionStringBuilder(Database!) { SearchPath = schema }.ConnectionString;
            await DatabaseSchema.MigrateAsync(database);
            var clock = new CaseClock();
            await using var cases = new PostgresVehicleCaseMemoryStore(database) { Clock = clock };
            await cases.SaveConversationAsync(Guid.NewGuid(), [Run("YP17KRI")]);

            // A row that the last release saved, with the full records of DVLA and DVSA.
            await using var old = admin.CreateCommand(
                $"UPDATE {schema}.vehicle_case_files SET latest_vehicle_json = '{{}}', latest_verification_json = '{{}}'");
            await old.ExecuteNonQueryAsync();

            // The row of a saved conversation holds no car yet, so even a save without DVSA fills it.
            clock.Now = clock.Now.AddMinutes(1);
            var first = await cases.SaveCarAsync("owner", Car("YP17 KRI") with { MotSource = "unavailable", MotExpiryDate = null }, keepSavedCheck: true);
            Assert.Equal(clock.Now, (await cases.GetCaseAsync("owner", "YP17 KRI"))!.UpdatedAt);
            // Neither of the two was made with DVSA, so the newer one replaces the older one.
            var newer = await cases.SaveCarAsync(
                "owner", Car("YP17 KRI") with { MotSource = "unavailable", CheckedOn = new DateOnly(2026, 12, 23) }, keepSavedCheck: true);
            Assert.Equal((false, new DateOnly(2026, 12, 23)), (newer.KeptEarlier, (await cases.GetCaseAsync("owner", "YP17 KRI"))!.CheckedOn));
            var full = await cases.SaveCarAsync("owner", Car("YP17 KRI"));
            var kept = await cases.SaveCarAsync("owner", Car("YP17 KRI") with { MotSource = "unavailable", Make = null, Colour = null, ShortAnswer = new ShortAnswer("unread") }, keepSavedCheck: true);

            Assert.Equal((false, false, true), (first.KeptEarlier, full.KeptEarlier, kept.KeptEarlier));
            Assert.Equal(full.Car, kept.Car);
            var read = (await cases.GetCaseAsync("owner", "YP17 KRI"))!;
            Assert.Equal(
                ("mock", "FORD", "FIESTA", new DateOnly(2027, 3, 13), new DateOnly(2026, 12, 22)),
                (read.MotSource, read.Make, read.Model, read.MotExpiryDate, read.CheckedOn));
            var summary = Assert.Single((await cases.ListSavedAsync("owner")).Cars);
            Assert.Equal(("FORD", read.MotExpiryDate, read.CheckedOn), (summary.Make, summary.MotExpiryDate, summary.CheckedOn));
            Assert.Equal(("BLUE", "hatchback", new ShortAnswer("items", 2)), (read.Colour, read.BodyArchetype, read.ShortAnswer));
            Assert.Equal((read.Colour, read.BodyArchetype, read.ShortAnswer), (summary.Colour, summary.BodyArchetype, summary.ShortAnswer));

            await using var records = admin.CreateCommand(
                $"SELECT count(*) FROM {schema}.vehicle_case_files " +
                "WHERE latest_vehicle_json IS NOT NULL OR latest_verification_json IS NOT NULL");
            Assert.Equal(0L, await records.ExecuteScalarAsync());

            // When the earlier save is kept, nothing of the row changes.
            await old.ExecuteNonQueryAsync();
            Assert.True((await cases.SaveCarAsync("owner", Car("YP17 KRI") with { MotSource = "unavailable" }, keepSavedCheck: true)).KeptEarlier);
            Assert.Equal(1L, await records.ExecuteScalarAsync());

            // The answer is about one check, so a newer check without one does not keep the old one.
            Assert.Null((await cases.SaveCarAsync("owner", Car("YP17 KRI") with { ShortAnswer = null })).Car?.ShortAnswer);
            Assert.Null((await cases.GetCaseAsync("owner", "YP17 KRI"))!.ShortAnswer);
        }
        finally
        {
            await using var drop = admin.CreateCommand($"DROP SCHEMA {schema} CASCADE");
            await drop.ExecuteNonQueryAsync();
        }
    }

    /// <summary>The real store saves a whole list at once, or none of it, and a run only once.</summary>
    [DatabaseFact]
    public async Task AListOfRuns_IsSavedWholeOrNotAtAll_AndEachRunOnce()
    {
        var schema = $"runs_{Guid.NewGuid():N}";
        await using var admin = NpgsqlDataSource.Create(Database!);
        await using (var create = admin.CreateCommand($"CREATE SCHEMA {schema}"))
        {
            await create.ExecuteNonQueryAsync();
        }

        try
        {
            var database = new NpgsqlConnectionStringBuilder(Database!) { SearchPath = schema }.ConnectionString;
            await DatabaseSchema.MigrateAsync(database);
            var clock = new CaseClock();
            await using var cases = new PostgresVehicleCaseMemoryStore(database) { Clock = clock };
            var noon = new DateTimeOffset(2026, 12, 30, 12, 0, 0, TimeSpan.Zero);
            var first = Run("yp17 kri") with { CreatedAt = noon, DraftLetter = "Dear dealer" };
            var later = Run("YP17KRI") with { CreatedAt = noon.AddHours(1) };
            var general = Run("") with { CreatedAt = noon };

            // PostgreSQL cannot keep the null letter, so the last run fails the statement.
            await Assert.ThrowsAsync<PostgresException>(
                () => cases.SaveConversationAsync(Guid.NewGuid(), [first, general, Run("LD21VWI") with { Summary = "\0" }]));
            var nothing = await cases.ListSavedAsync("owner");
            Assert.Equal((0, 0), (nothing.Cars.Count, nothing.AnswersWithNoCar));

            await cases.SaveConversationAsync(Guid.NewGuid(), [later, general, first]);
            var saved = (await cases.GetCaseAsync("owner", "YP17 KRI"))!;
            var savedAt = clock.Now;
            clock.Now = clock.Now.AddMinutes(1);
            await cases.SaveConversationAsync(Guid.NewGuid(), [first, first]);
            var again = (await cases.GetCaseAsync("owner", "YP17 KRI"))!;

            Assert.Equal([first.RunId, later.RunId], saved.Runs.Select(run => run.RunId));
            Assert.Equal("Dear dealer", saved.Runs[0].DraftLetter);
            Assert.Null(saved.Runs[1].DraftLetter);
            // The car's row has the time of the first question, and of the save, so it is at the top of the list.
            Assert.Equal(noon, saved.CreatedAt);
            Assert.Equal(savedAt, saved.UpdatedAt);
            Assert.Equal((saved.CaseId, saved.UpdatedAt, 2), (again.CaseId, again.UpdatedAt, again.Runs.Count));
            Assert.Single((await cases.GetCaseAsync("owner", "GENERAL"))!.Runs);

            // A new run in a saved car moves it to the time of this save.
            clock.Now = clock.Now.AddMinutes(1);
            await cases.SaveConversationAsync(Guid.NewGuid(), [first, Run("YP17KRI") with { CreatedAt = noon.AddDays(-1) }]);
            Assert.Equal(clock.Now, (await cases.GetCaseAsync("owner", "YP17 KRI"))!.UpdatedAt);

            // The same answers can be saved from two tabs at once, in any order.
            for (var i = 0; i < 25; i++)
            {
                VehicleCaseRunRecord[] runs = [.. Enumerable.Range(0, 100).Select(_ => Run("MK15CLI"))];
                await Task.WhenAll(
                    Task.Run(() => cases.SaveConversationAsync(Guid.NewGuid(), runs)),
                    Task.Run(() => cases.SaveConversationAsync(Guid.NewGuid(), [.. runs.Reverse()])));
            }

            Assert.Equal(200, (await cases.GetCaseAsync("owner", "MK15CLI"))!.Runs.Count);
            Assert.Equal(2_500, ((await cases.ListSavedAsync("owner")).Cars).Single(c => c.RegistrationNumber == "MK15CLI").RunCount);
        }
        finally
        {
            await using var drop = admin.CreateCommand($"DROP SCHEMA {schema} CASCADE");
            await drop.ExecuteNonQueryAsync();
        }
    }

    /// <summary>With several rows and several cases, so that a query in a loop would show.</summary>
    [DatabaseFact]
    public async Task EachStoreCall_SendsAKnownNumberOfCommands()
    {
        var schema = $"commands_{Guid.NewGuid():N}";
        await using var admin = NpgsqlDataSource.Create(Database!);
        await using (var create = admin.CreateCommand($"CREATE SCHEMA {schema}"))
        {
            await create.ExecuteNonQueryAsync();
        }

        try
        {
            var database = new NpgsqlConnectionStringBuilder(Database!) { SearchPath = schema }.ConnectionString;
            await DatabaseSchema.MigrateAsync(database);
            var count = new CommandCount();
            await using var spend = new PostgresAiSpendStore(database, count);
            await using var ratings = new PostgresAnswerRatingStore(database, count);
            await using var cases = new PostgresVehicleCaseMemoryStore(database, count);
            var day = new DateOnly(2026, 12, 1);

            async Task Sends(int commands, Func<Task> call)
            {
                count.Take();
                await call();
                Assert.Equal(commands, count.Take());
            }

            await Sends(1, () => spend.TryHoldAsync(day, 0.03m, 1m));
            await Sends(1, () => spend.SettleAsync(day, 0.03m, 0.01m));
            await Sends(1, () => spend.ReadAsync(day));

            var rating = new AnswerRating(Guid.NewGuid(), "topic", ["a"], true, [], day);
            // Lock the day, try to replace, count, insert.
            await Sends(4, () => ratings.TrySaveAsync(rating, 10));
            await Sends(2, () => ratings.TrySaveAsync(rating, 10));
            await Sends(3, () => ratings.TrySaveAsync(rating with { Id = Guid.NewGuid() }, 1));
            await ratings.TrySaveAsync(rating with { Id = Guid.NewGuid() }, 10);
            await Sends(1, () => ratings.ReadAllAsync());
            await Sends(2, () => ratings.DeleteUpToAsync(day));

            foreach (var plate in (string[])["AA19AAA", "BB19BBI", "CC19CCI"])
            {
                await cases.SaveCarAsync("owner", Car(plate));
                await cases.SaveConversationAsync(Guid.NewGuid(), [Run(plate), Run(plate)]);
            }

            // Each write takes the person's lock first. One statement then saves. When an earlier save stays, one more
            // reads it.
            await Sends(2, () => cases.SaveCarAsync("owner", Car("AA19AAA")));
            await Sends(3, () => cases.SaveCarAsync("owner", Car("AA19AAA"), keepSavedCheck: true));
            // So does a car that is refused, because the limit is a part of the one statement.
            await using var full = new PostgresVehicleCaseMemoryStore(database, count) { Limits = new SavedLimits { Cars = 3, Conversations = 3 } };
            await Sends(3, async () => Assert.Null((await full.SaveCarAsync("owner", Car("DD19DDI"))).Car));
            await Sends(2, async () => Assert.Equal(
                SaveConversationResult.TooManyConversations, await full.SaveConversationAsync(Guid.NewGuid(), [Run("AA19AAA")])));
            // One statement, however many runs and cars.
            await Sends(2, () => cases.SaveConversationAsync(Guid.NewGuid(), [Run("AA19AAA"), Run("BB19BBI"), Run("")]));
            await Sends(2, () => cases.GetCaseAsync("owner", "AA19AAA"));
            await Sends(1, () => cases.GetCaseAsync("owner", "ZZ19ZZI"));
            // The cars, and the answers with no car.
            await Sends(2, async () => Assert.Equal(3, (await cases.ListSavedAsync("owner")).Cars.Count));
            // The lock, the rows that only this conversation holds, and its answers in the other rows.
            var conversation = Guid.NewGuid();
            await cases.SaveConversationAsync(conversation, [Run("AA19AAA"), Run("EE19EEI"), Run("FF19FFI")]);
            await Sends(3, () => cases.DeleteConversationAsync("owner", conversation));
            await Sends(2, () => cases.DeleteCarAsync("owner", "AA19AAA"));
            await Sends(2, () => cases.DeleteAllAsync("owner"));
        }
        finally
        {
            await using var drop = admin.CreateCommand($"DROP SCHEMA {schema} CASCADE");
            await drop.ExecuteNonQueryAsync();
        }
    }

    private static SavedCar Car(string plate) =>
        new(plate, "mock", "mock", "FORD", "FIESTA", new DateOnly(2027, 3, 13), new DateOnly(2026, 12, 22),
            "BLUE", "hatchback", new ShortAnswer("items", 2));

    private static VehicleCaseRunRecord Run(string plate) =>
        new(Guid.NewGuid(), "owner", plate, "a", "A", "i", "r", "s", "m", "s", false, null, DateTimeOffset.UtcNow);

    [GeneratedRegex(@"NpgsqlCommand|NpgsqlDataSource|NpgsqlBatch|new NpgsqlConnection\b|CreateCommand\(|GetDbConnection\(")]
    private static partial Regex DirectRoute();

    [GeneratedRegex(@"[/\\](bin|obj)[/\\]")]
    private static partial Regex BuildFolder();
}
