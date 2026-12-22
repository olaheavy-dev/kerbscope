using Kerbside.Core.Interfaces;
using Kerbside.Infrastructure.Persistence;

namespace Kerbside.UnitTests;

public sealed class VehicleCaseMemoryStoreTests
{
    [Fact]
    public async Task InMemoryStore_PersistsAuditSnapshotsAndOrderedSpecialistRuns()
    {
        var store = new InMemoryVehicleCaseMemoryStore();
        Assert.Equal("in-memory", store.StorageMode);

        var snapshot = await store.UpsertAuditSnapshotAsync(
            "yp17 krb",
            "mock",
            "mock",
            "{\"make\":\"FORD\"}",
            "{\"ulezCompliant\":true}");

        Assert.Equal("YP17KRB", snapshot.RegistrationNumber);
        Assert.Equal("mock", snapshot.VehicleSource);
        Assert.Empty(snapshot.Runs);

        var run1 = new VehicleCaseRunRecord(
            Guid.NewGuid(),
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

        var loaded = await store.GetCaseAsync("YP17 KRB");
        Assert.NotNull(loaded);
        Assert.Equal(snapshot.CaseId, loaded.CaseId);
        Assert.Single(loaded.Runs);
        Assert.Equal(run1.RunId, loaded.Runs[0].RunId);

        var recent = await store.ListRecentCasesAsync();
        Assert.Single(recent);
        Assert.Equal(1, recent[0].RunCount);

        Assert.Null(await store.GetCaseAsync("ZZ99 ZZZ"));
    }

    [Fact]
    public void PostgresStore_ValidatesConnectionStringAndReportsPostgresMode()
    {
        Assert.Throws<ArgumentException>(() => new PostgresVehicleCaseMemoryStore(" "));

        using var pgStore = new PostgresVehicleCaseMemoryStore("Host=127.0.0.1;Database=kerbside;Username=postgres");
        Assert.Equal("postgres", pgStore.StorageMode);
    }
}
