using System.Globalization;
using System.Net;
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

    private static Task<PaidRunResult> RunAsync(IChatClient ai, decimal limit = PaidRun.LimitPounds) =>
        PaidRun.AskAsync(ai, new LlmOptions(), Three, limit, TimeSpan.FromMilliseconds(200), parallel: 1, retryWait: TimeSpan.Zero);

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
    [InlineData("refusal")]
    [InlineData("max_tokens")]
    public async Task AReplyThatTheModelStopped_IsAWrongAnswer_AndIsNotAskedAgain(string stopReason)
    {
        // Through the real client, so that the words it uses for this stay the ones that the run reads.
        using var service = new StandInService(stopReason);
        using var http = new HttpClient(service);
        using var client = new AnthropicChatClient(http, new LlmOptions { ApiKey = "test" });

        var run = await RunAsync(client);

        Assert.True(run.IsValid);
        Assert.Equal(3, run.Calls);
        Assert.All(Three, q => Assert.Equal(PaidRun.AskedThePerson, run.Answers[q.Question]));
    }

    [Theory]
    [InlineData("slow")]
    [InlineData("429")]
    [InlineData("500")]
    [InlineData("503")]
    [InlineData("overloaded")]
    [InlineData("refused connection")]
    [InlineData("no status")]
    [InlineData("dropped")]
    [InlineData("api_error")]
    [InlineData("timeout_error")]
    [InlineData("rate_limit_error")]
    public async Task AFaultThatPasses_IsAskedOnceMore(string fault)
    {
        var asked = 0;
        using var ai = new StandInAi(_ => asked++ == 0 ? fault : Choice(History));

        var run = await RunAsync(ai);

        Assert.True(run.IsValid);
        Assert.Equal(4, run.Calls);
        Assert.Equal(3, run.Answers.Count);
        Assert.InRange(run.SpentPounds, 0.000001m, PaidRun.LimitPounds);
    }

    [Theory]
    [InlineData("slow", "timeout")]
    [InlineData("429", "error from the service")]
    [InlineData("503", "error from the service")]
    [InlineData("overloaded", "error from the service")]
    [InlineData("refused connection", "error from the service")]
    [InlineData("dropped", "error from the service")]
    public async Task AFaultTwice_MakesTheRunNotValid_AndNoMoreAreMade(string fault, string kind)
    {
        using var ai = new StandInAi(_ => fault);

        var run = await RunAsync(ai);

        Assert.False(run.IsValid);
        Assert.StartsWith($"off-01: {kind}", Assert.Single(run.Failures), StringComparison.Ordinal);
        Assert.Equal(2, ai.Calls);
        Assert.Empty(run.Answers);
    }

    [Theory]
    [InlineData("400")]
    [InlineData("401")]
    [InlineData("404")]
    [InlineData("stream")]
    [InlineData("invalid_request_error")]
    [InlineData("authentication_error")]
    public async Task AnyOtherFailure_IsNotAskedAgain(string fault)
    {
        using var ai = new StandInAi(_ => fault);

        var run = await RunAsync(ai);

        Assert.False(run.IsValid);
        Assert.Equal(1, ai.Calls);
    }

    [Fact]
    public async Task AnOverloadedErrorInsideTheStream_IsAskedOnceMore()
    {
        // Through the real client, so that the words it uses for this stay the ones that the run reads.
        using var service = new FaultOnce(
            "data: {\"type\":\"error\",\"error\":{\"type\":\"overloaded_error\",\"message\":\"Overloaded\"}}\n");
        using var http = new HttpClient(service);
        using var client = new AnthropicChatClient(http, new LlmOptions { ApiKey = "test" });

        var run = await RunAsync(client);

        Assert.True(run.IsValid);
        Assert.Equal(4, run.Calls);
        Assert.Equal(3, run.Answers.Count);
    }

    [Fact]
    public async Task AStreamThatEndsBeforeItsLastMessage_IsAskedOnceMore()
    {
        using var service = new FaultOnce("data: {\"type\":\"ping\"}\n");
        using var http = new HttpClient(service);
        using var client = new AnthropicChatClient(http, new LlmOptions { ApiKey = "test" });

        var run = await RunAsync(client);

        Assert.True(run.IsValid);
        Assert.Equal(4, run.Calls);
    }

    [Theory]
    [InlineData("overloaded")]
    [InlineData("dropped")]
    public async Task ARepeat_CountsWhatTheFirstAttemptMayHaveCost(string fault)
    {
        using var first = new StandInAi(_ => fault);
        var twice = await RunAsync(first);

        // Room for one attempt and no more.
        using var second = new StandInAi(_ => fault);
        var once = await RunAsync(second, limit: twice.SpentPounds * 0.75m);

        Assert.StartsWith("off-01: spending limit", Assert.Single(once.Failures), StringComparison.Ordinal);
        Assert.Equal(1, second.Calls);
        Assert.Equal(twice.SpentPounds / 2, once.SpentPounds);
    }

    [Fact]
    public async Task WithManyCallsAtOnce_AFailureStopsTheRest_AndKeepsWhatWasPaidFor()
    {
        var many = Enumerable.Range(1, 30).Select(i => new EvalQuestion($"car-{i}", $"question {i}", History)).ToList();
        using var ai = new StandInAi(question => question == "question 1" ? "400" : "wait");

        var run = await PaidRun.AskAsync(ai, new LlmOptions(), many, parallel: 5);

        Assert.False(run.IsValid);
        // Only the calls already on their way, never the other questions.
        Assert.InRange(ai.Calls, 1, 5);
        Assert.Equal(ai.Calls - 1, run.Answers.Count);
    }

    [Fact]
    public async Task AtTheLimitPartWay_TheRunStops_AndShowsTheAnswersPaidFor()
    {
        var six = Enumerable.Range(1, 6).Select(i => new EvalQuestion($"car-{i}", $"question {i}", History)).ToList();
        // About 3.8p for each call, so the fourth takes the run past 15p.
        using var ai = new StandInAi(_ => Choice(History), tokensIn: 500_000);

        var run = await PaidRun.AskAsync(ai, new LlmOptions(), six, parallel: 1);
        var verdict = PaidRun.Judge(new Dictionary<string, IReadOnlyList<EvalQuestion>> { ["routing.json"] = six }, run);

        Assert.StartsWith("car-5: spending limit", Assert.Single(run.Failures), StringComparison.Ordinal);
        Assert.Equal(4, ai.Calls);
        Assert.Contains("car-4: \"question 4\" got mot-history-analyst, expected mot-history-analyst.", verdict.Report);
        Assert.DoesNotContain(verdict.Report, line => line.StartsWith("car-5", StringComparison.Ordinal));
        Assert.StartsWith("This run is NOT VALID", verdict.Failure, StringComparison.Ordinal);
    }

    [Fact]
    public async Task AtNoLimit_NoCallIsMade()
    {
        using var ai = new StandInAi(_ => Choice(History));

        var run = await RunAsync(ai, limit: 0m);

        Assert.False(run.IsValid);
        Assert.Equal(0, ai.Calls);
        Assert.Equal(0m, run.SpentPounds);
    }

    [Theory]
    [InlineData("tuning", false)]
    [InlineData("all", true)]
    public void MissedMarks_FailOnlyTheRunOfAllTheSets(string sets, bool fails)
    {
        var files = PaidRun.Files(sets).ToDictionary(file => file, EvalSet.Load);
        var wrong = files.Values.SelectMany(q => q).ToDictionary(q => q.Question, _ => PaidRun.AskedThePerson);

        var verdict = PaidRun.Judge(files, new PaidRunResult(wrong, wrong.Count, [], 0.01m));

        Assert.Contains(verdict.Report, line => line.StartsWith("Routing: 0 of 65", StringComparison.Ordinal));
        Assert.Equal(fails, verdict.Failure is not null);
    }

    [Fact]
    public async Task TheInstructions_RepeatNoTestQuestion()
    {
        var instructions = "";
        using var ai = new StandInAi(_ => Choice(History), seen: text => instructions = text);
        await RunAsync(ai);
        Assert.StartsWith("You sort questions", instructions, StringComparison.Ordinal);

        static string[] Words(string text) => new string(
                [.. text.ToLowerInvariant().Replace("'", "").Select(c => char.IsLetterOrDigit(c) ? c : ' ')])
            .Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var said = $" {string.Join(' ', Words(instructions))} ";

        var repeated =
            from question in PaidRun.Files("all").Append("search.json").SelectMany(EvalSet.Load)
            let words = Words(question.Question)
            // Four words in a row, or all of a short question of three.
            from start in Enumerable.Range(0, Math.Max(words.Length - 3, words.Length == 3 ? 1 : 0))
            let run = string.Join(' ', words.Skip(start).Take(4))
            where said.Contains($" {run} ", StringComparison.Ordinal)
            select $"{question.Id}: {run}";

        Assert.Empty(repeated);
    }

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

    private sealed class StandInService(string stopReason) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(
                    $"data: {{\"type\":\"message_delta\",\"delta\":{{\"stop_reason\":\"{stopReason}\"}}}}\n" +
                    "data: {\"type\":\"message_stop\"}\n")
            });
    }

    private sealed class FaultOnce(string first) : HttpMessageHandler
    {
        private int _asked;

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var body = _asked++ == 0
                ? first
                : "data: {\"type\":\"content_block_delta\",\"delta\":{\"type\":\"text_delta\",\"text\":\"{}\"}}\n" +
                  "data: {\"type\":\"message_stop\"}\n";
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(body) });
        }
    }

    private sealed class StandInAi(
        Func<string, string> reply, long tokensIn = 900, Action<string>? seen = null) : IChatClient
    {
        private int _calls;

        public int Calls => _calls;

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref _calls);
            IReadOnlyList<ChatMessage> sent = [.. messages];
            seen?.Invoke(options!.Instructions!);
            var text = reply(sent[^1].Text.Replace("<question>", "").Replace("</question>", ""));
            await Task.Yield();
            switch (text)
            {
                case "slow":
                    await Task.Delay(TimeSpan.FromSeconds(30), cancellationToken);
                    break;
                case "wait":
                    await Task.Delay(TimeSpan.FromMilliseconds(200), cancellationToken);
                    text = Choice(History);
                    break;
                case "400" or "401" or "404" or "429" or "500" or "503":
                    throw new HttpRequestException("no", null, (HttpStatusCode)int.Parse(text, CultureInfo.InvariantCulture));
                case "overloaded":
                    throw new InvalidOperationException("Anthropic stream returned an error event: overloaded_error: Overloaded");
                case "refused connection":
                    throw new HttpRequestException(HttpRequestError.ConnectionError, "no");
                case "no status":
                    throw new HttpRequestException("no");
                case "dropped":
                    throw new HttpIOException(HttpRequestError.ResponseEnded, "no");
                case "api_error" or "timeout_error" or "rate_limit_error" or "invalid_request_error" or "authentication_error":
                    throw new InvalidOperationException($"Anthropic stream returned an error event: {text}: no");
                case "stream":
                    throw new InvalidOperationException("Anthropic stream returned an error event");
            }

            yield return new ChatResponseUpdate(ChatRole.Assistant, text);
            yield return new ChatResponseUpdate(
                ChatRole.Assistant, [new UsageContent(new UsageDetails { InputTokenCount = tokensIn, OutputTokenCount = 20 })]);
        }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}
