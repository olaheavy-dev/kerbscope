using Kerbside.Core.Models;

namespace Kerbside.Core.Interfaces;

public interface IDvlaVesClient
{
    Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default);
}

public interface IDvsaMotClient
{
    Task<IReadOnlyList<MotTestRecord>> GetMotHistoryAsync(string registrationNumber, CancellationToken ct = default);
}
