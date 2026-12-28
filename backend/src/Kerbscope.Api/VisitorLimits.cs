using System.Globalization;
using System.Threading.RateLimiting;
using Kerbscope.Agents.Llm;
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

    /// <summary>After this many visitors in a day, new ones share one count, so the counts cannot fill the memory.</summary>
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
    Rating
}

/// <summary>Put on an endpoint to count its requests against the visitor's limits.</summary>
public sealed record VisitorLimit(VisitorAction Action);

/// <summary>
/// The counts of one UK day, in memory, so a restart starts them again. .NET's fixed window limiter cannot do
/// this: its window starts with the first request, not at midnight in London.
/// </summary>
public sealed class VisitorDays(VisitorLimitOptions options, TimeProvider timeProvider)
{
    /// <summary>For requests with no code, and for new visitors once the most are counted.</summary>
    public const string SharedKey = "shared";

    private static readonly TimeZoneInfo UkTimeZone = TimeZoneInfo.FindSystemTimeZoneById("Europe/London");

    private enum Count
    {
        CarChecks,
        Ratings,
        AiQuestions
    }

    private readonly Lock _lock = new();
    private readonly Dictionary<string, int[]> _visitors = new(StringComparer.Ordinal);
    private readonly int[] _shared = new int[3];
    private DateOnly _day;

    /// <returns>The key that this code is counted under.</returns>
    public string KeyFor(string? code)
    {
        if (code is null)
        {
            return SharedKey;
        }

        lock (_lock)
        {
            StartNewDay();
            if (!_visitors.ContainsKey(code))
            {
                if (_visitors.Count >= options.MostVisitors)
                {
                    return SharedKey;
                }

                _visitors.Add(code, new int[3]);
            }

            return code;
        }
    }

    public bool HasRoom(string key, VisitorAction action) => Read(CountOf(action), key) < MostOf(CountOf(action));

    public bool TryCount(string key, VisitorAction action) => TryAdd(key, CountOf(action));

    public bool TryCountAiQuestion(string key) => TryAdd(key, Count.AiQuestions);

    public void UncountAiQuestion(string key)
    {
        lock (_lock)
        {
            StartNewDay();
            var counts = CountsFor(key);
            counts[(int)Count.AiQuestions] = Math.Max(0, counts[(int)Count.AiQuestions] - 1);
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

    private int Read(Count count, string key)
    {
        lock (_lock)
        {
            StartNewDay();
            return CountsFor(key)[(int)count];
        }
    }

    private bool TryAdd(string key, Count count)
    {
        lock (_lock)
        {
            StartNewDay();
            var counts = CountsFor(key);
            if (counts[(int)count] >= MostOf(count))
            {
                return false;
            }

            counts[(int)count]++;
            return true;
        }
    }

    private int[] CountsFor(string key)
    {
        if (key == SharedKey)
        {
            return _shared;
        }

        // A request that began yesterday can count after midnight, so its visitor may not be there.
        if (!_visitors.TryGetValue(key, out var counts))
        {
            if (_visitors.Count >= options.MostVisitors)
            {
                return _shared;
            }

            _visitors.Add(key, counts = new int[3]);
        }

        return counts;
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
        Array.Clear(_shared);
    }
}

/// <summary>
/// The visitor's code, which our web server makes from the address (frontend/src/lib/api/visitor.ts). Nothing
/// here logs it or saves it. Only our web server can reach the API, so only it can set the header.
/// </summary>
internal static class VisitorCode
{
    private const string Header = "X-Kerbscope-Visitor";
    private static readonly object KeyItem = new();

    /// <summary>The same key for the whole of one request.</summary>
    public static string KeyOf(HttpContext context)
    {
        if (context.Items[KeyItem] is string known)
        {
            return known;
        }

        var sent = context.Request.Headers[Header];
        var code = sent is [{ Length: 64 } one] && one.All(c => c is (>= '0' and <= '9') or (>= 'a' and <= 'f')) ? one : null;
        var key = context.RequestServices.GetRequiredService<VisitorDays>().KeyFor(code);
        context.Items[KeyItem] = key;
        return key;
    }
}

/// <summary>One request's place among the visitor's questions with the paid AI.</summary>
internal sealed class VisitorPaidQuestion(IHttpContextAccessor requests, VisitorDays days) : IPaidQuestionCount
{
    private string? _countedFor;

    public bool IsCounted => _countedFor is not null;

    public bool TryCount()
    {
        // Outside a request there is no visitor to count.
        if (IsCounted || requests.HttpContext is not { } context)
        {
            return true;
        }

        var key = VisitorCode.KeyOf(context);
        if (!days.TryCountAiQuestion(key))
        {
            return false;
        }

        _countedFor = key;
        return true;
    }

    public void Uncount()
    {
        if (_countedFor is { } key)
        {
            days.UncountAiQuestion(key);
            _countedFor = null;
        }
    }
}

/// <summary>Limits for each visitor (#62), with .NET's rate limiter.</summary>
internal static class VisitorLimits
{
    private const string Busy = "You have asked a lot in a short time. Wait a moment and try again.";
    private const string NoMoreCarChecks = "You have reached today's limit for car checks. It starts again at midnight.";
    private const string NoMoreRatings = "You have reached today's limit for ratings. It starts again at midnight.";

    public static void AddVisitorLimits(this WebApplicationBuilder builder)
    {
        var options = new VisitorLimitOptions();
        builder.Configuration.GetSection(VisitorLimitOptions.SectionName).Bind(options);
        options.Validate();

        builder.Services.AddSingleton(options);
        builder.Services.AddSingleton<VisitorDays>();
        builder.Services.AddHttpContextAccessor();
        builder.Services.AddScoped<IPaidQuestionCount, VisitorPaidQuestion>();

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

    /// <summary>A question or a car check, or nothing to limit.</summary>
    private static bool IsAskedOften(HttpContext context) =>
        context.GetEndpoint()?.Metadata.GetMetadata<VisitorLimit>() is { Action: not VisitorAction.Rating };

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
            var action = resource.GetEndpoint()?.Metadata.GetMetadata<VisitorLimit>()?.Action;
            if (action is not (VisitorAction.CarCheck or VisitorAction.Rating))
            {
                return Lease.Given;
            }

            var key = VisitorCode.KeyOf(resource);
            var isAllowed = takes ? days.TryCount(key, action.Value) : days.HasRoom(key, action.Value);
            return isAllowed
                ? Lease.Given
                : new Lease(action is VisitorAction.CarCheck ? NoMoreCarChecks : NoMoreRatings, days.UntilMidnight());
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
