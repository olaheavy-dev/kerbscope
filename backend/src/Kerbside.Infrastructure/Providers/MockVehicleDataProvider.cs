using Kerbside.Core.Interfaces;
using Kerbside.Core.Models;
using Kerbside.Core.Verifiers;

namespace Kerbside.Infrastructure.Providers;

public sealed class MockVehicleDataProvider : IDvlaVesClient, IDvsaMotClient
{
    private static readonly Dictionary<string, DvlaVehicleRecord> Vehicles = new(StringComparer.OrdinalIgnoreCase)
    {
        ["YP17KRB"] = new DvlaVehicleRecord(
            "YP17 KRB", "FORD", "FIESTA ZETEC", 2017, "SILVER", "PETROL",
            998, 99, "EURO 6", "Taxed", "Valid", "hatchback"),
        ["LD21VWG"] = new DvlaVehicleRecord(
            "LD21 VWG", "VOLKSWAGEN", "GOLF LIFE", 2021, "SILVER", "PETROL",
            1498, 121, "EURO 6", "Taxed", "Valid", "hatchback"),
        ["MK15CLK"] = new DvlaVehicleRecord(
            "MK15 CLK", "VAUXHALL", "CORSA", 2015, "BLACK", "DIESEL",
            1248, 100, "EURO 5", "Taxed", "Valid", "hatchback")
    };

    private static readonly Dictionary<string, IReadOnlyList<MotTestRecord>> MotHistories = new(StringComparer.OrdinalIgnoreCase)
    {
        ["YP17KRB"] =
        [
            new MotTestRecord("MOT-2023-001", new DateOnly(2023, 3, 9), "PASSED", 36210, []),
            new MotTestRecord("MOT-2024-002", new DateOnly(2024, 3, 11), "PASSED", 45080,
                [new MotDefect("Nearside front suspension arm pin or bush worn but not resulting in excessive movement", "ADVISORY", "front_left_suspension")]),
            new MotTestRecord("MOT-2025-003", new DateOnly(2025, 3, 14), "PASSED", 54120,
                [
                    new MotDefect("Nearside and offside front brake disc worn, pitted or scored, but not seriously weakened", "ADVISORY", "front_left_brake"),
                    new MotDefect("Nearside front suspension arm pin or bush worn but not resulting in excessive movement", "ADVISORY", "front_left_suspension")
                ])
        ],
        ["LD21VWG"] =
        [
            new MotTestRecord("MOT-2024-101", new DateOnly(2024, 4, 2), "PASSED", 14210, []),
            new MotTestRecord("MOT-2025-102", new DateOnly(2025, 4, 5), "PASSED", 26890, [])
        ],
        ["MK15CLK"] =
        [
            new MotTestRecord("MOT-2023-201", new DateOnly(2023, 6, 12), "PASSED", 82400, []),
            // A major item is always a fail, so the pass is a retest after the repair.
            new MotTestRecord("MOT-2024-202", new DateOnly(2024, 6, 18), "FAILED", 58900,
                [new MotDefect("Nearside rear sill corroded within 30cm of suspension mounting", "MAJOR", "chassis_underbody")]),
            new MotTestRecord("MOT-2024-203", new DateOnly(2024, 6, 20), "PASSED", 58904, [])
        ]
    };

    public Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default)
    {
        var key = JevVerifiers.NormaliseRegistration(registrationNumber);
        return Task.FromResult(Vehicles.GetValueOrDefault(key));
    }

    public Task<IReadOnlyList<MotTestRecord>> GetMotHistoryAsync(string registrationNumber, CancellationToken ct = default)
    {
        var key = JevVerifiers.NormaliseRegistration(registrationNumber);
        IReadOnlyList<MotTestRecord> result = MotHistories.TryGetValue(key, out var list) ? list : [];
        return Task.FromResult(result);
    }
}
