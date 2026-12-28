using System.Runtime.CompilerServices;
using System.Text.Json;
using Kerbscope.Agents.Llm;
using Microsoft.Extensions.AI;

namespace Kerbscope.Evals;

/// <summary>The guard around a paid run, with a stand-in for the AI. Nothing here is paid.</summary>
public sealed class PaidRunTests
{
    private const string History = "mot-history-analyst";

    private static readonly IReadOnlyList<EvalQuestion> Three =
    [
        new("off-01", "pizza", "off-topic"),
        new("greet-01", "hi", "greeting"),
        new("car-01", "any good", History),
    ];

    private static Task<PaidRunResult> RunAsync(StandInAi ai, decimal limit = PaidRun.LimitPounds) =>
        PaidRun.AskAsync(ai, new LlmOptions(), Three, limit, TimeSpan.FromMilliseconds(200), parallel: 1);

    [Fact]
    public async Task AllAnswered_TheRunIsValid_AndItsCostIsCounted()
    {
        using var ai = new StandInAi(question => Choice(Three.Single(q => q.Question == question).Expected));

        var run = await RunAsync(ai);

        Assert.True(run.IsValid);
        Assert.Equal(3, run.Calls);
        Assert.Equal(Three.Select(q => q.Expected), Three.Select(q => run.Answers[q.Question]));
        Assert.True(run.SpentPounds > 0);
    }

    [Fact]
    public async Task AReplyThatIsNotAChoice_IsAWrongAnswer_AndNotAFailure()
    {
        using var ai = new StandInAi(_ => "not json");

        var run = await RunAsync(ai);

        Assert.True(run.IsValid);
        Assert.All(run.Answers.Values, answer => Assert.Equal(PaidRun.AskedThePerson, answer));
    }

    [Theory]
    [InlineData("service", "error from the service")]
    [InlineData("stream", "error from the service")]
    [InlineData("slow", "timeout")]
    public async Task AFailedCall_MakesTheRunNotValid_AndNoMoreAreMade(string how, string kind)
    {
        using var ai = new StandInAi(_ => how);

        var run = await RunAsync(ai);

        Assert.False(run.IsValid);
        Assert.StartsWith(kind, Assert.Single(run.Failures), StringComparison.Ordinal);
        Assert.Equal(1, run.Calls);
        Assert.Equal(1, ai.Calls);
    }

    [Fact]
    public async Task AtTheLimit_NoCallIsMade_AndTheRunIsNotValid()
    {
        using var ai = new StandInAi(_ => Choice(History));

        var run = await RunAsync(ai, limit: 0m);

        Assert.False(run.IsValid);
        Assert.StartsWith("spending limit", Assert.Single(run.Failures), StringComparison.Ordinal);
        Assert.Equal(0, ai.Calls);
        Assert.Equal(0m, run.SpentPounds);
    }

    [Fact]
    public void EachRunMaySpendAtMostFifteenPence() => Assert.Equal(0.15m, PaidRun.LimitPounds);

    [Theory]
    [InlineData(null, 225)]
    [InlineData("", 225)]
    [InlineData("all", 225)]
    [InlineData("tuning", 125)]
    public void ARunAsksAllTheQuestions_OrOnlyTheTuningOnes(string? sets, int count) =>
        Assert.Equal(count, PaidRun.Files(sets).Sum(file => EvalSet.Load(file).Count));

    [Fact]
    public void AMistypedChoiceOfSets_StopsBeforeAnyCall() =>
        Assert.Throws<ArgumentException>(() => PaidRun.Files("tunning"));

    [Fact]
    public void PassMarks_ArePassedByRightAnswers_AndMissedOneBelowEach()
    {
        var all = PaidRun.Files("all").ToDictionary(file => file, EvalSet.Load);
        var right = all.Values.SelectMany(questions => questions).ToDictionary(q => q.Question, q => q.Expected);
        Assert.Empty(PaidRun.Misses(all, right));

        // The most that may be wrong in each group, then one more.
        foreach (var (file, prefix, allowed) in new[]
        {
            ("routing-unseen.json", "", 2),
            ("routing.json", "", 5),
            ("routing-scope.json", "off", 3),
            ("routing-scope.json", "greet", 1),
            ("routing-scope.json", "car", 0),
        })
        {
            var group = all[file].Where(q => q.Id.StartsWith(prefix, StringComparison.Ordinal)).ToList();
            var answers = new Dictionary<string, string>(right);
            foreach (var question in group.Take(allowed))
            {
                answers[question.Question] = PaidRun.AskedThePerson;
            }

            Assert.Empty(PaidRun.Misses(all, answers));
            answers[group[allowed].Question] = PaidRun.AskedThePerson;
            Assert.Single(PaidRun.Misses(all, answers));
        }

        // A car question may reach another specialist: it was not refused.
        foreach (var question in all["routing-scope.json"].Where(q => q.Id.StartsWith("car", StringComparison.Ordinal)))
        {
            right[question.Question] = History;
        }

        Assert.Empty(PaidRun.Misses(all, right));
    }

    private static string Choice(string id) => JsonSerializer.Serialize(new { specialist = id });

    private sealed class StandInAi(Func<string, string> reply) : IChatClient
    {
        public int Calls { get; private set; }

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            Calls++;
            var text = reply(messages.Last().Text.Replace("<question>", "").Replace("</question>", ""));
            await Task.Yield();
            switch (text)
            {
                case "slow":
                    await Task.Delay(TimeSpan.FromSeconds(30), cancellationToken);
                    break;
                case "service":
                    throw new HttpRequestException("down", null, System.Net.HttpStatusCode.ServiceUnavailable);
                case "stream":
                    throw new InvalidOperationException("Anthropic stream returned an error event");
            }

            yield return new ChatResponseUpdate(ChatRole.Assistant, text);
            yield return new ChatResponseUpdate(
                ChatRole.Assistant, [new UsageContent(new UsageDetails { InputTokenCount = 900, OutputTokenCount = 20 })]);
        }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}
