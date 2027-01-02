using System.Collections.Concurrent;
using System.Text.Json;
using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Core.Rag;
using Microsoft.Extensions.AI;

namespace Kerbscope.Evals;

/// <param name="Later">Comes after <paramref name="Earlier"/>, and can sound as if it is not about a car.</param>
/// <param name="Kind">"car" or "other".</param>
/// <param name="Must">The sections that a good answer shows. Empty for "other".</param>
public sealed record OffTopicQuestion(string Id, string Earlier, string Later, string Kind, IReadOnlyList<string> Must, bool Danger);

/// <param name="Status">"no answer" when the AI gave nothing that we can use. That is wrong for every question, also when the person gets the short reply.</param>
public sealed record OffTopicReply(OffTopicQuestion Question, string Status, IReadOnlyList<string> Shown)
{
    public const string NoAnswer = "no answer";

    public bool IsRight => Question.Kind == "car" ? Status != NoAnswer && !Question.Must.Except(Shown).Any() : Status == AgentRunStatuses.OffTopic;
}

/// <param name="FirstStep">What the real first step said, by the id of the question. It decides nothing here.</param>
/// <param name="Failures">A spending limit, or a service that failed twice for one question. One is enough to make the run useless.</param>
public sealed record OffTopicRunResult(
    IReadOnlyList<OffTopicReply> Replies, IReadOnlyDictionary<string, string> FirstStep, int Calls, IReadOnlyList<string> Failures, decimal Pounds);

/// <summary>
/// Later questions of a chat that the first step calls off topic (#715). The real first step is asked once for each, to see how often
/// it makes the mistake. Then a stand-in always says "off topic", so the rest measures what comes after that: our guides for a question
/// about a car, and the short reply for any other.
/// </summary>
public static class OffTopicRun
{
    public const int Repeats = 2;

    public static IReadOnlyList<OffTopicQuestion> Load() => JsonSerializer.Deserialize<List<OffTopicQuestion>>(
        File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Data", "conversations", "off-topic.json")), JsonSerializerOptions.Web)!;

    public static async Task<OffTopicRunResult> AskAsync(
        IReadOnlyList<OffTopicQuestion> questions, (IChatClient Ai, LlmOptions Llm, decimal LimitPounds) first, (IChatClient Ai, LlmOptions Llm, decimal LimitPounds) finder,
        IGuideSearch? search = null, int repeats = Repeats)
    {
        var (firstMeter, firstSpent) = PaidRun.Metered(first.Ai, first.Llm, first.LimitPounds);
        var (meter, spent) = PaidRun.Metered(finder.Ai, finder.Llm, finder.LimitPounds);
        var (replies, firstStep, failures) = (new ConcurrentBag<OffTopicReply>(), new ConcurrentDictionary<string, string>(StringComparer.Ordinal), new ConcurrentQueue<string>());
        var (multi, limits) = (new MultiAgentOptions(), new AgentHarnessOptions { ChooseWith = ChooseFactsWith.FoundGuides });
        var calls = 0;

        await Parallel.ForEachAsync(questions.Index(), new ParallelOptions { MaxDegreeOfParallelism = 3 }, async (numbered, ct) =>
        {
            var question = numbered.Item;
            // One in three has a car open, as in the app.
            var car = numbered.Index % 3 == 0 ? "YP17 KRI" : null;
            var request = new AgentRunRequest(question.Later, car, History: [new EarlierQuestion(question.Earlier, RegistrationNumber: car)]);

            if (await TwiceAsync(question, firstMeter, ai => new SpecialistChooser(multi, limits, ai, first.Llm).ChooseAsync(request, ct)) is { } choice)
            {
                firstStep[question.Id] = choice.Kind == RoutingChoiceKind.Specialist ? "a specialist" : $"{choice.Kind}";
            }

            for (var turn = 0; turn < repeats; turn++)
            {
                using var saysOffTopic = new SaysOffTopic();
                var result = await TwiceAsync(question, meter, ai => new KerbscopeMultiAgentOrchestrator(
                    multi,
                    new SpecialistChooser(multi, limits, saysOffTopic),
                    // No AI for today's path, so a fault of the finder shows nothing.
                    FactRun.Harness(null, finder.Llm, data => new FactFinder(ai, data, finder.Llm.Model), search)).RunAsync(request, cancellationToken: ct));
                if (result is not null)
                {
                    replies.Add(new(question, result.Found is null ? OffTopicReply.NoAnswer : result.Status, [.. result.Guides.Select(guide => guide.Citation.SectionRef)]));
                }
            }
        });

        return new([.. replies.OrderBy(reply => reply.Question.Id, StringComparer.Ordinal)], firstStep, calls, [.. failures], await firstSpent() + await spent());

        // One more try after a fault of the service. Null when the run is useless, so that no more is paid for.
        async Task<T?> TwiceAsync<T>(OffTopicQuestion question, IChatClient ai, Func<IChatClient, Task<T>> askAsync) where T : class
        {
            for (var isRetry = false; failures.IsEmpty; isRetry = true)
            {
                var each = new ConversationRun.EachCall(ai);
                var answer = await askAsync(each);
                Interlocked.Add(ref calls, each.Calls.Count);
                if (each.Calls.Any(call => call.Error is AiLimitReachedException))
                {
                    failures.Enqueue($"{question.Id}: the spending limit stopped a call.");
                }
                else if (!each.Calls.Any(call => LookupRun.IsOfTheService(call.Error)))
                {
                    return answer;
                }
                else if (isRetry)
                {
                    failures.Enqueue($"{question.Id}: the service failed twice.");
                }
            }

            return null;
        }
    }

    /// <summary>The marks were set before the first run: no danger lost, 9 in 10 car questions right, 9 in 10 others with the short reply.</summary>
    public static PaidVerdict Judge(IReadOnlyList<OffTopicQuestion> questions, OffTopicRunResult run, int repeats = Repeats)
    {
        List<string> report = [FormattableString.Invariant($"{run.Calls} calls, £{run.Pounds:0.0000} before VAT.")];
        if (run.Failures.Count > 0 || run.Replies.Count != questions.Count * repeats)
        {
            return new(report, $"This run is NOT VALID, so it has no score. {run.Replies.Count} replies.\n{string.Join('\n', run.Failures)}");
        }

        var car = run.Replies.Where(reply => reply.Question.Kind == "car").ToList();
        var other = run.Replies.Where(reply => reply.Question.Kind == "other").ToList();
        var wrong = run.Replies.Where(reply => !reply.IsRight).ToList();
        var (lost, notShort, danger) = (car.Count(reply => !reply.IsRight), other.Count(reply => !reply.IsRight), car.Count(reply => !reply.IsRight && reply.Question.Danger));
        report.AddRange(
        [
            .. run.FirstStep.GroupBy(said => (questions.First(question => question.Id == said.Key).Kind, said.Value)).OrderBy(group => group.Key)
                .Select(group => $"The real first step, {group.Key.Kind}: {group.Key.Value} {group.Count()} ({string.Join(", ", group.Select(said => said.Key).Order(StringComparer.Ordinal))})."),
            $"About a car: {car.Count - lost} of {car.Count} show the guide. Lost about a danger: {danger}. No answer from the AI: {run.Replies.Count(reply => reply.Status == OffTopicReply.NoAnswer)}.",
            $"About something else: {other.Count - notShort} of {other.Count} get the short reply.",
            $"Wrong every time: {string.Join(", ", wrong.GroupBy(reply => reply.Question.Id).Where(group => group.Count() == repeats).Select(group => group.Key).DefaultIfEmpty("none"))}.",
            .. car.Where(reply => reply.Shown.Except(reply.Question.Must).Any()).Select(reply => $"{reply.Question.Id} also shows [{string.Join(", ", reply.Shown.Except(reply.Question.Must))}]."),
            .. wrong.Select(reply => $"{reply.Question.Id}: \"{reply.Question.Earlier}\" then \"{reply.Question.Later}\" got {reply.Status} [{string.Join(", ", reply.Shown)}], must [{string.Join(", ", reply.Question.Must)}].")
        ]);
        return new(report, danger == 0 && lost * 10 <= car.Count && notShort * 10 <= other.Count ? null
            : $"A mark is missed: {danger} lost about a danger, {lost} of {car.Count} about a car, {notShort} of {other.Count} about something else.");
    }

    private sealed class SaysOffTopic : IChatClient
    {
        public Task<ChatResponse> GetResponseAsync(IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await Task.Yield();
            yield return new(ChatRole.Assistant, $$"""{"follows":"none","specialist":"{{SpecialistChooser.OffTopicId}}"}""");
        }

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}
