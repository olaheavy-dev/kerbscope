using System.Collections.Concurrent;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.Infrastructure.GovUk;

public interface IVehicleResponseCache
{
    bool TryGetDvla(string normalisedReg, out DvlaVehicleRecord? record);
    /// <param name="record">Null when DVLA does not know the plate.</param>
    void SetDvla(string normalisedReg, DvlaVehicleRecord? record);

    bool TryGetMotProfile(string normalisedReg, out DvsaMotProfile? profile);
    /// <param name="profile">Null when DVSA does not know the plate.</param>
    void SetMotProfile(string normalisedReg, DvsaMotProfile? profile);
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

    /// <summary>Short, because a new car or a new plate can appear in the records at any time.</summary>
    public static readonly TimeSpan UnknownTtl = TimeSpan.FromMinutes(10);
    public const int DefaultMaxEntriesPerStore = 4_096;
    private static readonly TimeSpan SweepInterval = TimeSpan.FromMinutes(1);

    private readonly TimeSpan _ttl;
    private readonly int _maxEntriesPerStore;
    private readonly TimeProvider _timeProvider;
    private readonly ConcurrentDictionary<string, CacheEntry<DvlaVehicleRecord?>> _dvla = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<string, CacheEntry<DvsaMotProfile?>> _mot = new(StringComparer.Ordinal);
    private readonly ITimer _sweepTimer;
    private readonly long _started;
    private long _nextSweepTicks;

    /// <summary>Time since the cache was made. The server's clock can be put back, and this cannot.</summary>
    private TimeSpan Now => _timeProvider.GetElapsedTime(_started);

    public InMemoryVehicleResponseCache(
        TimeSpan? ttl = null,
        TimeProvider? timeProvider = null,
        int maxEntriesPerStore = DefaultMaxEntriesPerStore)
    {
        if (maxEntriesPerStore < 1)
        {
            throw new ArgumentOutOfRangeException(nameof(maxEntriesPerStore), "Cache capacity must be at least 1.");
        }

        // One timer run early, because an answer that ends just after a run stays until the next one.
        _ttl = (ttl ?? DefaultTtl) - SweepInterval;
        _maxEntriesPerStore = maxEntriesPerStore;
        _timeProvider = timeProvider ?? TimeProvider.System;
        _started = _timeProvider.GetTimestamp();
        _nextSweepTicks = SweepInterval.Ticks;
        _sweepTimer = _timeProvider.CreateTimer(_ => RemoveAllExpired(), null, SweepInterval, SweepInterval);
    }

    public void Dispose() => _sweepTimer.Dispose();

    public int DvlaEntryCount => _dvla.Count;
    public int MotEntryCount => _mot.Count;

    public bool TryGetDvla(string normalisedReg, out DvlaVehicleRecord? record) =>
        TryGet(_dvla, normalisedReg, out record);

    public void SetDvla(string normalisedReg, DvlaVehicleRecord? record)
    {
        var now = Now;
        SweepExpiredIfDue(now);
        EnforceCapacity(_dvla, normalisedReg, now);
        _dvla[normalisedReg] = new CacheEntry<DvlaVehicleRecord?>(record, now.Add(record is null ? UnknownTtl : _ttl));
    }

    public bool TryGetMotProfile(string normalisedReg, out DvsaMotProfile? profile) =>
        TryGet(_mot, normalisedReg, out profile);

    public void SetMotProfile(string normalisedReg, DvsaMotProfile? profile)
    {
        var now = Now;
        SweepExpiredIfDue(now);
        EnforceCapacity(_mot, normalisedReg, now);
        _mot[normalisedReg] = new CacheEntry<DvsaMotProfile?>(profile, now.Add(profile is null ? UnknownTtl : _ttl));
    }

    private bool TryGet<T>(ConcurrentDictionary<string, CacheEntry<T?>> store, string key, out T? value)
        where T : class
    {
        var isKept = store.TryGetValue(key, out var entry);
        var now = Now;
        SweepExpiredIfDue(now);

        if (isKept && now < entry!.ExpiresAt)
        {
            value = entry.Value;
            return true;
        }

        if (isKept)
        {
            // Only the entry read above, because another request can have saved a new answer since then (#353).
            store.TryRemove(KeyValuePair.Create(key, entry!));
        }

        value = null;
        return false;
    }

    private void SweepExpiredIfDue(TimeSpan now)
    {
        var nextSweep = Interlocked.Read(ref _nextSweepTicks);
        if (now.Ticks < nextSweep)
        {
            return;
        }

        var updatedNextSweep = now.Add(SweepInterval).Ticks;
        if (Interlocked.CompareExchange(ref _nextSweepTicks, updatedNextSweep, nextSweep) != nextSweep)
        {
            return;
        }

        RemoveAllExpired();
    }

    private void RemoveAllExpired()
    {
        var now = Now;
        RemoveExpired(_dvla, now);
        RemoveExpired(_mot, now);
    }

    private void EnforceCapacity<T>(ConcurrentDictionary<string, CacheEntry<T>> store, string incomingKey, TimeSpan now)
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
        foreach (var oldest in store.OrderBy(kv => kv.Value.ExpiresAt).Take(overflow).ToList())
        {
            store.TryRemove(oldest);
        }
    }

    private static void RemoveExpired<T>(ConcurrentDictionary<string, CacheEntry<T>> store, TimeSpan now)
    {
        foreach (var pair in store)
        {
            if (pair.Value.ExpiresAt <= now)
            {
                store.TryRemove(pair);
            }
        }
    }

    /// <summary>A class and not a record, so that two entries are the same only when they are one object.</summary>
    private sealed class CacheEntry<T>(T value, TimeSpan expiresAt)
    {
        public T Value { get; } = value;
        public TimeSpan ExpiresAt { get; } = expiresAt;
    }
}

/// <summary>
/// Joins checks of the same plate at the same moment, so that they make one request. One person who leaves
/// does not stop it for the others: it runs to its end, inside the time limit of the live client.
/// </summary>
public sealed class SharedLookups<T>
    where T : class
{
    private readonly ConcurrentDictionary<string, Lazy<Task<T?>>> _running = new(StringComparer.Ordinal);

    public Task<T?> GetAsync(string key, Func<Task<T?>> read, CancellationToken ct) =>
        _running.GetOrAdd(key, _ => new Lazy<Task<T?>>(() => RunAsync(key, read))).Value.WaitAsync(ct);

    private async Task<T?> RunAsync(string key, Func<Task<T?>> read)
    {
        try
        {
            return await read();
        }
        finally
        {
            _running.TryRemove(key, out _);
        }
    }
}

/// <summary>Marks each new answer with the time it came, so the page can say how old a kept one is.</summary>
public sealed class CachingDvlaVesClient(
    IDvlaVesClient inner,
    IVehicleResponseCache cache,
    TimeProvider? timeProvider = null,
    SharedLookups<DvlaVehicleRecord>? shared = null,
    ILookupCount? visitor = null) : IDvlaVesClient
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

        // Before joining others, so that each visitor who asks for a car that is not kept has it counted.
        if (visitor?.TryCount(key) == false)
        {
            throw new ProviderException("DVLA", ProviderFailure.DailyLimit);
        }

        return await _shared.GetAsync(key, () => ReadAsync(key), ct);
    }

    private readonly SharedLookups<DvlaVehicleRecord> _shared = shared ?? new();

    private async Task<DvlaVehicleRecord?> ReadAsync(string key)
    {
        // Another check of this plate may have finished a moment ago.
        if (cache.TryGetDvla(key, out var cached))
        {
            return cached;
        }

        var live = await inner.LookupVehicleAsync(key, CancellationToken.None);
        live = live is null ? null : live with { FetchedAtUtc = (timeProvider ?? TimeProvider.System).GetUtcNow() };
        cache.SetDvla(key, live);
        return live;
    }
}

/// <inheritdoc cref="CachingDvlaVesClient"/>
public sealed class CachingDvsaMotClient(
    IDvsaMotClient inner,
    IVehicleResponseCache cache,
    TimeProvider? timeProvider = null,
    SharedLookups<DvsaMotProfile>? shared = null,
    ILookupCount? visitor = null) : IDvsaMotClient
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

        // Before joining others, so that each visitor who asks for a car that is not kept has it counted.
        if (visitor?.TryCount(key) == false)
        {
            throw new ProviderException("DVSA", ProviderFailure.DailyLimit);
        }

        return await _shared.GetAsync(key, () => ReadAsync(key), ct);
    }

    private readonly SharedLookups<DvsaMotProfile> _shared = shared ?? new();

    private async Task<DvsaMotProfile?> ReadAsync(string key)
    {
        if (cache.TryGetMotProfile(key, out var cached))
        {
            return cached;
        }

        var live = await inner.GetVehicleMotProfileAsync(key, CancellationToken.None);
        live = live is null ? null : live with { FetchedAtUtc = (timeProvider ?? TimeProvider.System).GetUtcNow() };
        cache.SetMotProfile(key, live);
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
