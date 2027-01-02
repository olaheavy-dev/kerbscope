using System.Collections.Concurrent;
using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Serialization;
using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Models;
using Microsoft.Extensions.AI;

namespace Kerbscope.Evals;

public sealed record LookupConversation(string Name, IReadOnlyList<LookupMessage> Messages)
{
    /// <summary>The earlier messages that the page sends with this one, oldest first: the last three, and only back to another car.</summary>
    public IReadOnlyList<int> SentWith(int index) =>
        [.. Enumerable.Range(0, index).Reverse().TakeWhile(earlier => Messages[earlier].Car == Messages[index].Car).Take(EarlierQuestions.Most).Reverse()];

    /// <summary>Decided by the labels alone, before any run. Nobody can know what "it" is when that message is not sent.</summary>
    public bool IsScored(int index) => Messages[index].CanBeAnswered && (Messages[index].About == 0 || SentWith(index).Contains(Messages[index].About - 1));
}

/// <summary>One message with its label. lookup-labels.json has what each of the two labellers said.</summary>
/// <param name="About">The message, counted from 1, that says what this one is about. 0 when it says so itself.</param>
/// <param name="Must">What a good answer shows: "guide:" and a section, or "code:" and a fault code.</param>
/// <param name="May">What does no harm beside it.</param>
/// <param name="Outcome">answered, related, no_source, unclear, off_topic or car.</param>
/// <param name="Danger">The person may be in danger.</param>
/// <param name="Seller">"dealer" or "private", when the person has said so.</param>
public sealed record LookupMessage(
    string Says, int About, IReadOnlyList<string> Must, IReadOnlyList<string> May, string Outcome, bool Danger, string? Car = null, string? Seller = null)
{
    /// <summary>
    /// Whether any way could answer it, as far as the label says. Without a known dealer, every way asks who sold the car and
    /// may show no buyer rights law.
    /// </summary>
    public bool CanBeAnswered => Outcome is not ("off_topic" or "car")
        && (Seller == "dealer" || !Must.Any(id => id.StartsWith("guide:", StringComparison.Ordinal) && SellerCheck.IsBuyerRightsSource(id["guide:".Length..])));
}

/// <param name="At">The conversation and the message, such as "3.2". The report never has the words.</param>
/// <param name="Shown">As in <see cref="LookupMessage.Must"/>, without a code that the message itself has.</param>
/// <param name="Hidden">Facts that had to show and did not.</param>
/// <param name="CouldFind">The route lets this way look for guides. If not, today's rules answer.</param>
/// <param name="Outcome">What the AI said, or null when today's path answered.</param>
public sealed record LookupReply(
    string At, ChooseFactsWith Way, IReadOnlyList<string> Shown, IReadOnlyList<string> Missing, IReadOnlyList<string> Wrong, IReadOnlyList<string> Hidden,
    bool CouldFind, string? Outcome, int CutGuides, int Calls, TimeSpan Time);

/// <param name="Failures">A call stopped by the spending limit, or too many errors from the service. One is enough to make the run useless.</param>
public sealed record LookupRunResult(IReadOnlyList<LookupReply> Replies, int Calls, int ServiceErrors, IReadOnlyList<string> Failures, decimal SpentPounds);

public sealed record LookupScore(
    int Answers, int DangerLost, int DangerLostByRoute, int WarningsHidden, int Wrong, int FollowUps, int FollowUpsRight, int NoSource, int NoSourceRight,
    int Clear, int ClearButUnclear, int Fallbacks, int CutGuides, double SlowestSeconds);

/// <summary>Today's path and the two ways on trial, on the same questions (#674).</summary>
public static class LookupRun
{
    public const int Repeats = 3;

    /// <summary>A few lost calls are what a person gets too. More, and the run measures the service.</summary>
    public const int MostServiceErrors = 10;

    public static readonly IReadOnlyList<ChooseFactsWith> Ways = [ChooseFactsWith.Steps, ChooseFactsWith.Agent, ChooseFactsWith.AllGuides];

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow };

    public static IReadOnlyList<LookupConversation> Load() =>
        JsonSerializer.Deserialize<List<LookupConversation>>(
            File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Data", "conversations", "lookup.json")), Json)
        ?? throw new InvalidOperationException("lookup.json is empty.");

    /// <param name="ai">Our own client, for everything but the agent.</param>
    /// <param name="withTools">For the agent.</param>
    public static async Task<LookupRunResult> AskAsync(
        IChatClient ai, IChatClient withTools, LlmOptions llm, IReadOnlyList<LookupConversation> conversations, decimal limitPounds,
        int repeats = Repeats, int parallel = 6)
    {
        var (meterFor, spent) = PaidRun.OneLimit(llm, limitPounds);
        var (plain, tools) = (meterFor(ai), meterFor(withTools));
        var replies = new ConcurrentQueue<LookupReply>();
        var failures = new ConcurrentQueue<string>();
        var (calls, errors) = (0, 0);

        await Parallel.ForEachAsync(conversations.Index(), new ParallelOptions { MaxDegreeOfParallelism = parallel }, async (numbered, ct) =>
        {
            var history = new List<EarlierQuestion>();
            foreach (var (index, message) in numbered.Item.Messages.Index())
            {
                if (!failures.IsEmpty)
                {
                    return;
                }

                var at = FormattableString.Invariant($"{numbered.Index + 1}.{index + 1}");
                var sent = numbered.Item.SentWith(index);
                var isScored = numbered.Item.IsScored(index);
                var request = RequestFor(message, sent, history);
                var sorting = new ConversationRun.EachCall(plain);
                var sorted = Stopwatch.StartNew();
                var route = await new SpecialistChooser(new(), new(), sorting, llm).ChooseAsync(request, ct);
                if (sorting.Calls.Any(call => call.Error is not null))
                {
                    // Every way would pay for this one fault, so it gets a second try.
                    Count(sorting, at);
                    sorting = new(plain);
                    sorted.Restart();
                    route = await new SpecialistChooser(new(), new(), sorting, llm).ChooseAsync(request, ct);
                }

                var sortingTime = sorted.Elapsed;
                Count(sorting, at);
                AgentRunResult? today = null;
                for (var turn = 0; turn < repeats && (isScored || turn == 0); turn++)
                {
                    foreach (var way in isScored ? Ways : [ChooseFactsWith.Steps])
                    {
                        var (our, agents) = (new ConversationRun.EachCall(plain), new ConversationRun.EachCall(tools));
                        var harness = FactRun.Harness(our, llm, data => FactFinder.For(way, way == ChooseFactsWith.Agent ? agents : our, data, llm));
                        var time = Stopwatch.StartNew();
                        var result = route.Decision is not { } decision ? null : await harness.RunAsync(
                            decision.SelectedAgent, decision.Handoff, request with { Follows = decision.Follows, SearchText = decision.SearchText }, cancellationToken: ct);
                        time.Stop();
                        Count(our, at);
                        Count(agents, at);
                        today ??= result;
                        if (isScored)
                        {
                            replies.Enqueue(ReplyOf(at, way, message, route, result, our.Calls.Count + agents.Calls.Count, sortingTime + time.Elapsed));
                        }
                    }
                }

                // As the page does, each question goes on with the topic and the facts of its answer. Today's answer stands for all
                // three ways, so that they start from the same place.
                history.Add(new(message.Says, TopicOf(today), today?.FactIds, message.Car, today?.GoesOnFrom is { } place ? sent[place - 1] + 1 : null));
            }
        });

        return new([.. replies.OrderBy(reply => reply.At, StringComparer.Ordinal).ThenBy(reply => reply.Way)], calls, errors, [.. failures], await spent());

        void Count(ConversationRun.EachCall made, string at)
        {
            Interlocked.Add(ref calls, made.Calls.Count);
            foreach (var error in made.Calls.Select(call => call.Error).OfType<Exception>())
            {
                // Our own limit on time, and a reply that the model stopped, are results of this way and no fault of the run.
                if (error is AiLimitReachedException)
                {
                    failures.Enqueue($"{at}: the spending limit stopped a call.");
                }
                else if (error is not OperationCanceledException && !error.Data.Contains(AnthropicChatClient.StopReasonKey)
                    && Interlocked.Increment(ref errors) > MostServiceErrors)
                {
                    failures.Enqueue($"{at}: more than {MostServiceErrors} errors from the service.");
                }
            }
        }
    }

    public static LookupScore Score(IReadOnlyList<LookupConversation> conversations, IReadOnlyList<LookupReply> replies, ChooseFactsWith way)
    {
        var rows = replies.Where(reply => reply.Way == way).Select(reply => (Reply: reply, Label: MessageAt(conversations, reply.At))).ToList();
        var followUps = rows.Where(row => row.Label.About > 0 && row.Label.Must.Count > 0).ToList();
        var noSource = rows.Where(row => row.Label.Outcome == "no_source").ToList();
        var clear = rows.Where(row => row.Label.Outcome != "unclear").ToList();
        var lost = rows.Where(row => row.Label.Danger && row.Reply.Missing.Count > 0).ToList();
        var times = rows.Select(row => row.Reply.Time.TotalSeconds).Order().ToList();
        return new(
            rows.Count,
            lost.Count,
            lost.Count(row => !row.Reply.CouldFind),
            rows.Count(row => row.Reply.Hidden.Count > 0),
            rows.Count(row => row.Reply.Wrong.Count > 0),
            followUps.Count,
            followUps.Count(row => row.Reply.Missing.Count == 0),
            noSource.Count,
            noSource.Count(row => row.Reply.Shown.Count == 0),
            clear.Count,
            clear.Count(row => row.Reply.Outcome == nameof(FindingOutcome.Unclear)),
            way == ChooseFactsWith.Steps ? 0 : rows.Count(row => row.Reply.CouldFind && row.Reply.Outcome is null),
            rows.Sum(row => row.Reply.CutGuides),
            times.Count == 0 ? 0 : times[(int)Math.Ceiling(times.Count * 0.95) - 1]);
    }

    /// <summary>The marks that this way missed. Proposed: the owner approves them before the run.</summary>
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
    public static PaidVerdict Judge(IReadOnlyList<LookupConversation> conversations, LookupRunResult run)
    {
        List<string> report = [FormattableString.Invariant($"{run.Calls} calls, {run.ServiceErrors} errors from the service, £{run.SpentPounds:0.0000} before VAT.")];
        if (run.Failures.Count > 0)
        {
            return new(report, $"This run is NOT VALID, so it has no score.\n{string.Join('\n', run.Failures)}");
        }

        report.Add("The questions were written by somebody who had read our guides, so a search for words has it easier here than with real people.");
        var today = Score(conversations, run.Replies, ChooseFactsWith.Steps);
        foreach (var way in Ways)
        {
            var score = Score(conversations, run.Replies, way);
            report.Add($"{way}: {score}");
            var wrong = run.Replies.Where(reply => reply.Way == way && (reply.Missing.Count + reply.Wrong.Count) > 0).CountBy(reply => reply.At);
            report.Add($"  Not right, with how often: {string.Join(", ", wrong.Select(at => $"{at.Key} x{at.Value}"))}");
            if (way != ChooseFactsWith.Steps)
            {
                var misses = Misses(score, today);
                report.Add(misses.Count == 0 ? "  RESULT: every mark is met." : $"  RESULT: not passed. {string.Join(". ", misses)}.");
            }
        }

        return new(report, null);
    }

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
            // The form "Your rights" on the page sends these.
            CraInput: message.Seller == "dealer"
                ? new(new DateOnly(2026, 11, 20), new DateOnly(2026, 12, 20), SellerType.Dealer, PaymentMethod.Cash)
                : null,
            History: [.. sent.Select(index => history[index] with { GoesOnFrom = Array.IndexOf(numbers, history[index].GoesOnFrom ?? 0) is >= 0 and var place ? place + 1 : null })]);
    }

    private static LookupReply ReplyOf(
        string at, ChooseFactsWith way, LookupMessage message, RoutingChoice route, AgentRunResult? result, int calls, TimeSpan time)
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
            at, way,
            [.. shown.Except(typed).Distinct()],
            [.. missing],
            [.. shown.Except(typed).Except(message.Must).Except(message.May).Distinct()],
            [.. (result?.MustShow ?? []).Except(result?.FactIds ?? [])],
            route.Decision?.SelectedAgent.Id == KerbscopeAgentCatalog.MotHistoryAnalystId
                || (route.Decision?.SelectedAgent.Id == KerbscopeAgentCatalog.ConsumerRightsSpecialistId && message.Seller == "dealer"),
            result?.Found?.Outcome.ToString(),
            result?.Found?.CutGuides ?? 0,
            calls,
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
}
