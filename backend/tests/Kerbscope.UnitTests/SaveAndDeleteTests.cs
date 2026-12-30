using System.Data.Common;
using Kerbscope.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Npgsql;

namespace Kerbscope.UnitTests;

/// <summary>A save and a delete of one person take turns, and the later one wins (#565). On a real database.</summary>
public sealed partial class DatabaseAccessTests
{
    private sealed class DatabaseTheoryAttribute : TheoryAttribute
    {
        public DatabaseTheoryAttribute()
        {
            if (string.IsNullOrEmpty(Database) && Environment.GetEnvironmentVariable("GITHUB_ACTIONS") != "true")
            {
                Skip = "Set KERBSCOPE_TEST_DATABASE to a PostgreSQL database.";
            }
        }
    }

    /// <summary>Stops a store just after it has the person's lock, until the test lets it go on.</summary>
    private sealed class PauseAfterLock : DbCommandInterceptor
    {
        private readonly TaskCompletionSource _locked = new(TaskCreationOptions.RunContinuationsAsynchronously);
        private readonly TaskCompletionSource _goOn = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public bool IsOn { get; set; }

        public Task Locked => _locked.Task.WaitAsync(TimeSpan.FromSeconds(10));

        public void GoOn() => _goOn.TrySetResult();

        public override async ValueTask<int> NonQueryExecutedAsync(
            DbCommand command, CommandExecutedEventData eventData, int result, CancellationToken cancellationToken = default)
        {
            if (IsOn && command.CommandText.Contains("pg_advisory_xact_lock", StringComparison.Ordinal))
            {
                _locked.TrySetResult();
                await _goOn.Task.WaitAsync(cancellationToken);
            }

            return result;
        }
    }

    private static async Task<long> RowsAsync(NpgsqlDataSource admin, string schema, string table, string owner = "owner")
    {
        await using var count = admin.CreateCommand($"SELECT count(*) FROM {schema}.{table} WHERE owner_id = '{owner}'");
        return (long)(await count.ExecuteScalarAsync())!;
    }

    private static async Task WithTablesAsync(Func<NpgsqlDataSource, string, string, Task> test)
    {
        var schema = $"delete_{Guid.NewGuid():N}";
        await using var admin = NpgsqlDataSource.Create(Database!);
        await using (var create = admin.CreateCommand($"CREATE SCHEMA {schema}"))
        {
            await create.ExecuteNonQueryAsync();
        }

        try
        {
            var database = new NpgsqlConnectionStringBuilder(Database!) { SearchPath = schema }.ConnectionString;
            await DatabaseSchema.MigrateAsync(database);
            await test(admin, database, schema);
        }
        finally
        {
            await using var drop = admin.CreateCommand($"DROP SCHEMA {schema} CASCADE");
            await drop.ExecuteNonQueryAsync();
        }
    }

    private static Task SaveAsync(PostgresVehicleCaseMemoryStore store, string what, CancellationToken ct = default) =>
        what == "car"
            ? store.SaveCarAsync("owner", Car("AA19AAA"), cancellationToken: ct)
            : store.AppendAgentRunsAsync([Run("AA19AAA"), Run("")], ct);

    private static Task DeleteAsync(PostgresVehicleCaseMemoryStore store, string what, CancellationToken ct = default) =>
        what == "one" ? store.DeleteCarAsync("owner", "AA19 AAA", ct) : store.DeleteAllAsync("owner", ct);

    [DatabaseTheory]
    [InlineData("car", "one", true)]
    [InlineData("car", "one", false)]
    [InlineData("car", "all", true)]
    [InlineData("car", "all", false)]
    [InlineData("conversation", "one", true)]
    [InlineData("conversation", "one", false)]
    [InlineData("conversation", "all", true)]
    [InlineData("conversation", "all", false)]
    public Task ASaveAndADeleteThatOverlap_TakeTurns_AndTheLaterWins(string save, string delete, bool saveFirst) =>
        WithTablesAsync(async (admin, database, schema) =>
        {
            var pause = new PauseAfterLock();
            await using var first = new PostgresVehicleCaseMemoryStore(database, pause);
            await using var second = new PostgresVehicleCaseMemoryStore(database);
            // Something that is there before, so the delete has a car to take.
            await second.AppendAgentRunsAsync([Run("AA19AAA")]);
            pause.IsOn = true;

            var earlier = saveFirst ? SaveAsync(first, save) : DeleteAsync(first, delete);
            await pause.Locked;
            var later = saveFirst ? DeleteAsync(second, delete) : SaveAsync(second, save);
            await Task.Delay(TimeSpan.FromMilliseconds(500));
            var waited = !later.IsCompleted;
            pause.GoOn();
            await Task.WhenAll(earlier, later);

            Assert.True(waited, "The later one did not wait for the earlier one.");
            var cars = await RowsAsync(admin, schema, "vehicle_case_files");
            var answers = await RowsAsync(admin, schema, "vehicle_case_runs");
            // What the later one left: a delete of the car leaves the answer with no car.
            var general = save == "conversation" && delete == "one" ? 1L : 0L;
            var expected = saveFirst
                ? (general, general)
                : (save == "car" ? 1L : 2L, save == "car" ? 0L : 2L);
            Assert.Equal(expected, (cars, answers));
        });

    /// <summary>The caller's time limit also ends the wait for the lock, and then nothing has changed.</summary>
    [DatabaseTheory]
    [InlineData("one")]
    [InlineData("all")]
    public Task ADeleteThatWaitsTooLong_Ends_AndDeletesNothing(string delete) =>
        WithTablesAsync(async (admin, database, schema) =>
        {
            var pause = new PauseAfterLock();
            await using var first = new PostgresVehicleCaseMemoryStore(database, pause);
            await using var second = new PostgresVehicleCaseMemoryStore(database);
            await second.AppendAgentRunsAsync([Run("AA19AAA")]);
            pause.IsOn = true;
            var held = SaveAsync(first, "car");
            await pause.Locked;

            using var limit = new CancellationTokenSource(TimeSpan.FromMilliseconds(500));
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => DeleteAsync(second, delete, limit.Token));

            pause.GoOn();
            await held;
            Assert.Equal(1L, await RowsAsync(admin, schema, "vehicle_case_runs"));
        });

    [DatabaseFact]
    public Task DeletingACarOrEverything_LeavesOtherPeoplesRows() =>
        WithTablesAsync(async (admin, database, schema) =>
        {
            await using var cases = new PostgresVehicleCaseMemoryStore(database);
            foreach (var owner in (string[])["owner", "another"])
            {
                await cases.SaveCarAsync(owner, Car("AA19AAA"));
                await cases.SaveCarAsync(owner, Car("BB19BBI"));
                await cases.AppendAgentRunsAsync([Run("AA19AAA") with { OwnerId = owner }, Run("") with { OwnerId = owner }]);
            }

            async Task<(long, long)> Left(string owner) => (
                await RowsAsync(admin, schema, "vehicle_case_files", owner),
                await RowsAsync(admin, schema, "vehicle_case_runs", owner));

            var list = await cases.ListSavedAsync("owner");
            Assert.Equal((2, false, 1), (list.Cars.Count, list.HasMore, list.AnswersWithNoCar));
            await cases.DeleteCarAsync("owner", "aa19 aaa");
            Assert.Equal(((2L, 1L), (3L, 2L)), (await Left("owner"), await Left("another")));
            await cases.DeleteAllAsync("owner");
            Assert.Equal(((0L, 0L), (3L, 2L)), (await Left("owner"), await Left("another")));

            for (var i = 0; i < 51; i++)
            {
                await cases.SaveCarAsync("owner", Car($"AA{i:D2}AAI"));
            }

            var many = await cases.ListSavedAsync("owner");
            Assert.Equal((50, true, "AA50AAI"), (many.Cars.Count, many.HasMore, many.Cars[0].RegistrationNumber));
        });
}
