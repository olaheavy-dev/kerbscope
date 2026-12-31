using Kerbscope.Core.Interfaces;
using Kerbscope.Infrastructure.Persistence;

namespace Kerbscope.UnitTests;

internal sealed class CaseClock : TimeProvider
{
    public DateTimeOffset Now { get; set; } = new(2026, 12, 31, 12, 0, 0, TimeSpan.Zero);
    public override DateTimeOffset GetUtcNow() => Now;
}

public sealed class VehicleCaseMemoryStoreTests
{
    [Fact]
    public async Task InMemoryStore_PersistsOwnerScopedAuditSnapshotsAndOrderedSpecialistRuns()
    {
        var store = new InMemoryVehicleCaseMemoryStore();
        Assert.Equal("in-memory", store.StorageMode);

        var saved = await store.SaveCarAsync("owner-alice", Car("yp17 kri"));

        Assert.False(saved.KeptEarlier);
        Assert.Equal("YP17KRI", saved.Car?.RegistrationNumber);

        var run1 = new VehicleCaseRunRecord(
            Guid.NewGuid(),
            "owner-alice",
            "YP17 KRI",
            "mot-history-analyst",
            "Kerbscope MOT & History Analyst",
            "vehicle-mot-and-history",
            "registration-audit-requested",
            "Completed",
            "Check MOT",
            "Verified mileage.",
            false,
            null,
            DateTimeOffset.UtcNow);

        await store.SaveConversationAsync(Guid.NewGuid(), [run1]);
        // A run that is saved already stays as it is.
        await store.SaveConversationAsync(Guid.NewGuid(), [run1 with { Summary = "Changed." }, run1]);

        var loaded = await store.GetCaseAsync("owner-alice", "YP17 KRI");
        Assert.NotNull(loaded);
        Assert.Equal(("owner-alice", "mock", "FORD"), (loaded.OwnerId, loaded.VehicleSource, loaded.Make));
        Assert.Equal((new DateOnly(2027, 3, 13), new DateOnly(2026, 12, 22)), (loaded.MotExpiryDate, loaded.CheckedOn));
        Assert.Single(loaded.Runs);
        Assert.Equal(run1.RunId, loaded.Runs[0].RunId);

        // Cross-owner isolation: another user checking the exact same registration sees nothing.
        Assert.Null(await store.GetCaseAsync("owner-bob", "YP17 KRI"));
        Assert.Empty((await store.ListSavedAsync("owner-bob")).Cars);

        var recent = (await store.ListSavedAsync("owner-alice")).Cars;
        Assert.Single(recent);
        Assert.Equal(1, recent[0].RunCount);
        Assert.Equal((loaded.CaseId, "FORD", loaded.MotExpiryDate), (recent[0].CaseId, recent[0].Make, recent[0].MotExpiryDate));

        Assert.Null(await store.GetCaseAsync("owner-alice", "ZZ99 ZZZ"));
    }

    [Fact]
    public void PostgresStore_ValidatesConnectionStringAndReportsPostgresMode()
    {
        Assert.Throws<ArgumentException>(() => new PostgresVehicleCaseMemoryStore(" "));

        using var pgStore = new PostgresVehicleCaseMemoryStore("Host=127.0.0.1;Database=kerbscope;Username=postgres");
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
                () => store.SaveCarAsync($"owner-{i}", Car(reg) with { MotSource = motSource }, keepSavedCheck, ct), ct);

            await Task.WhenAll(Save("unavailable", true), Save("live", false), Save("unavailable", true));

            Assert.Equal("live", (await store.GetCaseAsync($"owner-{i}", reg, ct))!.MotSource);
        });
    }

    /// <summary>A save that says it worked is kept, or a delete took it, and then it can be saved again.</summary>
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task ADeleteDuringASave_NeverLeavesAnAnswerThatCannotBeSavedAgain(bool everything)
    {
        for (var attempt = 0; attempt < 200; attempt++)
        {
            var store = new InMemoryVehicleCaseMemoryStore();
            VehicleCaseRunRecord[] runs =
            [
                .. Enumerable.Range(0, 100).Select(_ => new VehicleCaseRunRecord(
                    Guid.NewGuid(), "owner", "YP17 KRI", "a", "A", "i", "r", "s", "m", "s", false, null, DateTimeOffset.UtcNow))
            ];
            using var saved = new CancellationTokenSource();
            var deletes = Task.Run(async () =>
            {
                while (!saved.IsCancellationRequested)
                {
                    await (everything ? store.DeleteAllAsync("owner") : store.DeleteCarAsync("owner", "YP17 KRI"));
                }
            });
            await Task.Run(() => store.SaveConversationAsync(Guid.NewGuid(), runs));
            await saved.CancelAsync();
            await deletes;

            // Saves whatever the delete took, and nothing twice.
            await store.SaveConversationAsync(Guid.NewGuid(), runs);

            Assert.Equal(100, (await store.GetCaseAsync("owner", "YP17 KRI"))?.RunCount);
        }
    }

    [Fact]
    public async Task AConversationSavedNow_IsAtTheTopOfTheList_WheneverItWasAsked()
    {
        var clock = new CaseClock();
        var store = new InMemoryVehicleCaseMemoryStore { Clock = clock };
        await store.SaveCarAsync("owner", Car("LD21 VWI"));
        Assert.Equal(clock.Now, (await store.GetCaseAsync("owner", "LD21 VWI"))!.UpdatedAt);
        clock.Now = clock.Now.AddMinutes(1);
        var asked = clock.Now.AddHours(-20);

        await store.SaveConversationAsync(Guid.NewGuid(), [new VehicleCaseRunRecord(
            Guid.NewGuid(), "owner", "YP17 KRI", "a", "A", "i", "r", "s", "m", "s", false, null, asked)]);

        var top = ((await store.ListSavedAsync("owner")).Cars)[0];
        Assert.Equal("YP17KRI", top.RegistrationNumber);
        Assert.Equal(clock.Now, top.UpdatedAt);
        Assert.Equal(asked, Assert.Single((await store.GetCaseAsync("owner", "YP17 KRI"))!.Runs).CreatedAt);
    }

    /// <summary>A saved conversation can make the car's row first. It holds no car yet, so any save fills it.</summary>
    [Fact]
    public async Task ASaveWithoutDvsa_FillsACarThatOnlyHasAConversation()
    {
        var store = new InMemoryVehicleCaseMemoryStore();
        await store.SaveConversationAsync(Guid.NewGuid(), [new VehicleCaseRunRecord(
            Guid.NewGuid(), "owner", "YP17 KRI", "a", "A", "i", "r", "s", "m", "s", false, null, DateTimeOffset.UtcNow)]);

        var saved = await store.SaveCarAsync("owner", Car("YP17 KRI"), keepSavedCheck: true);

        Assert.False(saved.KeptEarlier);
        Assert.Equal("FORD", (await store.GetCaseAsync("owner", "YP17 KRI"))!.Make);
    }

    /// <summary>Only a fuller save is worth keeping over one made without DVSA.</summary>
    [Fact]
    public async Task ASaveWithoutDvsa_ReplacesOneThatWasMadeWithoutDvsaToo()
    {
        var store = new InMemoryVehicleCaseMemoryStore();
        var without = Car("YP17 KRI") with { MotSource = "unavailable" };
        await store.SaveCarAsync("owner", without with { CheckedOn = new DateOnly(2026, 12, 1) }, keepSavedCheck: true);

        var newer = await store.SaveCarAsync("owner", without, keepSavedCheck: true);

        Assert.False(newer.KeptEarlier);
        Assert.Equal(without.CheckedOn, (await store.GetCaseAsync("owner", "YP17 KRI"))!.CheckedOn);
    }

    private static SavedCar Car(string plate) =>
        new(plate, "mock", "mock", "FORD", "FIESTA", new DateOnly(2027, 3, 13), new DateOnly(2026, 12, 22));

    [Fact]
    public async Task AConversation_NeedsAnId_AndBelongsToOnePerson()
    {
        var store = new InMemoryVehicleCaseMemoryStore();
        VehicleCaseRunRecord Run(string owner) => new(
            Guid.NewGuid(), owner, "YP17 KRI", "a", "A", "i", "r", "s", "m", "s", false, null, DateTimeOffset.UtcNow);

        await Assert.ThrowsAsync<ArgumentException>(() => store.SaveConversationAsync(Guid.Empty, [Run("alice")]));
        await Assert.ThrowsAsync<ArgumentException>(() => store.SaveConversationAsync(Guid.NewGuid(), [Run("alice"), Run("bob")]));
        Assert.Equal(SaveConversationResult.Saved, await store.SaveConversationAsync(Guid.NewGuid(), []));
        Assert.Empty((await store.ListSavedAsync("alice")).Cars);
    }

    [Fact]
    public async Task AfterLowerLimits_TheListHasEverySavedCar()
    {
        var store = new InMemoryVehicleCaseMemoryStore();
        await SavedListCases.FillAsync(store);
        store.Limits = SavedListCases.Lower;

        SavedListCases.AssertHasEverySavedCar(await store.ListSavedAsync("owner"));
    }
}
