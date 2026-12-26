using System.Collections.Concurrent;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.Infrastructure.GovUk;

public interface IVehicleResponseCache
{
    bool TryGetDvla(string normalisedReg, out DvlaVehicleRecord? record);
    void SetDvla(string normalisedReg, DvlaVehicleRecord record);

    bool TryGetMotProfile(string normalisedReg, out DvsaMotProfile? profile);
    void SetMotProfile(string normalisedReg, DvsaMotProfile profile);
}

/// <summary>
/// Bounded 24-hour TTL cache for live DVLA VES and DVSA MOT History responses to honour
/// GOV.UK rate limits and avoid redundant upstream calls within a 24-hour window. A timer removes old
/// answers, so that they are gone after 24 hours even when nobody checks another car: the privacy page
/// promises it.
/// </summary>
public sealed class InMemoryVehicleResponseCache : IVehicleResponseCache, IDisposable
{
    public static readonly TimeSpan DefaultTtl = TimeSpan.FromHours(24);
    public const int DefaultMaxEntriesPerStore = 4_096;
    private static readonly TimeSpan SweepInterval = TimeSpan.FromMinutes(1);

    private readonly TimeSpan _ttl;
    private readonly int _maxEntriesPerStore;
    private readonly TimeProvider _timeProvider;
    private readonly ConcurrentDictionary<string, CacheEntry<DvlaVehicleRecord>> _dvla = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<string, CacheEntry<DvsaMotProfile>> _mot = new(StringComparer.Ordinal);
    private readonly ITimer _sweepTimer;
    private long _nextSweepTicksUtc;

    public InMemoryVehicleResponseCache(
        TimeSpan? ttl = null,
        TimeProvider? timeProvider = null,
        int maxEntriesPerStore = DefaultMaxEntriesPerStore)
    {
        if (maxEntriesPerStore < 1)
        {
            throw new ArgumentOutOfRangeException(nameof(maxEntriesPerStore), "Cache capacity must be at least 1.");
        }

        _ttl = ttl ?? DefaultTtl;
        _maxEntriesPerStore = maxEntriesPerStore;
        _timeProvider = timeProvider ?? TimeProvider.System;
        _nextSweepTicksUtc = _timeProvider.GetUtcNow().Add(SweepInterval).UtcTicks;
        _sweepTimer = _timeProvider.CreateTimer(_ => RemoveAllExpired(), null, SweepInterval, SweepInterval);
    }

    public void Dispose() => _sweepTimer.Dispose();

    public int DvlaEntryCount => _dvla.Count;
    public int MotEntryCount => _mot.Count;

    public bool TryGetDvla(string normalisedReg, out DvlaVehicleRecord? record)
    {
        var now = _timeProvider.GetUtcNow();
        SweepExpiredIfDue(now);

        if (_dvla.TryGetValue(normalisedReg, out var entry) && now < entry.ExpiresAtUtc)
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
        var now = _timeProvider.GetUtcNow();
        SweepExpiredIfDue(now);
        EnforceCapacity(_dvla, normalisedReg, now);
        _dvla[normalisedReg] = new CacheEntry<DvlaVehicleRecord>(record, now.Add(_ttl));
    }

    public bool TryGetMotProfile(string normalisedReg, out DvsaMotProfile? profile)
    {
        var now = _timeProvider.GetUtcNow();
        SweepExpiredIfDue(now);

        if (_mot.TryGetValue(normalisedReg, out var entry) && now < entry.ExpiresAtUtc)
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
        var now = _timeProvider.GetUtcNow();
        SweepExpiredIfDue(now);
        EnforceCapacity(_mot, normalisedReg, now);
        _mot[normalisedReg] = new CacheEntry<DvsaMotProfile>(profile, now.Add(_ttl));
    }

    private void SweepExpiredIfDue(DateTimeOffset now)
    {
        var nextSweep = Interlocked.Read(ref _nextSweepTicksUtc);
        if (now.UtcTicks < nextSweep)
        {
            return;
        }

        var updatedNextSweep = now.Add(SweepInterval).UtcTicks;
        if (Interlocked.CompareExchange(ref _nextSweepTicksUtc, updatedNextSweep, nextSweep) != nextSweep)
        {
            return;
        }

        RemoveAllExpired();
    }

    private void RemoveAllExpired()
    {
        var now = _timeProvider.GetUtcNow();
        RemoveExpired(_dvla, now);
        RemoveExpired(_mot, now);
    }

    private void EnforceCapacity<T>(ConcurrentDictionary<string, CacheEntry<T>> store, string incomingKey, DateTimeOffset now)
    {
        if (store.Count < _maxEntriesPerStore || store.ContainsKey(incomingKey))
        {
            return;
        }

        RemoveExpired(store, now);
        if (store.Count < _maxEntriesPerStore)
        {
            return;
        }

        var overflow = store.Count - _maxEntriesPerStore + 1;
        foreach (var oldest in store.OrderBy(kv => kv.Value.ExpiresAtUtc).Take(overflow).ToList())
        {
            store.TryRemove(oldest.Key, out _);
        }
    }

    private static void RemoveExpired<T>(ConcurrentDictionary<string, CacheEntry<T>> store, DateTimeOffset now)
    {
        foreach (var pair in store)
        {
            if (pair.Value.ExpiresAtUtc <= now)
            {
                store.TryRemove(pair.Key, out _);
            }
        }
    }

    private sealed record CacheEntry<T>(T Value, DateTimeOffset ExpiresAtUtc);
}

/// <summary>Marks each new answer with the time it came, so the page can say how old a kept one is.</summary>
public sealed class CachingDvlaVesClient(IDvlaVesClient inner, IVehicleResponseCache cache, TimeProvider? timeProvider = null) : IDvlaVesClient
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
            live = live with { FetchedAtUtc = (timeProvider ?? TimeProvider.System).GetUtcNow() };
            cache.SetDvla(key, live);
        }

        return live;
    }
}

/// <inheritdoc cref="CachingDvlaVesClient"/>
public sealed class CachingDvsaMotClient(IDvsaMotClient inner, IVehicleResponseCache cache, TimeProvider? timeProvider = null) : IDvsaMotClient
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
            live = live with { FetchedAtUtc = (timeProvider ?? TimeProvider.System).GetUtcNow() };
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
