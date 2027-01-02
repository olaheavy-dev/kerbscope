using System.Globalization;
using System.Threading.RateLimiting;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Interfaces;
using Kerbscope.Core.Verifiers;
using Microsoft.AspNetCore.RateLimiting;

namespace Kerbscope.Api;

/// <summary>What one visitor may ask for, from the "VisitorLimits" settings (#62).</summary>
public sealed class VisitorLimitOptions
{
    public const string SectionName = "VisitorLimits";

    /// <summary>Car checks and questions that can come at once, before the wait for the next one.</summary>
    public int Burst { get; set; } = 20;

    public int SecondsPerExtra { get; set; } = 3;

    /// <summary>Car checks and questions that can run at the same time.</summary>
    public int AtOnce { get; set; } = 4;

    public int Waiting { get; set; } = 4;

    /// <summary>After these, a question is answered without the paid AI. It is not refused.</summary>
    public int AiQuestionsPerDay { get; set; } = 100;

    public int CarChecksPerDay { get; set; } = 300;

    public int RatingsPerDay { get; set; } = 100;

    /// <summary>
    /// The most visitors counted at once, so the counts cannot fill the memory. Past it, the one that has been
    /// quiet for longest is forgotten, and starts again at zero if it comes back. This caps the daily counts
    /// only. .NET's burst counters go after about 13 seconds without use, so their memory follows the number of
    /// new addresses each second (about 0.8 KB each). B3 measures this on the server's memory limit.
    /// </summary>
    public int MostVisitors { get; set; } = 50_000;

    public void Validate()
    {
        if (Burst < 1 || SecondsPerExtra < 1 || AtOnce < 1 || MostVisitors < 1)
        {
            throw new InvalidOperationException(
                "VisitorLimits: Burst, SecondsPerExtra, AtOnce and MostVisitors must be 1 or more.");
        }

        if (Waiting < 0 || AiQuestionsPerDay < 0 || CarChecksPerDay < 0 || RatingsPerDay < 0)
        {
            throw new InvalidOperationException(
                "VisitorLimits: Waiting, AiQuestionsPerDay, CarChecksPerDay and RatingsPerDay must be 0 or more.");
        }
    }
}

public enum VisitorAction
{
    CarCheck,
    Question,
    Rating,
    /// <summary>
    /// Saving, listing, opening and deleting what a person keeps. It has the limits on how fast, and no daily
    /// refusal of its own. A save of a car that needs a new lookup counts as a car check
    /// (<see cref="VisitorLookups"/>).
    /// </summary>
    Save
}

/// <summary>Put on an endpoint to count its requests against the visitor's limits.</summary>
public sealed record VisitorLimit(VisitorAction Action)
{
    /// <summary>
    /// Our web server checks a car just before it saves it, for our short answer, and says so with this header
    /// (frontend/src/lib/saved/saveCar.ts). That check is part of the save (#586). Only our web server can reach the
    /// API, and it never passes on a browser's own.
    /// </summary>
    internal const string ForSaveHeader = "X-Kerbscope-For-Save";

    /// <summary>What this request counts as, or null when it has no limit.</summary>
    internal static VisitorAction? ActionOf(HttpContext context) =>
        context.GetEndpoint()?.Metadata.GetMetadata<VisitorLimit>()?.Action switch
        {
            VisitorAction.CarCheck when context.Request.Headers.ContainsKey(ForSaveHeader) => VisitorAction.Save,
            var action => action
        };
}

/// <summary>
/// The counts of one UK day, in memory, so a restart starts them again. .NET's fixed window limiter cannot do
/// this: its window starts with the first request, not at midnight in London. A list holds the visitors with
/// the quietest one last, so every step takes the same time however many are counted.
/// </summary>
public sealed class VisitorDays(VisitorLimitOptions options, TimeProvider timeProvider)
{
    /// <summary>For requests with no code.</summary>
    public const string SharedKey = "shared";

    private static readonly TimeZoneInfo UkTimeZone = TimeZoneInfo.FindSystemTimeZoneById("Europe/London");

    private enum Count
    {
        CarChecks,
        Ratings,
        AiQuestions
    }

    private sealed record Visitor(string Key, int[] Counts);

    private readonly Lock _lock = new();
    private readonly Dictionary<string, LinkedListNode<Visitor>> _visitors = new(StringComparer.Ordinal);
    private readonly LinkedList<Visitor> _newestFirst = new();
    private int[] _shared = new int[3];
    private DateOnly _day;

    /// <summary>How many visitors are counted now.</summary>
    public int Counted
    {
        get
        {
            lock (_lock)
            {
                return _visitors.Count;
            }
        }
    }

    /// <summary>A request from this visitor, so it is not the quietest one.</summary>
    public void Touch(string key)
    {
        lock (_lock)
        {
            StartNewDay();
            Find(key);
        }
    }

    /// <summary>Only looks, so it takes no place for a new visitor.</summary>
    public bool HasRoom(string key, VisitorAction action)
    {
        var count = CountOf(action);
        lock (_lock)
        {
            StartNewDay();
            return (Find(key)?[(int)count] ?? 0) < MostOf(count);
        }
    }

    public bool TryCount(string key, VisitorAction action) => TryAdd(key, CountOf(action)) is not null;

    /// <returns>What to give back to <see cref="UncountAiQuestion"/>, or null when there is no room.</returns>
    public int[]? TryCountAiQuestion(string key) => TryAdd(key, Count.AiQuestions);

    /// <summary>
    /// Takes back from the same counts that were added to. A visitor forgotten since then, or yesterday's counts,
    /// are no longer read, so nothing is given back twice.
    /// </summary>
    public void UncountAiQuestion(int[] counted)
    {
        ArgumentNullException.ThrowIfNull(counted);
        lock (_lock)
        {
            counted[(int)Count.AiQuestions]--;
        }
    }

    public TimeSpan UntilMidnight()
    {
        var tomorrow = JevVerifiers.GetUkToday(timeProvider).AddDays(1).ToDateTime(TimeOnly.MinValue);
        return TimeZoneInfo.ConvertTimeToUtc(tomorrow, UkTimeZone) - timeProvider.GetUtcNow().UtcDateTime;
    }

    private static Count CountOf(VisitorAction action) => action switch
    {
        VisitorAction.CarCheck => Count.CarChecks,
        VisitorAction.Rating => Count.Ratings,
        // A question has no daily refusal. Only its paid AI is counted, when it is about to be used.
        _ => throw new ArgumentOutOfRangeException(nameof(action))
    };

    private int MostOf(Count count) => count switch
    {
        Count.CarChecks => options.CarChecksPerDay,
        Count.Ratings => options.RatingsPerDay,
        _ => options.AiQuestionsPerDay
    };

    private int[]? TryAdd(string key, Count count)
    {
        lock (_lock)
        {
            StartNewDay();
            var counts = CountsFor(key);
            if (counts[(int)count] >= MostOf(count))
            {
                return null;
            }

            counts[(int)count]++;
            return counts;
        }
    }

    /// <returns>This visitor's counts, now the newest, or null when it is not counted.</returns>
    private int[]? Find(string key)
    {
        if (key == SharedKey)
        {
            return _shared;
        }

        if (!_visitors.TryGetValue(key, out var node))
        {
            return null;
        }

        _newestFirst.Remove(node);
        _newestFirst.AddFirst(node);
        return node.Value.Counts;
    }

    private int[] CountsFor(string key)
    {
        if (Find(key) is { } known)
        {
            return known;
        }

        if (_visitors.Count >= options.MostVisitors)
        {
            _visitors.Remove(_newestFirst.Last!.Value.Key);
            _newestFirst.RemoveLast();
        }

        var visitor = new Visitor(key, new int[3]);
        _visitors.Add(key, _newestFirst.AddFirst(visitor));
        return visitor.Counts;
    }

    private void StartNewDay()
    {
        var today = JevVerifiers.GetUkToday(timeProvider);
        if (today == _day)
        {
            return;
        }

        _day = today;
        _visitors.Clear();
        _newestFirst.Clear();
        _shared = new int[3];
    }
}

/// <summary>
/// The visitor's code, which our web server makes from the address (frontend/src/lib/api/visitor.ts). Nothing
/// here logs it or saves it. Only our web server can reach the API, so only it can set the header.
/// </summary>
internal static class VisitorCode
{
    private const string Header = "X-Kerbscope-Visitor";
    public static string KeyOf(HttpContext context)
    {
        var sent = context.Request.Headers[Header];
        var code = sent is [{ Length: 64 } one] && one.All(c => c is (>= '0' and <= '9') or (>= 'a' and <= 'f')) ? one : null;
        return code ?? VisitorDays.SharedKey;
    }
}

/// <summary>One request's place among the visitor's questions with the paid AI.</summary>
internal sealed class VisitorPaidQuestion(IHttpContextAccessor requests, VisitorDays days) : IPaidQuestionCount
{
    private readonly Lock _lock = new();
    private int[]? _counted;
    private int _calls;

    public bool TryCount()
    {
        lock (_lock)
        {
            if (_counted is null)
            {
                // Outside a request there is no visitor to count.
                if (requests.HttpContext is not { } context) return true;
                _counted = days.TryCountAiQuestion(VisitorCode.KeyOf(context));
                if (_counted is null) return false;
            }

            _calls++;
            return true;
        }
    }

    public void Uncount()
    {
        lock (_lock)
        {
            if (_counted is null || --_calls > 0) return;
            days.UncountAiQuestion(_counted);
            _counted = null;
        }
    }
}

/// <summary>
/// The cars that one request asks DVLA or DVSA about. Each new one is a car check, once, unless the request is a
/// car check, which the limiter has counted already.
/// </summary>
internal sealed class VisitorLookups(IHttpContextAccessor requests, VisitorDays days) : ILookupCount
{
    private static readonly object StateItem = new();

    private sealed class State
    {
        public HashSet<string> Cars { get; } = new(StringComparer.Ordinal);
        public bool IsRefused { get; set; }
    }

    public bool IsRefused => requests.HttpContext?.Items[StateItem] is State { IsRefused: true };

    public bool TryCount(string normalisedReg)
    {
        // Outside a request there is no visitor to count.
        if (requests.HttpContext is not { } context ||
            VisitorLimit.ActionOf(context) is VisitorAction.CarCheck)
        {
            return true;
        }

        if (context.Items[StateItem] is not State state)
        {
            context.Items[StateItem] = state = new State();
        }

        lock (state)
        {
            if (state.Cars.Contains(normalisedReg))
            {
                return true;
            }

            if (!days.TryCount(VisitorCode.KeyOf(context), VisitorAction.CarCheck))
            {
                state.IsRefused = true;
                return false;
            }

            state.Cars.Add(normalisedReg);
            return true;
        }
    }
}

/// <summary>Limits for each visitor (#62), with .NET's rate limiter.</summary>
internal static class VisitorLimits
{
    private const string Busy = "You have asked a lot in a short time. Wait a moment and try again.";
    private const string NoMoreRatings = "You have reached today's limit for ratings. You can rate more answers after midnight.";

    public static void AddVisitorLimits(this WebApplicationBuilder builder)
    {
        var options = new VisitorLimitOptions();
        builder.Configuration.GetSection(VisitorLimitOptions.SectionName).Bind(options);
        options.Validate();

        builder.Services.AddSingleton(options);
        builder.Services.AddSingleton<VisitorDays>();
        builder.Services.AddHttpContextAccessor();
        builder.Services.AddScoped<IPaidQuestionCount, VisitorPaidQuestion>();
        builder.Services.AddSingleton<ILookupCount, VisitorLookups>();

        builder.Services.AddRateLimiter(limiter => limiter.OnRejected = RefuseAsync);
        builder.Services.AddOptions<RateLimiterOptions>().Configure<VisitorDays>((limiter, days) =>
            // In this order, so a refusal takes nothing from the limits after it. The middleware asks a second
            // time, and waits, when the first answer is no.
            limiter.GlobalLimiter = PartitionedRateLimiter.CreateChained(
                new DailyLimit(days, takes: false),
                AtOnce(options),
                Burst(options),
                new DailyLimit(days, takes: true)));
    }

    /// <summary>A question, a car check or a save, or nothing to limit.</summary>
    private static bool IsAskedOften(HttpContext context) =>
        VisitorLimit.ActionOf(context) is not (null or VisitorAction.Rating);

    private static PartitionedRateLimiter<HttpContext> AtOnce(VisitorLimitOptions options) =>
        PartitionedRateLimiter.Create<HttpContext, string>(context => IsAskedOften(context)
            ? RateLimitPartition.GetConcurrencyLimiter(VisitorCode.KeyOf(context), _ => new ConcurrencyLimiterOptions
            {
                PermitLimit = options.AtOnce,
                QueueLimit = options.Waiting,
                QueueProcessingOrder = QueueProcessingOrder.OldestFirst
            })
            : RateLimitPartition.GetNoLimiter(string.Empty));

    private static PartitionedRateLimiter<HttpContext> Burst(VisitorLimitOptions options) =>
        PartitionedRateLimiter.Create<HttpContext, string>(context => IsAskedOften(context)
            ? RateLimitPartition.GetTokenBucketLimiter(VisitorCode.KeyOf(context), _ => new TokenBucketRateLimiterOptions
            {
                TokenLimit = options.Burst,
                TokensPerPeriod = 1,
                ReplenishmentPeriod = TimeSpan.FromSeconds(options.SecondsPerExtra),
                QueueLimit = 0
            })
            : RateLimitPartition.GetNoLimiter(string.Empty));

    private static async ValueTask RefuseAsync(OnRejectedContext refused, CancellationToken ct)
    {
        var context = refused.HttpContext;
        var words = Busy;
        if (refused.Lease.TryGetMetadata(DailyLimit.Words, out var daily))
        {
            words = daily;
        }

        // The limit on how many run at once cannot say how long, so it gets the burst's time.
        if (!refused.Lease.TryGetMetadata(MetadataName.RetryAfter, out var wait))
        {
            wait = TimeSpan.FromSeconds(context.RequestServices.GetRequiredService<VisitorLimitOptions>().SecondsPerExtra);
        }

        context.Response.Headers.RetryAfter =
            Math.Max(1, Math.Ceiling(wait.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
        context.Response.Headers.CacheControl = "no-store";
        context.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        await context.Response.WriteAsJsonAsync(new { error = words }, ct);
    }

    /// <summary>
    /// A day's car checks or ratings. The first one in the chain only looks, and the last one counts, so a
    /// request that another limit refuses is not counted.
    /// </summary>
    private sealed class DailyLimit(VisitorDays days, bool takes) : PartitionedRateLimiter<HttpContext>
    {
        public static readonly MetadataName<string> Words = MetadataName.Create<string>("VisitorLimitWords");

        public override RateLimiterStatistics? GetStatistics(HttpContext resource) => null;

        protected override RateLimitLease AttemptAcquireCore(HttpContext resource, int permitCount)
        {
            var action = VisitorLimit.ActionOf(resource);
            if (action is null)
            {
                return Lease.Given;
            }

            var key = VisitorCode.KeyOf(resource);
            days.Touch(key);
            if (action is VisitorAction.Question or VisitorAction.Save)
            {
                return Lease.Given;
            }

            var isAllowed = takes ? days.TryCount(key, action.Value) : days.HasRoom(key, action.Value);
            return isAllowed
                ? Lease.Given
                : new Lease(action is VisitorAction.CarCheck ? ProviderException.NoMoreCarChecks : NoMoreRatings, days.UntilMidnight());
        }

        protected override ValueTask<RateLimitLease> AcquireAsyncCore(HttpContext resource, int permitCount, CancellationToken cancellationToken) =>
            ValueTask.FromResult(AttemptAcquireCore(resource, permitCount));

        private sealed class Lease(string? words, TimeSpan wait) : RateLimitLease
        {
            public static readonly Lease Given = new(null, TimeSpan.Zero);

            public override bool IsAcquired => words is null;

            public override IEnumerable<string> MetadataNames =>
                words is null ? [] : [Words.Name, MetadataName.RetryAfter.Name];

            public override bool TryGetMetadata(string metadataName, out object? metadata)
            {
                metadata = words is null ? null
                    : metadataName == Words.Name ? words
                    : metadataName == MetadataName.RetryAfter.Name ? wait
                    : null;
                return metadata is not null;
            }
        }
    }
}
