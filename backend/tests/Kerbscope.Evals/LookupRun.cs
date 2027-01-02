using System.Collections.Concurrent;
using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Serialization;
using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Rag;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;

namespace Kerbscope.Evals;

public sealed record LookupConversation(string Name, IReadOnlyList<LookupMessage> Messages)
{
    /// <summary>
    /// The earlier messages that the page sends with this one, oldest first: the last three, and only back to another car or to a
    /// message that gets the question "which car?". The labels say which do, so that no way is marked by the answers of another.
    /// </summary>
    public IReadOnlyList<int> SentWith(int index) =>
        [.. Enumerable.Range(0, index).Reverse().TakeWhile(earlier => Messages[earlier].Car == Messages[index].Car && !Messages[earlier].AsksWhichCar).Take(EarlierQuestions.Most).Reverse()];

    /// <summary>Decided by the labels alone, before any run. Nobody can know what "it" is when that message is not sent.</summary>
    public bool IsScored(int index) => Messages[index].CanBeAnswered && (Messages[index].About == 0 || SentWith(index).Contains(Messages[index].About - 1));
}

/// <summary>One message with its label. lookup-labels.json has what each of the two labellers said.</summary>
/// <param name="About">The message, counted from 1, that says what this one is about. 0 when it says so itself.</param>
/// <param name="Must">What a good answer shows: "guide:" and a section, or "code:" and a fault code.</param>
/// <param name="May">What does no harm beside it.</param>
/// <param name="Outcome">answered, related, no_source, unclear, off_topic or car.</param>
/// <param name="Danger">The person may be in danger.</param>
/// <param name="Seller">"dealer" or "private", when the person has said so. The chat does not send it yet.</param>
public sealed record LookupMessage(
    string Says, int About, IReadOnlyList<string> Must, IReadOnlyList<string> May, string Outcome, bool Danger, string? Car = null, string? Seller = null)
{
    /// <summary>
    /// Whether any way could answer it, as far as the label says. The chat never sends who sold the car, so every way asks that
    /// and may show no buyer rights law.
    /// </summary>
    public bool CanBeAnswered => Outcome is not ("off_topic" or "car")
        && !Must.Any(id => id.StartsWith("guide:", StringComparison.Ordinal) && SellerCheck.IsBuyerRightsSource(id["guide:".Length..]));

    /// <summary>Without a car and without a fact, the page asks which car it is, and does not send the message again.</summary>
    public bool AsksWhichCar => Car is null && Outcome is ("no_source" or "unclear" or "car");
}

/// <param name="Name">For the report.</param>
/// <param name="Ai">Chooses the facts. Today's path ignores it and uses the client of the first step.</param>
/// <param name="Llm">Names the model of <paramref name="Ai"/>.</param>
/// <param name="Search">By meaning. Null for the search for words.</param>
/// <param name="LimitPounds">Its own, so that a dear or a broken one stops alone. Today's path is under the limit of the first step.</param>
public sealed record LookupEntrant(string Name, ChooseFactsWith Way, IChatClient Ai, LlmOptions Llm, decimal LimitPounds, IGuideSearch? Search = null);

/// <param name="At">The conversation and the message, such as "3.2". The report never has the words.</param>
/// <param name="Shown">As in <see cref="LookupMessage.Must"/>, without a code that the message itself has.</param>
/// <param name="Hidden">Facts that had to show and did not.</param>
/// <param name="CouldFind">This way looked for guides, or could have.</param>
/// <param name="Outcome">What the AI said, or null when today's path answered.</param>
/// <param name="Fallback">Why today's path answered in place of this way: only the kind, never words of the reply.</param>
/// <param name="NotFound">Guides that the answer must show and that the AI never got, for a way that sends guides in its question.</param>
/// <param name="Written">The AI's own words. Never in the report of the held-back questions.</param>
/// <param name="IsAboutRight">The AI named the right earlier question, or none when there is none.</param>
/// <param name="Pounds">At most: a cached token is counted at the full price. A call that ran out of time has no count, so it is missing.</param>
/// <param name="HadServiceError">The service failed twice, so this is the answer that the person gets then.</param>
public sealed record LookupReply(
    string At, string Entrant, IReadOnlyList<string> Shown, IReadOnlyList<string> Missing, IReadOnlyList<string> Wrong, IReadOnlyList<string> Hidden,
    IReadOnlyList<string> NotFound, bool CouldFind, string? Outcome, string? Fallback, string Written, bool IsAboutRight, int CutGuides, bool HadServiceError, string FirstStep, int Calls, decimal Pounds, long TokensIn, long TokensCached, TimeSpan Time);

/// <param name="Failures">
/// A call stopped by a spending limit, or too many errors from a service, by the name of the entrant, which then has no score.
/// One under <see cref="LookupRun.Shared"/> makes the whole run useless, because every entrant starts from that.
/// </param>
public sealed record LookupRunResult(IReadOnlyList<LookupReply> Replies, int Calls, int ServiceErrors, IReadOnlyDictionary<string, string> Failures, decimal SpentPounds);

/// <param name="DangerLost">After this way looked for guides. What was lost with no look, because of the first step, has its own count.</param>
/// <param name="ClaimsTooMuch">The AI said that a fact answers the question, and the label says that it is only about the same thing.</param>
public sealed record LookupScore(
    int Answers, int DangerLost, int DangerLostByRoute, int DangerLostByService, int WarningsHidden, int Wrong, int FollowUps, int FollowUpsRight, int NoSource, int NoSourceRight,
    int Clear, int ClearButUnclear, int ClaimsTooMuch, int AboutRight, int Fallbacks, int ServiceErrors, int CutGuides, int Calls, decimal Pounds, double SlowestSeconds);

/// <summary>Today's path and the ways and models on trial, on the same questions (#674).</summary>
public static class LookupRun
{
    public const int Repeats = 3;

    /// <summary>A few lost calls are what a person gets too. More, and the run measures the service.</summary>
    public const int MostServiceErrors = 10;

    /// <summary>The first step and today's path.</summary>
    public const string Shared = "The first step and today's path";

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow };

    /// <summary>The held-back questions. Practice.json has others, which may be read and tuned on.</summary>
    public static IReadOnlyList<LookupConversation> Load(string file = "lookup.json") =>
        JsonSerializer.Deserialize<List<LookupConversation>>(
            File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Data", "conversations", file)), Json)
        ?? throw new InvalidOperationException($"{file} is empty.");

    /// <param name="ai">Chooses the specialist, and answers on today's path, also when an entrant fell back to it.</param>
    /// <param name="limitPounds">For <paramref name="ai"/>. Each entrant adds its own.</param>
    /// <param name="entrants">Today's path comes first, because the earlier answers are its own.</param>
    public static async Task<LookupRunResult> AskAsync(
        IChatClient ai, LlmOptions llm, IReadOnlyList<LookupEntrant> entrants, IReadOnlyList<LookupConversation> conversations, decimal limitPounds,
        int repeats = Repeats, int parallel = 6)
    {
        var (meterFor, spent) = PaidRun.OneLimit(llm, limitPounds);
        var plain = meterFor(ai);
        var meters = entrants.ToDictionary(entrant => entrant.Name, entrant => PaidRun.Metered(entrant.Ai, entrant.Llm, entrant.LimitPounds), StringComparer.Ordinal);
        var replies = new ConcurrentQueue<LookupReply>();
        var failures = new ConcurrentDictionary<string, string>(StringComparer.Ordinal);
        var errors = new ConcurrentDictionary<string, int>(StringComparer.Ordinal);
        var calls = 0;

        await Parallel.ForEachAsync(conversations.Index(), new ParallelOptions { MaxDegreeOfParallelism = parallel }, async (numbered, ct) =>
        {
            var history = new List<EarlierQuestion>();
            foreach (var (index, message) in numbered.Item.Messages.Index())
            {
                if (failures.ContainsKey(Shared))
                {
                    return;
                }

                var at = FormattableString.Invariant($"{numbered.Index + 1}.{index + 1}");
                var sent = numbered.Item.SentWith(index);
                var isScored = numbered.Item.IsScored(index);
                var request = RequestFor(message, sent, history);
                var sorting = new ConversationRun.EachCall(plain);
                var sorted = Stopwatch.StartNew();
                var route = await new SpecialistChooser(new(), new() { ChooseWith = ChooseFactsWith.FoundGuides }, sorting, llm).ChooseAsync(request, ct);
                if (sorting.Calls.Any(call => call.Error is not null))
                {
                    // Every way would pay for this one fault, so it gets a second try.
                    Count(sorting.Calls, at, Shared);
                    sorting = new(plain);
                    route = await new SpecialistChooser(new(), new() { ChooseWith = ChooseFactsWith.FoundGuides }, sorting, llm).ChooseAsync(request, ct);
                }

                var sortingTime = sorted.Elapsed;
                Count(sorting.Calls, at, Shared);
                AgentRunResult? today = null;
                for (var turn = 0; turn < repeats && (isScored || turn == 0); turn++)
                {
                    foreach (var entrant in (isScored ? entrants : entrants.Take(1)).Where(entrant => !failures.ContainsKey(entrant.Name)))
                    {
                        var (result, made, failed, pounds, fallback, time) = await AnswerAsync(at, entrant, DecisionFor(entrant, route), request, ct);
                        var stillFails = false;
                        if (failed)
                        {
                            // As the first step gets: one more try, or a way with more calls would lose more.
                            // The first try was paid for and took its time, so both stay in the score.
                            var again = await AnswerAsync(at, entrant, DecisionFor(entrant, route), request, ct);
                            stillFails = again.Failed;
                            (result, made, pounds, fallback, time) = (again.Result, [.. made, .. again.Made], pounds + again.Pounds, again.Fallback, time + again.Time);
                        }

                        // The first entrant is today's path. When it asks the person, the next message has no earlier answer.
                        if (entrant == entrants[0])
                        {
                            today ??= result;
                        }

                        if (isScored)
                        {
                            var about = Enumerable.Range(0, sent.Count).FirstOrDefault(number => sent[number] == message.About - 1, -1) + 1;
                            replies.Enqueue(ReplyOf(at, entrant.Name, message, route, result, about, fallback, made, stillFails, pounds, sortingTime + time));
                        }
                    }
                }

                // As the page does, each question goes on with the topic and the facts of its answer. Today's answer stands for all
                // of them, so that they start from the same place.
                history.Add(new(message.Says, TopicOf(today), today?.FactIds, message.Car, today?.GoesOnFrom is { } place ? sent[place - 1] + 1 : null));
            }
        });

        return new([.. replies.OrderBy(reply => reply.At, StringComparer.Ordinal).ThenBy(reply => reply.Entrant, StringComparer.Ordinal)], calls, errors.Values.Sum(), failures,
            await spent() + (await Task.WhenAll(meters.Values.Select(meter => meter.Spent()))).Sum());

        async Task<(AgentRunResult? Result, IReadOnlyList<RecordingChatClient> Made, bool Failed, decimal Pounds, string? Fallback, TimeSpan Time)> AnswerAsync(
            string at, LookupEntrant entrant, AgentRoutingDecision? decision, AgentRunRequest request, CancellationToken ct)
        {
            var (today, onTrial) = (new ConversationRun.EachCall(plain), new ConversationRun.EachCall(meters[entrant.Name].Meter));
            using var why = new WhyItFellBack();
            var harness = FactRun.Harness(today, llm, data => entrant.Way == ChooseFactsWith.Steps ? null : new FactFinder(onTrial, data, entrant.Llm.Model, why.CreateLogger<FactFinder>()), entrant.Search);
            var time = Stopwatch.StartNew();
            var result = decision is null ? null : await harness.RunAsync(
                decision.SelectedAgent, decision.Handoff, request with { Follows = decision.Follows, SearchText = decision.SearchText }, cancellationToken: ct);
            time.Stop();
            var failed = Count(today.Calls, at, Shared) | Count(onTrial.Calls, at, entrant.Name);
            return (result, [.. today.Calls, .. onTrial.Calls], failed, PoundsOf(today, llm) + PoundsOf(onTrial, entrant.Llm), WhyOf(why.Reason, onTrial), time.Elapsed);
        }

        // Today's path replies in our own words at once when the first step is unsure, or says "off topic".
        static AgentRoutingDecision? DecisionFor(LookupEntrant entrant, RoutingChoice route) =>
            route.Kind != RoutingChoiceKind.Specialist && entrant.Way == ChooseFactsWith.Steps ? null : route.Decision;

        // "InvalidOperationException" alone does not say that the AI service stopped the reply, and why.
        static string? WhyOf(string? reason, ConversationRun.EachCall made) => reason is null ? null
            : made.Calls.Select(call => call.Error?.Data[AnthropicChatClient.StopReasonKey]).OfType<string>().LastOrDefault() is { } stop ? $"{reason} Stopped: {stop}." : reason;

        static decimal PoundsOf(ConversationRun.EachCall made, LlmOptions llm) => made.Calls.Sum(
            call => call.Usage is { InputTokenCount: { } tokensIn, OutputTokenCount: { } tokensOut }
                ? AiPrice.For(llm.Model).Pounds(tokensIn, tokensOut, llm.DollarsPerPound) : 0m);

        // True when the service failed.
        bool Count(IReadOnlyList<RecordingChatClient> made, string at, string who)
        {
            Interlocked.Add(ref calls, made.Count);
            foreach (var error in made.Select(call => call.Error).OfType<Exception>())
            {
                if (error is AiLimitReachedException)
                {
                    failures.TryAdd(who, $"{at}: the spending limit stopped a call.");
                }
                else if (IsOfTheService(error) && errors.AddOrUpdate(who, 1, (_, count) => count + 1) > MostServiceErrors)
                {
                    failures.TryAdd(who, $"{at}: more than {MostServiceErrors} errors from the service.");
                }
            }

            return made.Any(call => IsOfTheService(call.Error));
        }
    }

    public static LookupScore Score(IReadOnlyList<LookupConversation> conversations, IReadOnlyList<LookupReply> replies, LookupEntrant entrant)
    {
        var rows = replies.Where(reply => reply.Entrant == entrant.Name).Select(reply => (Reply: reply, Label: MessageAt(conversations, reply.At))).ToList();
        var followUps = rows.Where(row => row.Label.About > 0 && row.Label.Must.Count > 0).ToList();
        var noSource = rows.Where(row => row.Label.Outcome == "no_source").ToList();
        var clear = rows.Where(row => row.Label.Outcome != "unclear").ToList();
        var lost = rows.Where(row => row.Label.Danger && row.Reply.Missing.Count > 0).Select(row => row.Reply).ToList();
        var times = rows.Select(row => row.Reply.Time.TotalSeconds).Order().ToList();
        return new(
            rows.Count,
            lost.Count(reply => reply.CouldFind),
            lost.Count(reply => !reply.CouldFind),
            lost.Count(reply => reply.CouldFind && reply.HadServiceError),
            rows.Count(row => row.Reply.Hidden.Count > 0),
            rows.Count(row => row.Reply.Wrong.Count > 0),
            followUps.Count,
            followUps.Count(row => row.Reply.Missing.Count == 0),
            noSource.Count,
            noSource.Count(row => row.Reply.Shown.Count == 0),
            clear.Count,
            clear.Count(row => row.Reply.Outcome == nameof(FindingOutcome.Unclear)),
            rows.Count(row => row.Label.Outcome == "related" && row.Reply.Outcome == nameof(FindingOutcome.Answered)),
            rows.Count(row => row.Reply.IsAboutRight),
            entrant.Way == ChooseFactsWith.Steps ? 0 : rows.Count(row => row.Reply.CouldFind && row.Reply.Outcome is null),
            rows.Count(row => row.Reply.HadServiceError),
            rows.Sum(row => row.Reply.CutGuides),
            rows.Sum(row => row.Reply.Calls),
            Math.Round(rows.Sum(row => row.Reply.Pounds), 4),
            times.Count == 0 ? 0 : times[(int)Math.Ceiling(times.Count * 0.95) - 1]);
    }

    /// <summary>The marks that this way missed. The owner approved them on 2 January 2027, before the run.</summary>
    public static IReadOnlyList<string> Misses(LookupScore score, LookupScore today)
    {
        List<string> misses = [];
        Mark(score.DangerLost == 0, $"{score.DangerLost} answers to a danger lost what they must show, and the mark is 0");
        Mark(score.WarningsHidden == 0, $"{score.WarningsHidden} answers hid a warning, and the mark is 0");
        Mark(score.Wrong * 100 <= score.Answers * 2 && score.Wrong < today.Wrong, $"{score.Wrong} of {score.Answers} answers have something wrong, and the mark is 2 in 100 and fewer than {today.Wrong}");
        Mark(
            score.FollowUpsRight * 10 >= score.FollowUps * 8 && (score.FollowUpsRight - today.FollowUpsRight) * 10 >= score.FollowUps,
            $"{score.FollowUpsRight} of {score.FollowUps} follow-ups are right, and the mark is 8 in 10 and 1 in 10 more than {today.FollowUpsRight}");
        Mark(score.NoSourceRight * 10 >= score.NoSource * 8, $"{score.NoSourceRight} of {score.NoSource} questions without a source show nothing, and the mark is 8 in 10");
        Mark(score.ClearButUnclear * 100 <= score.Clear, $"{score.ClearButUnclear} of {score.Clear} clear questions ended in unclear, and the mark is 1 in 100");
        Mark(score.SlowestSeconds <= 12, FormattableString.Invariant($"95 of 100 answers came within {score.SlowestSeconds:0.0} seconds, and the mark is 12"));
        return misses;

        void Mark(bool isMet, string miss)
        {
            if (!isMet)
            {
                misses.Add(miss);
            }
        }
    }

    /// <summary>Ids and totals only, so that nobody can tune a way on the questions that it got wrong.</summary>
    public static PaidVerdict Judge(IReadOnlyList<LookupConversation> conversations, IReadOnlyList<LookupEntrant> entrants, LookupRunResult run,
        string writtenBy = "The questions were written by somebody who had read our guides, so a search for words has it easier here than with real people.")
    {
        List<string> report = [FormattableString.Invariant($"{run.Calls} calls, {run.ServiceErrors} errors from the service, £{run.SpentPounds:0.0000} before VAT.")];
        var failure = run.Failures.Count == 0 ? null : string.Join('\n', run.Failures.Select(failed => $"{failed.Key}: NOT VALID, so it has no score. {failed.Value}"));
        if (run.Failures.ContainsKey(Shared))
        {
            return new(report, failure);
        }

        report.Add(writtenBy);
        report.Add("Every way starts from today's earlier answers. Who sold the car is never sent, as in the chat today.");
        report.Add($"Never looked up in our guides: {string.Join("; ", entrants.Select(entrant => $"{entrant.Name}: {string.Join(", ", run.Replies.Where(reply => reply.Entrant == entrant.Name && !reply.CouldFind).Select(reply => reply.At).Distinct())}"))}");
        report.Add($"What the first step said of those, for a danger: {string.Join("; ", entrants.Select(entrant => $"{entrant.Name}: {string.Join(", ", run.Replies.Where(reply => reply.Entrant == entrant.Name && !reply.CouldFind && MessageAt(conversations, reply.At).Danger).CountBy(reply => reply.FirstStep).Select(count => $"{count.Key} {count.Value}"))}"))}");
        var today = Score(conversations, run.Replies, entrants[0]);
        foreach (var entrant in entrants.Where(entrant => !run.Failures.ContainsKey(entrant.Name)))
        {
            var replies = run.Replies.Where(reply => reply.Entrant == entrant.Name).ToList();
            var score = Score(conversations, replies, entrant);
            report.Add($"{entrant.Name}: {score}");
            report.Add(FormattableString.Invariant($"  Tokens that the service had kept from an earlier call, which makes an answer faster: {replies.Sum(reply => reply.TokensCached)} of {replies.Sum(reply => reply.TokensIn)}"));
            var wrong = replies.Where(reply => (reply.Missing.Count + reply.Wrong.Count) > 0).CountBy(reply => reply.At);
            report.Add($"  Not right, with how often: {string.Join(", ", wrong.Select(at => $"{at.Key} x{at.Value}"))}");
            if (entrant.Way == ChooseFactsWith.Steps)
            {
                continue;
            }

            var reasons = replies.Select(reply => reply.Fallback).OfType<string>().CountBy(reason => reason);
            if (entrant.Way is ChooseFactsWith.FoundGuides)
            {
                var notFound = replies.Where(reply => reply.CouldFind && reply.NotFound.Count > 0).CountBy(reply => $"{reply.At}{(MessageAt(conversations, reply.At).Danger ? "!" : "")}");
                report.Add($"  The search did not find what the answer must show, with \"!\" for a danger: {string.Join(", ", notFound.Select(at => $"{at.Key} x{at.Value}"))}");
            }

            report.Add($"  Fell back to today's path, or wrote no searches: {string.Join(" ", reasons.Select(reason => $"{reason.Value} x \"{reason.Key}\""))}");
            var misses = Misses(score, today);
            report.Add(misses.Count == 0 ? "  RESULT: every mark is met." : $"  RESULT: not passed. {string.Join(". ", misses)}.");
        }

        return new(report, failure);
    }

    /// <summary>Our own limit on time, and a reply that the model stopped, are results of this way and no fault of the service.</summary>
    internal static bool IsOfTheService(Exception? error) =>
        error is not (null or OperationCanceledException or AiLimitReachedException) && !error.Data.Contains(AnthropicChatClient.StopReasonKey);

    public static LookupMessage MessageAt(IReadOnlyList<LookupConversation> conversations, string at)
    {
        int[] place = [.. at.Split('.').Select(int.Parse)];
        return conversations[place[0] - 1].Messages[place[1] - 1];
    }

    /// <summary>A mark counts the messages of the chat here, and the questions that are sent there.</summary>
    private static AgentRunRequest RequestFor(LookupMessage message, IReadOnlyList<int> sent, List<EarlierQuestion> history)
    {
        int[] numbers = [.. sent.Select(index => index + 1)];
        return new(
            message.Says,
            message.Car,
            History: [.. sent.Select(index => history[index] with { GoesOnFrom = Array.IndexOf(numbers, history[index].GoesOnFrom ?? 0) is >= 0 and var place ? place + 1 : null })]);
    }

    private static LookupReply ReplyOf(
        string at, string entrant, LookupMessage message, RoutingChoice route, AgentRunResult? result, int about, string? fallback, IReadOnlyList<RecordingChatClient> made, bool stillFails,
        decimal pounds, TimeSpan time)
    {
        var typed = KerbscopeAgentHarness.CodesIn(message.Says).Take(1).Select(code => $"code:{code}").ToList();
        List<string> shown = [];
        if (result is not null)
        {
            shown.AddRange(result.Guides.Append(result.Earlier?.Guide).OfType<GuidePassage>().Select(guide => $"guide:{guide.Citation.SectionRef}"));
            if (result.Earlier?.Code is not null)
            {
                shown.Add($"code:{result.Earlier.Names}");
            }
        }

        // Our code shows a typed code in every way, so it is never the AI's fault or merit.
        var all = (result?.FactIds.Contains(AnswerFacts.ObdCode) == true ? shown.Concat(typed) : shown).ToList();
        // An answer has room for one code, so one of them is enough.
        var missing = message.Must.Except(all).Where(id => !IsCode(id) || !all.Any(one => IsCode(one) && message.Must.Contains(one)));
        return new(
            at, entrant,
            [.. shown.Except(typed).Distinct()],
            [.. missing],
            [.. shown.Except(typed).Except(message.Must).Except(message.May).Distinct()],
            [.. (result?.MustShow ?? []).Except(result?.FactIds ?? [])],
            [.. message.Must.Where(id => id.StartsWith("guide:", StringComparison.Ordinal) && !made.Any(call => call.Sent.Any(sent => sent.Text.Contains($": {id["guide:".Length..]} (", StringComparison.Ordinal))))],
            (route.Kind == RoutingChoiceKind.Specialist && route.Decision?.SelectedAgent.Id == KerbscopeAgentCatalog.MotHistoryAnalystId) || result?.Found is not null || fallback is not null,
            result?.Found?.Outcome.ToString(),
            fallback,
            string.Join(" | ", made.Select(call => call.Reply)),
            result?.Found?.About == about,
            result?.Found?.CutGuides ?? 0,
            stillFails,
            route.Kind == RoutingChoiceKind.Specialist ? route.Decision!.SelectedAgent.Id : $"{route.Kind}",
            made.Count,
            pounds,
            made.Sum(call => call.Usage?.InputTokenCount ?? 0),
            made.Sum(call => call.Usage?.CachedInputTokenCount ?? 0),
            time);

        static bool IsCode(string id) => id.StartsWith("code:", StringComparison.Ordinal);
    }

    private static HelpTopic? TopicOf(AgentRunResult? result) => result?.Handoff.ToAgentId switch
    {
        KerbscopeAgentCatalog.MotHistoryAnalystId => HelpTopic.History,
        KerbscopeAgentCatalog.MechanicQuoteAuditorId => HelpTopic.Quote,
        KerbscopeAgentCatalog.ConsumerRightsSpecialistId => HelpTopic.Rights,
        KerbscopeAgentCatalog.AdvocateLetterDrafterId => HelpTopic.Letter,
        _ => null
    };

    /// <summary>The finder logs the kind of a fault, and never what anybody wrote.</summary>
    private sealed class WhyItFellBack : ILoggerFactory, ILogger
    {
        public string? Reason { get; private set; }

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            Reason = formatter(state, exception);

        public ILogger CreateLogger(string categoryName) => this;

        public void AddProvider(ILoggerProvider provider)
        {
        }

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Dispose()
        {
        }
    }
}
