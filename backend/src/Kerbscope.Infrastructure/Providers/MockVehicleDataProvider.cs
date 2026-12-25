using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.Infrastructure.Providers;

/// <summary>
/// Made-up sample cars. Their dates move forward by whole years, so the latest MOT is always less than
/// a year old and "Valid" stays true however long ago this file was written.
/// Every plate ends in I. A current style number "cannot contain an 'I' or a 'Q'", so no sample can be
/// a real car: https://dvlaregistrations.dvla.gov.uk/help/
/// </summary>
public sealed class MockVehicleDataProvider(TimeProvider? clock = null) : IDvlaVesClient, IDvsaMotClient
{
    private readonly TimeProvider _clock = clock ?? TimeProvider.System;

    private static readonly Dictionary<string, DvlaVehicleRecord> Vehicles = new(StringComparer.OrdinalIgnoreCase)
    {
        ["YP17KRI"] = new DvlaVehicleRecord(
            "YP17 KRI", "FORD", "FIESTA ZETEC", 2017, "SILVER", "PETROL",
            998, 99, "EURO 6", "Taxed", "Valid", "hatchback"),
        ["LD21VWI"] = new DvlaVehicleRecord(
            "LD21 VWI", "VOLKSWAGEN", "GOLF LIFE", 2021, "SILVER", "PETROL",
            1498, 121, "EURO 6", "Taxed", "Valid", "hatchback"),
        ["MK15CLI"] = new DvlaVehicleRecord(
            "MK15 CLI", "VAUXHALL", "CORSA", 2015, "BLACK", "DIESEL",
            1248, 100, "EURO 5", "Taxed", "Valid", "hatchback")
    };

    /// <summary>The plates a person can try when no DVLA or DVSA key is set.</summary>
    public static IReadOnlyList<string> SamplePlates { get; } = [.. Vehicles.Values.Select(v => v.RegistrationNumber)];

    private static readonly Dictionary<string, IReadOnlyList<MotTestRecord>> MotHistories = new(StringComparer.OrdinalIgnoreCase)
    {
        ["YP17KRI"] =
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
        ["LD21VWI"] =
        [
            new MotTestRecord("MOT-2024-101", new DateOnly(2024, 4, 2), "PASSED", 14210, []),
            new MotTestRecord("MOT-2025-102", new DateOnly(2025, 4, 5), "PASSED", 26890, [])
        ],
        ["MK15CLI"] =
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
        var vehicle = Vehicles.GetValueOrDefault(key);
        return Task.FromResult(vehicle is null
            ? null
            : vehicle with { MotExpiryDate = CurrentHistory(key) is [.., var latest] ? latest.ExpiryDate : null });
    }

    public Task<IReadOnlyList<MotTestRecord>> GetMotHistoryAsync(string registrationNumber, CancellationToken ct = default)
    {
        var key = JevVerifiers.NormaliseRegistration(registrationNumber);
        return Task.FromResult(CurrentHistory(key));
    }

    private IReadOnlyList<MotTestRecord> CurrentHistory(string key)
    {
        if (!MotHistories.TryGetValue(key, out var history) || history.Count == 0) return [];

        var today = DateOnly.FromDateTime(_clock.GetUtcNow().UtcDateTime);
        var latest = history[^1].CompletedDate;
        var years = Math.Max(0, today.Year - latest.Year);
        if (years > 0 && latest.AddYears(years) > today) years--;

        return
        [
            .. history.Select(test =>
            {
                var completed = test.CompletedDate.AddYears(years);
                return test with
                {
                    CompletedDate = completed,
                    ExpiryDate = test.Result == "PASSED" ? completed.AddYears(1).AddDays(-1) : null
                };
            })
        ];
    }
}
