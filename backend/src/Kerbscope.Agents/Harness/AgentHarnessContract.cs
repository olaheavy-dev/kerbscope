using Kerbscope.Agents.Finding;
using System.Text.Json.Serialization;
using Kerbscope.Core.Models;
using Kerbscope.Core.Rag;

namespace Kerbscope.Agents.Harness;

public sealed record AgentDefinition(
    string Id,
    string Name,
    string Role,
    string Instructions,
    IReadOnlySet<string> AllowedTools);

/// <summary>
/// One question that the person asked earlier in the open chat (#63). It is untrusted text: it only helps the AI to
/// understand the new question. <see cref="EarlierQuestions"/> has its limits.
/// </summary>
/// <param name="Question">The person's words, or the words on the button that they pressed.</param>
/// <param name="Topic">What its answer was about.</param>
/// <param name="FactIds">Which checked facts its answer showed, by id and never by value.</param>
/// <param name="RegistrationNumber">The car that it was about. A question about another car is not used.</param>
/// <param name="GoesOnFrom">
/// The number in this list, from 1, of the question that says what this one was about. It comes from
/// <see cref="AgentRunResult.GoesOnFrom"/> of its answer. None when the question started something new, or when nobody knows.
/// </param>
public sealed record EarlierQuestion(
    string Question,
    HelpTopic? Topic = null,
    IReadOnlyList<string>? FactIds = null,
    string? RegistrationNumber = null,
    int? GoesOnFrom = null)
{
    /// <summary>Its own number in the list that was sent.</summary>
    internal int Number { get; init; }
}

public sealed record CraCheckInput(
    DateOnly PurchaseDate,
    DateOnly FaultReportedDate,
    [property: JsonRequired] SellerType SellerType,
    [property: JsonRequired] PaymentMethod PaymentMethod,
    decimal? CashPriceGbp = null);

/// <summary>What a person can choose when no AI could choose for them. The page shows one button for each.</summary>
public enum HelpTopic
{
    History,
    Quote,
    Rights,
    Letter
}

/// <param name="Topic">
/// Set when the person pressed a button that says what they need. The question then goes straight to that
/// specialist and no AI chooses.
/// </param>
/// <param name="DealerLetter">
/// True only when the person pressed the letter button on a finished rights check. Only then may a letter quote buyer rights law,
/// because typed words do not reliably say who a letter is for.
/// </param>
/// <param name="History">The last questions of the open chat, oldest first. Nothing saves them.</param>
/// <param name="RecallQuestion">
/// True when the page read the words as a question about safety recalls. An answer about the car's history then
/// gives its place to the page's recall card: see <see cref="AgentRunResult.ShowsRecallCard"/>.
/// </param>
public sealed record AgentRunRequest(
    string Message,
    string? RegistrationNumber = null,
    IReadOnlyList<QuoteLineItem>? QuoteItems = null,
    CraCheckInput? CraInput = null,
    IReadOnlyList<EarlierQuestion>? History = null,
    bool DealerLetter = false,
    HelpTopic? Topic = null,
    bool RecallQuestion = false)
{
    /// <summary>
    /// The earlier question that the AI linked, or the start of its chain. The AI can link the wrong one, so the harness
    /// decides what it may do. Only <c>SpecialistChooser</c> finds it, so a caller cannot send it.
    /// </summary>
    internal EarlierQuestion? Follows { get; init; }

    /// <summary>
    /// This question written out again with the subject of <see cref="Follows"/>, by an AI (#673). It only finds
    /// passages of our guides. Nobody sees it, it does not choose which parts of a passage show, and it never looks up a car or a
    /// fault code. Null means: search for the question as typed.
    /// </summary>
    internal string? SearchText { get; init; }
}

public sealed record AgentHandoff(
    string FromAgent,
    string ToAgent,
    string ToAgentId,
    string Intent,
    string ReasonCode);

public sealed record AgentToolReceipt(
    string ToolName,
    bool Succeeded,
    string Summary,
    DateTimeOffset ExecutedAt);

public sealed record AgentRunEvent(
    Guid RunId,
    string AgentName,
    string Type,
    DateTimeOffset OccurredAt,
    IReadOnlyDictionary<string, object?> Data);

public static class AgentRunEventTypes
{
    public const string Started = "run-started";
    public const string HandoffPublished = "handoff-published";
    public const string ContextCreated = "context-created";
    public const string ToolExecuted = "tool-executed";
    public const string TextDelta = "text-delta";
    public const string PolicyBlocked = "policy-blocked";
    public const string EvidenceUnavailable = "evidence-unavailable";
    public const string VerificationCompleted = "verification-completed";
    public const string Completed = "run-completed";
}

public static class AgentRunStatuses
{
    public const string Completed = "Completed";
    public const string PolicyBlocked = "PolicyBlocked";
    public const string EvidenceUnavailable = "EvidenceUnavailable";

    /// <summary>Nothing was checked, because the person must first say what they need.</summary>
    public const string TopicNeeded = "TopicNeeded";

    /// <summary>The question is not about used cars, so nothing was checked.</summary>
    public const string OffTopic = "OffTopic";

    /// <summary>Only a hello, a thank you or a goodbye, so nothing was checked.</summary>
    public const string Greeting = "Greeting";

    /// <summary>The visitor has no car check left for the car, so the reply only says that (#62).</summary>
    public const string LimitReached = "LimitReached";

    /// <summary>False for the replies that checked nothing. They are not saved to a case.</summary>
    public static bool IsAnswer(string status) => status is not (TopicNeeded or OffTopic or Greeting or LimitReached);
}

/// <summary>
/// Exactly what saving one answer keeps, with the server's seal over it (#563). The page sends it back as it got
/// it. It names no person. The server alone makes the seal, so nobody can save words that Kerbscope did not say.
/// </summary>
/// <param name="RegistrationNumber">Without spaces, and empty for a question about no car.</param>
/// <param name="Summary">The words that the person saw. A short note when they saw the recall card (#364).</param>
public sealed record SealedAnswer(
    DateTimeOffset MadeAt,
    Guid RunId,
    string RegistrationNumber,
    string Question,
    string AgentId,
    string AgentName,
    string Intent,
    string ReasonCode,
    string Status,
    string Summary,
    bool RequiresHumanApproval,
    string? DraftLetter,
    string Seal);

public sealed record AgentRunResult(
    Guid RunId,
    AgentHandoff Handoff,
    string Status,
    string Summary,
    IReadOnlyList<string> EffectiveTools,
    IReadOnlyList<AgentToolReceipt> ToolReceipts,
    IReadOnlyList<RagCitation> Citations,
    bool RequiresHumanApproval,
    string? ApprovalNote,
    IReadOnlyList<AgentRunEvent> Events,
    string? DraftLetter = null,
    string SynthesisMode = "deterministic-fallback",
    string? ModelId = null,
    bool VerificationPassed = true,
    string VerificationReasonCode = "deterministic-tool-summary")
{
    /// <summary>For the trial's report (#674): what the AI found, or null when today's path answered.</summary>
    internal FoundAnswer? Found { get; init; }

    /// <summary>For the trial's report (#674): the facts that had to show, whatever an AI chose.</summary>
    internal IReadOnlyList<string> MustShow { get; init; } = [];

    /// <summary>The ids of the facts that <see cref="Summary"/> shows. A rating keeps these, never the words.</summary>
    public IReadOnlyList<string> FactIds { get; init; } = [];

    /// <summary>The passages that <see cref="Summary"/> shows, for the page to draw with the full text behind them (#539).</summary>
    public IReadOnlyList<GuidePassage> Guides { get; init; } = [];

    /// <summary>
    /// The fact of the earlier question that this one goes on from (#590). When it comes first, <see cref="Summary"/> holds
    /// it too. When it stands under the answer, only this does.
    /// </summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public EarlierFact? Earlier { get; init; }

    /// <summary>
    /// The number, from 1, of the question in <see cref="AgentRunRequest.History"/> that says what this one was about. Null
    /// when no fact of an earlier question came first, so this one started something new. The page sends it back with its later questions, so that
    /// nobody has to guess it from the words.
    /// </summary>
    public int? GoesOnFrom { get; init; }

    /// <summary>
    /// The same facts for the page to draw. Null when the answer is not about a car, and then the page shows
    /// <see cref="Summary"/>.
    /// </summary>
    public AnswerCard? Card { get; init; }

    /// <summary>
    /// True when the page shows its recall card and not <see cref="Summary"/>. A saved conversation goes by this
    /// too, so that it never holds an answer that the person did not see (#364).
    /// </summary>
    public bool ShowsRecallCard { get; init; }

    /// <summary>
    /// What a save of this answer sends back. Left out when there is nothing to save, as when the page shows a form.
    /// </summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    // ReSharper disable once UnusedAutoPropertyAccessor.Global (the page reads it, from the JSON)
    public SealedAnswer? SaveSeal { get; init; }

    /// <summary>Why the AI's choice of facts could not be used, for the log and our own checks. Never sent to a browser.</summary>
    [JsonIgnore]
    public string? UnusableReply { get; init; }
}

public interface IAgentRunObserver
{
    ValueTask OnEventAsync(
        AgentRunEvent runEvent,
        CancellationToken cancellationToken = default);
}

public interface IKerbscopeAgentHarness
{
    Task<AgentRunResult> RunAsync(
        AgentDefinition agent,
        AgentHandoff handoff,
        AgentRunRequest request,
        Func<AgentRunEvent, CancellationToken, ValueTask>? onEvent = null,
        CancellationToken cancellationToken = default);
}
