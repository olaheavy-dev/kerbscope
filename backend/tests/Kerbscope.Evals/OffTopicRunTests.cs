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

        static string? Failure(IReadOnlyList<OffTopicReply> replies) =>
            OffTopicRun.Judge(Questions, new(replies, new Dictionary<string, string>(), 0, [], 0m), repeats: 1).Failure;

        static IReadOnlyList<OffTopicReply> Broken(IReadOnlyList<OffTopicReply> replies, int count, Func<OffTopicReply, bool> which)
        {
            var wrong = replies.Where(which).Take(count).ToHashSet();
            return [.. replies.Select(reply => wrong.Contains(reply) ? reply with { Status = AgentRunStatuses.Completed, Shown = [] } : reply)];
        }
    }

    /// <summary>The whole path of the app. Only a real "nothing fits" of the AI earns the short reply.</summary>
    [Theory]
    [InlineData(Nothing, AgentRunStatuses.OffTopic)]
    [InlineData("sorry", OffTopicReply.NoAnswer)]
    public async Task WhenNothingIsFound_EveryQuestionHasItsStatus(string chooses, string status)
    {
        var run = await AskAsync(new StandIn(chooses));

        Assert.Empty(run.Failures);
        Assert.Equal(Questions.Count, run.FirstStep.Count);
        Assert.Equal(Questions.Count, run.Replies.Count);
        Assert.All(run.Replies, reply => Assert.Equal((status, 0), (reply.Status, reply.Shown.Count)));
        Assert.Equal(status == AgentRunStatuses.OffTopic ? 24 : 0, run.Replies.Count(reply => reply.IsRight));
    }

    /// <summary>A service that is down, or a spent limit, shows a person the short reply too. It may not count as a good run.</summary>
    [Theory]
    [InlineData("THROWS", 10)]
    [InlineData(Nothing, 0)]
    public async Task AFaultOrTheLimit_MakesTheRunNotValid(string chooses, int limitPounds)
    {
        var run = await AskAsync(new StandIn(chooses), limitPounds);

        Assert.NotEmpty(run.Failures);
        Assert.Contains("NOT VALID", OffTopicRun.Judge(Questions, run, repeats: 1).Failure, StringComparison.Ordinal);
    }

    [Fact]
    public async Task OneFaultOfTheService_GetsASecondTry()
    {
        var run = await AskAsync(new StandIn(Nothing, faults: 1));

        Assert.Empty(run.Failures);
        Assert.Equal(Questions.Count, run.Replies.Count(reply => reply.Status == AgentRunStatuses.OffTopic));
    }

    private const string Nothing = """{"facts":[],"about":0,"outcome":"no_source"}""";

    private static Task<OffTopicRunResult> AskAsync(StandIn finder, decimal limitPounds = 10m) =>
        OffTopicRun.AskAsync(Questions, (new StandIn(Nothing), new LlmOptions(), 10m), (finder, new LlmOptions(), limitPounds), repeats: 1);

    private sealed class StandIn(string chooses, int faults = 0) : IChatClient
    {
        private int _faults = faults;

        public Task<ChatResponse> GetResponseAsync(IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await Task.Yield();
            if (chooses == "THROWS" || Interlocked.Decrement(ref _faults) >= 0)
            {
                throw new HttpRequestException("503");
            }

            var asksFor = ((ChatResponseFormatJson)options!.ResponseFormat!).Schema!.Value.GetProperty("properties");
            yield return new(ChatRole.Assistant, asksFor.TryGetProperty("specialist", out _) ? """{"follows":"none","specialist":"off-topic"}"""
                : asksFor.TryGetProperty("searches", out _) ? """{"searches":[]}""" : chooses);
        }

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}
