using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;

namespace Kerbscope.UnitTests;

/// <summary>One list for the tests of both stores: 5 saved cars, and later 3 cars that only have a conversation (#584).</summary>
internal static class SavedListCases
{
    public static readonly SavedLimits Lower = new() { Cars = 2, Conversations = 1 };

    public static async Task FillAsync(IVehicleCaseMemoryStore store)
    {
        for (var i = 0; i < 5; i++)
        {
            await store.SaveCarAsync(
                "owner", new SavedCar($"AA{i:D2}AAI", "mock", "mock", "FORD", null, null, new DateOnly(2026, 12, 31)));
        }

        for (var i = 0; i < 3; i++)
        {
            await store.SaveConversationAsync(Guid.NewGuid(), [new VehicleCaseRunRecord(
                Guid.NewGuid(), "owner", $"BB{i:D2}BBI", "a", "A", "i", "r", "s", "m", "s", false, null, DateTimeOffset.UtcNow)]);
        }
    }

    public static void AssertHasEverySavedCar(SavedCases list)
    {
        Assert.Equal(
            ["BB02BBI", "AA04AAI", "AA03AAI", "AA02AAI", "AA01AAI", "AA00AAI"],
            list.Cars.Select(car => car.RegistrationNumber));
        Assert.True(list.HasMore);
    }
}
