using Kerbside.Core.Interfaces;
using Kerbside.Infrastructure.Persistence;

namespace Kerbside.UnitTests;

public sealed class VehicleCaseMemoryStoreTests
{
    [Fact]
    public async Task InMemoryStore_PersistsOwnerScopedAuditSnapshotsAndOrderedSpecialistRuns()
    {
        var store = new InMemoryVehicleCaseMemoryStore();
        Assert.Equal("in-memory", store.StorageMode);

        var snapshot = await store.UpsertAuditSnapshotAsync(
            "owner-alice",
            "yp17 krb",
            "mock",
            "mock",
            "{\"make\":\"FORD\"}",
            "{\"ulezCompliant\":true}");

        Assert.Equal("owner-alice", snapshot.OwnerId);
        Assert.Equal("YP17KRB", snapshot.RegistrationNumber);
        Assert.Equal("mock", snapshot.VehicleSource);
        Assert.Empty(snapshot.Runs);

        var run1 = new VehicleCaseRunRecord(
            Guid.NewGuid(),
            "owner-alice",
            "YP17 KRB",
            "mot-history-analyst",
            "Kerbside MOT & History Analyst",
            "vehicle-mot-and-history",
            "registration-audit-requested",
            "Completed",
            "Check MOT",
            "Verified mileage.",
            false,
            null,
            DateTimeOffset.UtcNow);

        await store.AppendAgentRunAsync(run1);

        var loaded = await store.GetCaseAsync("owner-alice", "YP17 KRB");
        Assert.NotNull(loaded);
        Assert.Equal(snapshot.CaseId, loaded.CaseId);
        Assert.Single(loaded.Runs);
        Assert.Equal(run1.RunId, loaded.Runs[0].RunId);

        // Cross-owner isolation: another user checking the exact same registration sees nothing.
        Assert.Null(await store.GetCaseAsync("owner-bob", "YP17 KRB"));
        Assert.Empty(await store.ListRecentCasesAsync("owner-bob"));

        var recent = await store.ListRecentCasesAsync("owner-alice");
        Assert.Single(recent);
        Assert.Equal(1, recent[0].RunCount);

        Assert.Null(await store.GetCaseAsync("owner-alice", "ZZ99 ZZZ"));
    }

    [Fact]
    public void PostgresStore_ValidatesConnectionStringAndReportsPostgresMode()
    {
        Assert.Throws<ArgumentException>(() => new PostgresVehicleCaseMemoryStore(" "));

        using var pgStore = new PostgresVehicleCaseMemoryStore("Host=127.0.0.1;Database=kerbside;Username=postgres");
        Assert.Equal("postgres", pgStore.StorageMode);
    }

    [Fact]
    public async Task AFullCheckIsNeverReplacedByAnOutage_EvenWhenBothAreSavedAtOnce()
    {
        var store = new InMemoryVehicleCaseMemoryStore();

        await Parallel.ForEachAsync(Enumerable.Range(0, 500), async (i, ct) =>
        {
            var reg = $"AB12{i:D3}";
            Task Save(string motSource, bool keepSavedCheck) => Task.Run(
                () => store.UpsertAuditSnapshotAsync("owner", reg, "live", motSource, "{}", "{}", keepSavedCheck, ct), ct);

            await Task.WhenAll(Save("unavailable", true), Save("live", false), Save("unavailable", true));

            Assert.Equal("live", (await store.GetCaseAsync("owner", reg, ct))!.MotSource);
        });
    }
}
