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

public sealed record OffTopicReply(OffTopicQuestion Question, string Status, IReadOnlyList<string> Shown);

/// <summary>
/// Later questions of a chat that the first step calls off topic (#715). The first step is a stand-in that always says so. So this
/// measures only what comes after it: our guides for a question about a car, and the short reply for any other.
/// </summary>
public static class OffTopicRun
{
    public const int Repeats = 2;

    public static IReadOnlyList<OffTopicQuestion> Load() => JsonSerializer.Deserialize<List<OffTopicQuestion>>(
        File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Data", "conversations", "off-topic.json")), JsonSerializerOptions.Web)!;

    public static async Task<(IReadOnlyList<OffTopicReply> Replies, decimal Pounds)> AskAsync(
        IChatClient ai, LlmOptions llm, IReadOnlyList<OffTopicQuestion> questions, decimal limitPounds, IGuideSearch? search = null, int repeats = Repeats)
    {
        var (meter, spent) = PaidRun.Metered(ai, llm, limitPounds);
        var replies = new ConcurrentBag<OffTopicReply>();
        await Parallel.ForEachAsync(Enumerable.Repeat(questions, repeats).SelectMany(all => all), new ParallelOptions { MaxDegreeOfParallelism = 3 }, async (question, ct) =>
        {
            using var saysOffTopic = new SaysOffTopic();
            var multi = new MultiAgentOptions();
            var chooser = new SpecialistChooser(multi, new AgentHarnessOptions { ChooseWith = ChooseFactsWith.FoundGuides }, saysOffTopic);
            // Without an AI for today's path, a fault of the finder shows nothing, so it counts as a miss.
            var harness = FactRun.Harness(null, llm, data => new FactFinder(meter, data, llm.Model), search);
            var result = await new KerbscopeMultiAgentOrchestrator(multi, chooser, harness)
                .RunAsync(new AgentRunRequest(question.Later, null, History: [new EarlierQuestion(question.Earlier)]), cancellationToken: ct);
            replies.Add(new(question, result.Status, [.. result.Guides.Select(guide => guide.Citation.SectionRef)]));
        });
        return ([.. replies.OrderBy(reply => reply.Question.Id, StringComparer.Ordinal)], await spent());
    }

    /// <summary>The marks were set before the first run: no danger lost, 9 in 10 car questions right, 9 in 10 others with the short reply.</summary>
    public static PaidVerdict Judge(IReadOnlyList<OffTopicQuestion> questions, IReadOnlyList<OffTopicReply> replies, decimal pounds, int repeats = Repeats)
    {
        var car = replies.Where(reply => reply.Question.Kind == "car").ToList();
        var other = replies.Where(reply => reply.Question.Kind == "other").ToList();
        var lost = car.Where(reply => reply.Question.Must.Except(reply.Shown).Any()).ToList();
        var notShort = other.Where(reply => reply.Status != AgentRunStatuses.OffTopic).ToList();
        var danger = lost.Count(reply => reply.Question.Danger);
        List<string> report =
        [
            FormattableString.Invariant($"£{pounds:0.0000} before VAT. The first step always said \"off topic\"."),
            $"About a car: {car.Count - lost.Count} of {car.Count} show the guide. Lost about a danger: {danger}.",
            $"About something else: {other.Count - notShort.Count} of {other.Count} get the short reply.",
            .. lost.Concat(notShort).Select(reply => $"{reply.Question.Id}: \"{reply.Question.Earlier}\" then \"{reply.Question.Later}\" got {reply.Status} [{string.Join(", ", reply.Shown)}], must [{string.Join(", ", reply.Question.Must)}].")
        ];
        var isMet = replies.Count == questions.Count * repeats && danger == 0 && lost.Count * 10 <= car.Count && notShort.Count * 10 <= other.Count;
        return new(report, isMet ? null : $"A mark is missed: {danger} lost about a danger, {lost.Count} of {car.Count} about a car, {notShort.Count} of {other.Count} about something else, {replies.Count} replies.");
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
