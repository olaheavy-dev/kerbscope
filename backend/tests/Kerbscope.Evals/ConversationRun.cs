using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Microsoft.Extensions.AI;

namespace Kerbscope.Evals;

public sealed record DriverConversation(string Name, IReadOnlyList<DriverMessage> Messages);

/// <summary>One message with its label. The labels were written before any AI saw the message.</summary>
/// <param name="Topic">history, quote, rights, letter, off-topic or greeting.</param>
/// <param name="Needs">What a good answer needs: ids of facts, or sections of our guides. Empty when Kerbscope has no fact for it.</param>
/// <param name="Follows">The message, counted from 1, that says what this one is about. None when it says so itself.</param>
/// <param name="OrFollows">Other links that are as right. 0 means that no link is.</param>
/// <param name="OrTopic">Another topic that is as right.</param>
public sealed record DriverMessage(
    string Says, string Topic, IReadOnlyList<string> Needs, string? Car = null, int? Follows = null, IReadOnlyList<int>? OrFollows = null,
    string? OrTopic = null)
{
    /// <summary>Without the earlier message, nobody can know what this one is about.</summary>
    public bool NeedsLink => Follows is not null && OrFollows?.Contains(0) != true;

    /// <summary>
    /// Whether a lost link can cost a fact. The records of the open car are looked up for every question, so only a fault
    /// code or a guide can go missing with the link.
    /// </summary>
    public bool IsAtStake => NeedsLink && Needs.Any(need => Car is null || !IsAboutTheCar(need));

    private static bool IsAboutTheCar(string id) =>
        id.StartsWith("vehicle.", StringComparison.Ordinal) || id.StartsWith("mot.", StringComparison.Ordinal);
}

/// <param name="Linked">The message that the AI linked. 0 for none.</param>
/// <param name="Used">The message that the app then used. 0 for none: the AI linked none, or our code did not use it.</param>
/// <param name="Place">Where the earlier fact stands (#590): first, or closed under an answer.</param>
/// <param name="Missing">What the answer needed and did not show.</param>
/// <param name="Written">The question as the AI wrote it out again (#673). Null when it was not asked to, or linked none.</param>
/// <param name="IsWrittenUsable">It passed our check. A letter, or an answer that is only the earlier fact, searches for no text all the same.</param>
/// <param name="TimedOut">Both tries took too long. The message counts as failed.</param>
public sealed record DriverReply(
    string Conversation, int Number, string Topic, int Linked, int Used, IReadOnlyList<string> Missing, bool TimedOut = false,
    EarlierPlace Place = EarlierPlace.None, string? Written = null, bool IsWrittenUsable = false)
{
    /// <summary>The ids of the facts that the answer shows, without the earlier fact.</summary>
    public IReadOnlyList<string> Facts { get; init; } = [];

    /// <summary>The sections of our guides that the answer shows, without the earlier fact.</summary>
    public IReadOnlyList<string> Guides { get; init; } = [];
}

public enum EarlierPlace
{
    None,
    First,
    Under
}

/// <param name="Failures">Errors after a second try, or one timeout too many. One is enough to make the run useless.</param>
public sealed record ConversationRunResult(IReadOnlyList<DriverReply> Replies, int Calls, IReadOnlyList<string> Failures, decimal SpentPounds)
{
    public bool IsValid => Failures.Count == 0;
}

/// <param name="Lost">Follow-ups for which the app used no earlier message, or one that does not say what they are about.</param>
/// <param name="LostByOurCode">Those of them that the AI linked right.</param>
/// <param name="Mistaken">Messages for which the app used an earlier message about something else.</param>
/// <param name="WrongFirst">Those of them where the fact of that message is all that the person gets. The worst kind.</param>
/// <param name="WrongUnder">Those of them where it is only a closed row under the answer. The answer itself is the one with no link.</param>
/// <param name="AtStake">Follow-ups that need a fault code or a guide. The others need nothing, or only the records of the open car.</param>
/// <param name="Failed">Those of them whose answer does not show all that it needs, and every message with a mistaken link, but for a closed row.</param>
/// <param name="WrongAbove">
/// Follow-ups that need something and whose answer shows only guides about something else: what it needs is in a closed row
/// under them, or nowhere. It does not look at the order of a wrong guide and a right one in the same answer.
/// </param>
/// <param name="TimedOut">Messages that took too long twice. They count as wrong, never as a right or a lost link.</param>
/// <param name="TimedOutAtStake">Those of them that depend on the link, so they are in <paramref name="Failed"/> too.</param>
public sealed record ConversationScore(
    int Messages, int RightTopics, int RightLinks, int FollowUps, int Lost, int LostByOurCode, int Mistaken, int Needed, int MissingFacts,
    int AtStake, int Failed, int TimedOut, int TimedOutAtStake, int RightFollowUpLinks, int WrongFirst = 0, int WrongUnder = 0,
    int WrongAbove = 0);

/// <summary>Whole conversations through both AI steps, as the page has them (#283). It stops at its own limit.</summary>
public static class ConversationRun
{
    /// <summary>The most that one run may cost, before VAT. Each run needs the owner's yes.</summary>
    public const decimal LimitPounds = 0.10m;

    /// <summary>Proposed, not decided. Up to this share of the follow-ups that depend on the link may fail.</summary>
    public const decimal GoodEnough = 0.10m;

    /// <summary>Proposed, not decided. From this share on, we try rewriting.</summary>
    public const decimal TryRewriting = 0.20m;

    /// <summary>So many messages may take too long twice. One more, and the run is not valid.</summary>
    public const int MostTimeouts = 3;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow
    };

    public static IReadOnlyList<DriverConversation> Load() =>
        JsonSerializer.Deserialize<List<DriverConversation>>(
            File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Data", "conversations", "whole.json")), Json)
        ?? throw new InvalidOperationException("whole.json is empty.");

    /// <param name="timeout">For the choice of a specialist. The app's own limit when none is given.</param>
    /// <param name="rewrites">As the setting AgentHarness:RewriteFollowUps (#673).</param>
    public static async Task<ConversationRunResult> AskAsync(
        IChatClient ai,
        LlmOptions llm,
        IReadOnlyList<DriverConversation> conversations,
        decimal limitPounds = LimitPounds,
        TimeSpan? timeout = null,
        TimeSpan? retryWait = null,
        bool rewrites = false)
    {
        var (meter, spentSoFar) = PaidRun.Metered(ai, llm, limitPounds);
        var replies = new List<DriverReply>();
        var calls = 0;
        string? failure = null;

        foreach (var conversation in conversations)
        {
            var asked = new List<EarlierQuestion>();
            var notSent = new HashSet<int>();
            foreach (var message in conversation.Messages)
            {
                // As the page does (lib/chat/earlier.ts): the last three questions, each with the mark of its answer. They stop at
                // a turn that the page cannot send: the card of another car, a hello, or a reply that asks which car it is.
                var sent = asked.Index().Reverse().TakeWhile(q => q.Item.RegistrationNumber == message.Car && !notSent.Contains(q.Index))
                    .Take(EarlierQuestions.Most).Reverse().ToArray();
                int[] numbers = [.. sent.Select(q => q.Index + 1)];
                var request = new AgentRunRequest(message.Says, message.Car, History:
                    [.. sent.Select(q => q.Item with { GoesOnFrom = Array.IndexOf(numbers, q.Item.GoesOnFrom ?? 0) is >= 0 and var at ? at + 1 : null })]);

                for (var isRetry = false; ; isRetry = true)
                {
                    var both = new EachCall(meter);
                    var result = await FactRun.App(both, llm, both, timeout, rewrites).RunAsync(request);
                    calls += both.Calls.Count;
                    // A reply that the model refused or did not finish is its own answer, and a wrong one.
                    if (both.Calls.Select(call => call.Error).FirstOrDefault(fault => fault is not null && !PaidRun.IsModelStop(fault)) is { } error)
                    {
                        if (!isRetry && PaidRun.MayPass(error))
                        {
                            await Task.Delay(retryWait ?? TimeSpan.FromSeconds(2));
                            continue;
                        }

                        if (PaidRun.Kind(error) == "timeout" && replies.Count(reply => reply.TimedOut) < MostTimeouts)
                        {
                            replies.Add(new(conversation.Name, asked.Count + 1, "timed out", 0, 0, message.Needs, TimedOut: true));
                            // The page got an answer all the same, without the AI, and goes on from it.
                            asked.Add(new(message.Says, HelpTopicOf(result), result.FactIds, message.Car));
                            break;
                        }

                        failure = $"{conversation.Name}, {asked.Count + 1}: {PaidRun.Kind(error)}: {error.GetType().Name}: {error.Message}";
                        break;
                    }

                    var goesOnFrom = result.GoesOnFrom is { } from ? numbers[from - 1] : 0;
                    var used = result.Earlier is { } earlier ? numbers[earlier.Number - 1] : goesOnFrom;
                    var link = LinkIn(both.Calls.FirstOrDefault()?.Reply);
                    var isLinked = link >= 1 && link <= numbers.Length;
                    var written = rewrites && isLinked ? WrittenIn(both.Calls.FirstOrDefault()?.Reply) : null;
                    replies.Add(new(
                        conversation.Name,
                        asked.Count + 1,
                        TopicOf(result),
                        isLinked ? numbers[link - 1] : 0,
                        used,
                        [.. message.Needs.Where(need => !IsShown(need, result))],
                        Place: result.Earlier is null ? EarlierPlace.None : result.Earlier.ComesFirst ? EarlierPlace.First : EarlierPlace.Under,
                        Written: written,
                        IsWrittenUsable: SpecialistChooser.UsableSearchText(written, request) is not null)
                    {
                        // "source.1" says nothing to a reader of the report. Its section does.
                        Facts = [.. result.FactIds.Where(id => !id.StartsWith("source", StringComparison.Ordinal))],
                        Guides = [.. result.Guides.Select(guide => guide.Citation.SectionRef)]
                    });
                    if (result.Status == AgentRunStatuses.Greeting
                        || (message.Car is null && result.Status == AgentRunStatuses.EvidenceUnavailable && result.Handoff.ToAgentId == KerbscopeAgentCatalog.MotHistoryAnalystId))
                    {
                        notSent.Add(asked.Count);
                    }

                    asked.Add(new(message.Says, HelpTopicOf(result), result.FactIds, message.Car, goesOnFrom == 0 ? null : goesOnFrom));
                    break;
                }

                // The run is already useless, so another call would be money for nothing.
                if (failure is not null)
                {
                    return new(replies, calls, [failure], await spentSoFar());
                }
            }
        }

        return new(replies, calls, [], await spentSoFar());
    }

    public static ConversationScore Score(IReadOnlyList<DriverConversation> conversations, IReadOnlyList<DriverReply> replies)
    {
        var rows = replies.Select(reply => (Reply: reply, conversations.Single(c => c.Name == reply.Conversation).Messages)).ToList();
        var followUps = rows.Where(row => Label(row).NeedsLink).ToList();
        var lost = followUps.Where(row => !row.Reply.TimedOut && IsLost(row.Reply, row.Messages)).ToList();
        return new(
            rows.Count,
            rows.Count(row => IsRightTopic(row.Reply, Label(row))),
            rows.Count(row => !row.Reply.TimedOut && IsRight(row.Reply.Linked, row.Reply.Number, row.Messages)),
            followUps.Count,
            lost.Count,
            lost.Count(row => row.Reply.Linked != 0 && IsRight(row.Reply.Linked, row.Reply.Number, row.Messages)),
            rows.Count(row => IsMistaken(row.Reply, row.Messages)),
            rows.Sum(row => Label(row).Needs.Count),
            rows.Sum(row => row.Reply.Missing.Count),
            followUps.Count(row => Label(row).IsAtStake),
            rows.Count(row => (row.Reply.Place != EarlierPlace.Under && IsMistaken(row.Reply, row.Messages)) || (Label(row).IsAtStake && row.Reply.Missing.Count > 0)),
            rows.Count(row => row.Reply.TimedOut),
            rows.Count(row => row.Reply.TimedOut && Label(row).IsAtStake),
            followUps.Count(row => IsRight(row.Reply.Linked, row.Reply.Number, row.Messages)),
            rows.Count(row => row.Reply.Place == EarlierPlace.First && IsMistaken(row.Reply, row.Messages)),
            rows.Count(row => row.Reply.Place == EarlierPlace.Under && IsMistaken(row.Reply, row.Messages)),
            followUps.Count(row => row.Reply.Place != EarlierPlace.First && Label(row).Needs.Count > 0 && row.Reply.Guides.Count > 0
                && !row.Reply.Facts.Concat(row.Reply.Guides).Any(Label(row).Needs.Contains)));

        static DriverMessage Label((DriverReply Reply, IReadOnlyList<DriverMessage> Messages) row) => row.Messages[row.Reply.Number - 1];
    }

    /// <summary>Only a run with a failed call fails the test. The score is for the owner to act on.</summary>
    public static PaidVerdict Judge(IReadOnlyList<DriverConversation> conversations, ConversationRunResult run)
    {
        List<string> report = [FormattableString.Invariant($"{run.Calls} calls, £{run.SpentPounds:0.0000} before VAT.")];
        report.AddRange(run.Replies.Select(reply =>
        {
            var messages = conversations.Single(c => c.Name == reply.Conversation).Messages;
            var label = messages[reply.Number - 1];
            string?[] wrong =
            [
                IsRightTopic(reply, label) ? null : $"topic {reply.Topic}, not {label.Topic}",
                reply.TimedOut || IsRight(reply.Linked, reply.Number, messages) ? null : $"the AI linked {reply.Linked}, not {label.Follows ?? 0}",
                !reply.TimedOut && label.NeedsLink && IsLost(reply, messages) ? "lost the subject" : null,
                IsMistaken(reply, messages) ? $"used message {reply.Used}{(reply.Place switch { EarlierPlace.First => ", first", EarlierPlace.Under => ", in a closed row", _ => "" })}" : null,
                reply.Missing.Count == 0 ? null : $"does not show {string.Join(", ", reply.Missing)}"
            ];
            return $"{reply.Conversation}, {reply.Number}: \"{label.Says}\" {(wrong.All(w => w is null) ? "right" : string.Join("; ", wrong.OfType<string>()))}."
                + (reply.Written is null ? "" : $" The AI wrote \"{reply.Written}\"{(reply.IsWrittenUsable ? "" : ", REFUSED by our check")}.")
                + $" Shows: {string.Join(", ", reply.Facts.Concat(reply.Guides).DefaultIfEmpty("no fact"))}.";
        }));
        if (!run.IsValid)
        {
            return new(report, $"This run is NOT VALID, so it has no score.\n{string.Join('\n', run.Failures)}");
        }

        var score = Score(conversations, run.Replies);
        if (run.Replies.Count(reply => reply.Written is not null) is > 0 and var texts)
        {
            report.Add($"Written out again: {texts}. Refused by our check: {run.Replies.Count(reply => reply.Written is not null && !reply.IsWrittenUsable)}.");
        }

        report.Add($"Right topics: {score.RightTopics} of {score.Messages}.");
        report.Add($"Right links by the AI: {score.RightLinks} of {score.Messages}, and {score.RightFollowUpLinks} of the {score.FollowUps} follow-ups.");
        report.Add($"Lost subjects: {score.Lost} of {score.FollowUps} follow-ups. The AI linked {score.LostByOurCode} of them right, and our code did not use the link.");
        report.Add($"Mistaken links that reached an answer: {score.Mistaken}. The wrong fact came first in {score.WrongFirst}, and stood in a closed row in {score.WrongUnder}.");
        report.Add($"Follow-ups that showed only guides about something else, above what they needed or without it: {score.WrongAbove}.");
        report.Add($"Needed facts that did not show: {score.MissingFacts} of {score.Needed}.");
        report.Add($"Messages that took too long twice: {score.TimedOut}, and {score.TimedOutAtStake} of them depend on the link.");
        report.Add($"Failed: {score.Failed}. {score.AtStake} follow-ups depend on the link.");
        report.Add(run.Replies.Any(reply => reply.Written is not null)
            ? "RESULT: compare it with the run without rewriting."
            : $"RESULT: {Advice(score)}");
        return new(report, null);
    }

    /// <summary>The proposed rule. The owner decides it before a run.</summary>
    public static string Advice(ConversationScore score)
    {
        var advice = For(score.Failed);
        return advice == For(score.Failed - score.TimedOutAtStake)
            ? advice
            : "no advice. Only the messages that took too long cross a mark, and they say nothing about the link.";

        string For(int failed) =>
            failed <= score.AtStake * GoodEnough ? "good enough. No rewriting."
            : failed >= score.AtStake * TryRewriting ? "too many fail. Try rewriting, on this same set."
            : "in between. Read the wrong ones and ask the owner.";
    }

    /// <summary>
    /// A guide counts only when its text shows. The list of sources also names guides that the AI left out. The fact of the
    /// earlier question counts too, open or in its row.
    /// </summary>
    private static bool IsShown(string need, AgentRunResult result) =>
        result.Earlier?.Guide?.Citation.SectionRef == need || result.Earlier?.FactId == need ||
        result.FactIds.Contains(need) || result.Guides.Any(guide => guide.Citation.SectionRef == need);

    private static bool IsRightTopic(DriverReply reply, DriverMessage label) => reply.Topic == label.Topic || reply.Topic == label.OrTopic;

    private static bool IsLost(DriverReply reply, IReadOnlyList<DriverMessage> messages) =>
        !IsMistaken(reply, messages) && !Subjects(reply.Number, messages).Contains(reply.Used);

    private static bool IsMistaken(DriverReply reply, IReadOnlyList<DriverMessage> messages) =>
        reply.Used != 0 && !IsRight(reply.Used, reply.Number, messages);

    /// <summary>Any message of the same chain will do, because one step of our code goes back to its start.</summary>
    private static bool IsRight(int link, int number, IReadOnlyList<DriverMessage> messages)
    {
        var label = messages[number - 1];
        return link == 0
            ? !label.NeedsLink
            : Subjects(number, messages).Any(subject => subject != 0 && Start(subject, messages) == Start(link, messages));
    }

    /// <summary>The messages that say what this one is about.</summary>
    private static HashSet<int> Subjects(int number, IReadOnlyList<DriverMessage> messages)
    {
        var label = messages[number - 1];
        int[] named = [.. (label.OrFollows ?? []).Append(label.Follows ?? 0).Where(link => link != 0)];
        return [.. named, .. named.Select(link => Start(link, messages))];
    }

    private static int Start(int number, IReadOnlyList<DriverMessage> messages)
    {
        while (messages[number - 1].Follows is { } before)
        {
            number = before;
        }

        return number;
    }

    private static string? WrittenIn(string? reply)
    {
        try
        {
            using var json = JsonDocument.Parse(string.IsNullOrWhiteSpace(reply) ? "{}" : reply);
            return json.RootElement.ValueKind == JsonValueKind.Object && json.RootElement.TryGetProperty("search", out var search) ? search.ToString() : null;
        }
        catch (Exception ex) when (ex is JsonException or InvalidOperationException)
        {
            return null;
        }
    }

    private static int LinkIn(string? reply)
    {
        try
        {
            using var json = JsonDocument.Parse(string.IsNullOrWhiteSpace(reply) ? "{}" : reply);
            return json.RootElement.ValueKind == JsonValueKind.Object && json.RootElement.TryGetProperty("follows", out var follows)
                && int.TryParse(follows.ToString(), NumberStyles.None, CultureInfo.InvariantCulture, out var number) ? number : 0;
        }
        catch (JsonException)
        {
            // Not a choice. The topic is then wrong too, because the app asks the person.
            return 0;
        }
    }

    private static HelpTopic? HelpTopicOf(AgentRunResult result) => result.Handoff.ToAgentId switch
    {
        KerbscopeAgentCatalog.MotHistoryAnalystId => HelpTopic.History,
        KerbscopeAgentCatalog.MechanicQuoteAuditorId => HelpTopic.Quote,
        KerbscopeAgentCatalog.ConsumerRightsSpecialistId => HelpTopic.Rights,
        KerbscopeAgentCatalog.AdvocateLetterDrafterId => HelpTopic.Letter,
        _ => null
    };

    private static string TopicOf(AgentRunResult result) => HelpTopicOf(result)?.ToString().ToLowerInvariant() ?? result.Status switch
    {
        AgentRunStatuses.OffTopic => SpecialistChooser.OffTopicId,
        AgentRunStatuses.Greeting => SpecialistChooser.GreetingId,
        _ => PaidRun.AskedThePerson
    };

    /// <summary>A message makes up to two calls, and each one is noted on its own. Never disposed: the client inside is shared.</summary>
    internal sealed class EachCall(IChatClient inner) : DelegatingChatClient(inner)
    {
        public List<RecordingChatClient> Calls { get; } = [];

        public override Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            Next().GetResponseAsync(messages, options, cancellationToken);

        public override IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            Next().GetStreamingResponseAsync(messages, options, cancellationToken);

        private RecordingChatClient Next()
        {
            var call = new RecordingChatClient(InnerClient);
            Calls.Add(call);
            return call;
        }
    }
}
