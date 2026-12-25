using Kerbscope.Core.Models;

namespace Kerbscope.Core.Interfaces;

public interface IDvlaVesClient
{
    Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default);
}

public interface IDvsaMotClient
{
    Task<IReadOnlyList<MotTestRecord>> GetMotHistoryAsync(string registrationNumber, CancellationToken ct = default);

    async Task<DvsaMotProfile?> GetVehicleMotProfileAsync(string registrationNumber, CancellationToken ct = default)
    {
        var tests = await GetMotHistoryAsync(registrationNumber, ct);
        return tests.Count == 0
            ? null
            : new DvsaMotProfile(registrationNumber, string.Empty, string.Empty, tests);
    }
}
