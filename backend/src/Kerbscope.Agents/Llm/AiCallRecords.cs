using System.Diagnostics;
using System.Globalization;

namespace Kerbscope.Agents.Llm;

/// <summary>
/// The steps that call the AI, each with the version of its instruction text. A caller names its step in
/// <see cref="Microsoft.Extensions.AI.ChatOptions.AdditionalProperties"/> under <see cref="Property"/>. Only these
/// can reach a record, so no other text can.
/// </summary>
public sealed record AiStep
{
    public const string Property = "step";

    /// <summary>The person's own cancellation token, which tells their leaving from our time limit.</summary>
    public const string PersonTokenProperty = "person";

    private AiStep(string name, int instructionsVersion) => (Name, InstructionsVersion) = (name, instructionsVersion);

    /// <summary>Raise the version when you change the text: <c>AiCallRecordTests</c> fails until you do.</summary>
    public static AiStep ChooseSpecialist { get; } = new("choose-specialist", 1);

    /// <summary>The same choice, which also writes a follow-up out again (#673). Its own name, so the records tell them apart.</summary>
    public static AiStep ChooseSpecialistAndRewrite { get; } = new("choose-specialist-and-rewrite", 1);

    /// <summary>Raise the version when you change the text: <c>AiCallRecordTests</c> fails until you do.</summary>
    public static AiStep ChooseFacts { get; } = new("choose-facts", 1);

    /// <summary>Each call of the agent with tools (#674).</summary>
    public static AiStep LookUp { get; } = new("look-up", 2);

    /// <summary>One call that reads every guide (#674).</summary>
    public static AiStep ReadGuides { get; } = new("read-guides", 2);

    /// <summary>Writes search questions for the guides (#674).</summary>
    public static AiStep WriteSearches { get; } = new("write-searches", 1);

    /// <summary>One call that reads the guides that the search found (#674).</summary>
    public static AiStep ReadFoundGuides { get; } = new("read-found-guides", 2);

    public string Name { get; }

    public int InstructionsVersion { get; }
}

/// <summary>How an AI call ended.</summary>
public enum AiResult
{
    /// <summary>The whole reply arrived. It may still be one that we could not use.</summary>
    Answered,

    /// <summary>The model would not answer.</summary>
    Refused,

    /// <summary>The model stopped before the end of its reply, for example at its token limit.</summary>
    StoppedEarly,

    /// <summary>The person left, or the reply was no longer read.</summary>
    Cancelled,

    /// <summary>We stopped waiting: our own time limit ended the call.</summary>
    TimedOut,

    /// <summary>The AI service or the way to it failed, or the daily total could not be read.</summary>
    Failed,

    /// <summary>The money for today is spent, so no call was made.</summary>
    DailyLimit,

    /// <summary>Money remains, but other calls had set it aside, so no call was made.</summary>
    Busy,

    /// <summary>This visitor's questions for today were used up, so no call was made.</summary>
    VisitorLimit
}

/// <summary>All that is kept about one AI call (#267). No question, plate, reply or error text has a place here.</summary>
public sealed record AiCall(
    AiStep? Step,
    string Model,
    long? TokensIn,
    long? TokensOut,
    decimal Pounds,
    decimal Dollars,
    DateTimeOffset Started,
    TimeSpan Time,
    AiResult Result);

/// <summary>
/// Writes one span for each AI call, in Langfuse's names
/// (https://langfuse.com/integrations/native/opentelemetry). It has a source of its own, which only the sender to
/// Langfuse listens to.
/// </summary>
public sealed class AiCallRecords(string sourceName = AiCallRecords.DefaultSourceName) : IDisposable
{
    public const string DefaultSourceName = "Kerbscope.AiCalls";

    private readonly ActivitySource _source = new(sourceName);
    private readonly Lock _lock = new();
    private readonly Dictionary<AiResult, DateOnly> _recordedOn = [];

    public string SourceName => _source.Name;

    /// <summary>
    /// True for the first call of this result in this UK day, since the server started. For calls that were
    /// not made: one visitor could else cause thousands of records in a day.
    /// </summary>
    public bool IsFirstToday(AiResult result, DateOnly ukDay)
    {
        lock (_lock)
        {
            if (_recordedOn.TryGetValue(result, out var last) && last >= ukDay)
            {
                return false;
            }

            _recordedOn[result] = ukDay;
            return true;
        }
    }

    public void Record(AiCall call)
    {
        ArgumentNullException.ThrowIfNull(call);

        // A record has no parent: its parent would be a web request, which is not sent.
        var before = Activity.Current;
        Activity.Current = null;
        try
        {
            using var span = _source.StartActivity(
                ActivityKind.Client, startTime: call.Started, name: call.Step?.Name ?? "other");
            if (span is null)
            {
                return;
            }

            // Every field that leaves our server is here, and a test holds the list.
            span.SetTag("langfuse.observation.type", "generation");
            span.SetTag("langfuse.observation.model.name", call.Model);
            if (call is { TokensIn: { } tokensIn, TokensOut: { } tokensOut })
            {
                span.SetTag(
                    "langfuse.observation.usage_details",
                    string.Create(CultureInfo.InvariantCulture, $"{{\"input\":{tokensIn},\"output\":{tokensOut}}}"));
            }

            span.SetTag("langfuse.observation.cost_details", $"{{\"total\":{Number(call.Dollars)}}}");
            if (call.Step is { } step)
            {
                span.SetTag(
                    "langfuse.observation.metadata.instructions_version",
                    step.InstructionsVersion.ToString(CultureInfo.InvariantCulture));
            }

            span.SetTag("langfuse.observation.metadata.cost_pounds", Number(call.Pounds));
            span.SetTag("langfuse.observation.metadata.result", Word(call.Result));
            span.SetEndTime((call.Started + call.Time).UtcDateTime);
        }
        finally
        {
            Activity.Current = before;
        }
    }

    private static string Number(decimal amount) => amount.ToString("0.########", CultureInfo.InvariantCulture);

    private static string Word(AiResult result) => result switch
    {
        AiResult.Answered => "answered",
        AiResult.Refused => "refused",
        AiResult.StoppedEarly => "stopped_early",
        AiResult.Cancelled => "cancelled",
        AiResult.TimedOut => "timed_out",
        AiResult.Failed => "failed",
        AiResult.DailyLimit => "daily_limit",
        AiResult.Busy => "busy",
        AiResult.VisitorLimit => "visitor_limit",
        _ => throw new ArgumentOutOfRangeException(nameof(result))
    };

    public void Dispose() => _source.Dispose();
}
