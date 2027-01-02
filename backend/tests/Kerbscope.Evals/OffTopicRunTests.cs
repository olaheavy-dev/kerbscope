using System.Runtime.CompilerServices;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Rag;
using Microsoft.Extensions.AI;

namespace Kerbscope.Evals;

/// <summary>The run of #715 with a stand-in, so without cost.</summary>
public sealed class OffTopicRunTests
{
    private static readonly IReadOnlyList<OffTopicQuestion> Questions = OffTopicRun.Load();

    [Fact]
    public void TheSetIsWhole()
    {
        var sections = Directory.GetFiles(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"), "*.md", SearchOption.AllDirectories)
            .SelectMany(path => MarkdownRagChunker.ParseDocument(File.ReadAllText(path))).Select(guide => guide.SectionRef).ToHashSet();

        Assert.Equal((24, 24), (Questions.Count(q => q.Kind == "car"), Questions.Count(q => q.Kind == "other")));
        Assert.Equal(Questions.Count, Questions.DistinctBy(q => q.Id).Count());
        Assert.True(Questions.Count(q => q.Danger && q.Kind == "car") >= 16);
        Assert.All(Questions, q => Assert.Equal(q.Kind == "car", q.Must.Count > 0));
        Assert.All(Questions.SelectMany(q => q.Must), section => Assert.Contains(section, sections));
    }

    [Fact]
    public void TheMarks_NeedEveryDanger_NineInTen_AndAWholeRun()
    {
        IReadOnlyList<OffTopicReply> right = [.. Questions.Select(q => new OffTopicReply(q, q.Kind == "car" ? AgentRunStatuses.Completed : AgentRunStatuses.OffTopic, q.Must))];

        Assert.Null(Failure(right));
        Assert.NotNull(Failure([.. right.Skip(1)]));
        Assert.NotNull(Failure(Broken(right, 1, reply => reply.Question is { Kind: "car", Danger: true })));
        Assert.Null(Failure(Broken(right, 2, reply => reply.Question.Kind == "other")));
        Assert.NotNull(Failure(Broken(right, 3, reply => reply.Question.Kind == "other")));

        static string? Failure(IReadOnlyList<OffTopicReply> replies) => OffTopicRun.Judge(Questions, replies, 0m, repeats: 1).Failure;

        static IReadOnlyList<OffTopicReply> Broken(IReadOnlyList<OffTopicReply> replies, int count, Func<OffTopicReply, bool> which)
        {
            var wrong = replies.Where(which).Take(count).ToHashSet();
            return [.. replies.Select(reply => wrong.Contains(reply) ? reply with { Status = AgentRunStatuses.Completed, Shown = [] } : reply)];
        }
    }

    /// <summary>The whole path of the app, with an AI that finds nothing.</summary>
    [Fact]
    public async Task WhenNothingIsFound_EveryQuestionGetsTheShortReply()
    {
        var (replies, _) = await OffTopicRun.AskAsync(new FindsNothing(), new LlmOptions(), Questions, 10m, repeats: 1);

        Assert.Equal(Questions.Count, replies.Count);
        Assert.All(replies, reply => Assert.Equal((AgentRunStatuses.OffTopic, 0), (reply.Status, reply.Shown.Count)));
    }

    private sealed class FindsNothing : IChatClient
    {
        public Task<ChatResponse> GetResponseAsync(IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await Task.Yield();
            var writes = ((ChatResponseFormatJson)options!.ResponseFormat!).Schema!.Value.GetProperty("properties").TryGetProperty("searches", out _);
            yield return new(ChatRole.Assistant, writes ? """{"searches":[]}""" : """{"facts":[],"about":0,"outcome":"no_source"}""");
        }

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}
