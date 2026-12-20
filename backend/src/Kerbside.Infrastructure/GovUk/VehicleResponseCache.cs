using System.Collections.Concurrent;
using Kerbside.Core.Interfaces;
using Kerbside.Core.Models;
using Kerbside.Core.Verifiers;

namespace Kerbside.Infrastructure.GovUk;

public interface IVehicleResponseCache
{
    bool TryGetDvla(string normalisedReg, out DvlaVehicleRecord? record);
    void SetDvla(string normalisedReg, DvlaVehicleRecord record);

    bool TryGetMotProfile(string normalisedReg, out DvsaMotProfile? profile);
    void SetMotProfile(string normalisedReg, DvsaMotProfile profile);
}

/// <summary>
/// 24-hour TTL cache for live DVLA VES and DVSA MOT History responses to honour
/// GOV.UK rate limits and avoid redundant upstream calls within a 24-hour window.
/// </summary>
public sealed class InMemoryVehicleResponseCache : IVehicleResponseCache
{
    public static readonly TimeSpan DefaultTtl = TimeSpan.FromHours(24);

    private readonly TimeSpan _ttl;
    private readonly TimeProvider _timeProvider;
    private readonly ConcurrentDictionary<string, CacheEntry<DvlaVehicleRecord>> _dvla = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<string, CacheEntry<DvsaMotProfile>> _mot = new(StringComparer.Ordinal);

    public InMemoryVehicleResponseCache(TimeSpan? ttl = null, TimeProvider? timeProvider = null)
    {
        _ttl = ttl ?? DefaultTtl;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    public bool TryGetDvla(string normalisedReg, out DvlaVehicleRecord? record)
    {
        if (_dvla.TryGetValue(normalisedReg, out var entry) && _timeProvider.GetUtcNow() < entry.ExpiresAtUtc)
        {
            record = entry.Value;
            return true;
        }

        _dvla.TryRemove(normalisedReg, out _);
        record = null;
        return false;
    }

    public void SetDvla(string normalisedReg, DvlaVehicleRecord record)
    {
        _dvla[normalisedReg] = new CacheEntry<DvlaVehicleRecord>(record, _timeProvider.GetUtcNow().Add(_ttl));
    }

    public bool TryGetMotProfile(string normalisedReg, out DvsaMotProfile? profile)
    {
        if (_mot.TryGetValue(normalisedReg, out var entry) && _timeProvider.GetUtcNow() < entry.ExpiresAtUtc)
        {
            profile = entry.Value;
            return true;
        }

        _mot.TryRemove(normalisedReg, out _);
        profile = null;
        return false;
    }

    public void SetMotProfile(string normalisedReg, DvsaMotProfile profile)
    {
        _mot[normalisedReg] = new CacheEntry<DvsaMotProfile>(profile, _timeProvider.GetUtcNow().Add(_ttl));
    }

    private sealed record CacheEntry<T>(T Value, DateTimeOffset ExpiresAtUtc);
}

public sealed class CachingDvlaVesClient(IDvlaVesClient inner, IVehicleResponseCache cache) : IDvlaVesClient
{
    public async Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default)
    {
        var key = JevVerifiers.NormaliseRegistration(registrationNumber);
        if (string.IsNullOrWhiteSpace(key))
        {
            return null;
        }

        if (cache.TryGetDvla(key, out var cached))
        {
            return cached;
        }

        var live = await inner.LookupVehicleAsync(key, ct);
        if (live is not null)
        {
            cache.SetDvla(key, live);
        }

        return live;
    }
}

public sealed class CachingDvsaMotClient(IDvsaMotClient inner, IVehicleResponseCache cache) : IDvsaMotClient
{
    public async Task<IReadOnlyList<MotTestRecord>> GetMotHistoryAsync(string registrationNumber, CancellationToken ct = default)
    {
        var profile = await GetVehicleMotProfileAsync(registrationNumber, ct);
        return profile?.Tests ?? [];
    }

    public async Task<DvsaMotProfile?> GetVehicleMotProfileAsync(string registrationNumber, CancellationToken ct = default)
    {
        var key = JevVerifiers.NormaliseRegistration(registrationNumber);
        if (string.IsNullOrWhiteSpace(key))
        {
            return null;
        }

        if (cache.TryGetMotProfile(key, out var cached))
        {
            return cached;
        }

        var live = await inner.GetVehicleMotProfileAsync(key, ct);
        if (live is not null)
        {
            cache.SetMotProfile(key, live);
        }

        return live;
    }
}

/// <summary>
/// Guard clients used when only one of DVLA or DVSA is configured, ensuring a live
/// audit never silently mixes real vehicle details with synthetic mock fixtures.
/// </summary>
public sealed class UnconfiguredDvlaVesClient : IDvlaVesClient
{
    public Task<DvlaVehicleRecord?> LookupVehicleAsync(string registrationNumber, CancellationToken ct = default) =>
        Task.FromResult<DvlaVehicleRecord?>(null);
}

public sealed class UnconfiguredDvsaMotClient : IDvsaMotClient
{
    public Task<IReadOnlyList<MotTestRecord>> GetMotHistoryAsync(string registrationNumber, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<MotTestRecord>>([]);

    public Task<DvsaMotProfile?> GetVehicleMotProfileAsync(string registrationNumber, CancellationToken ct = default) =>
        Task.FromResult<DvsaMotProfile?>(null);
}
