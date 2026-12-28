using System.Net;
using System.Runtime.CompilerServices;
using System.Text.Json;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Models;
using Kerbscope.Infrastructure.Providers;
using Microsoft.Extensions.AI;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>The questions and the guard around the paid run that compares two models. Nothing here is paid.</summary>
public sealed class FactRunTests(ITestOutputHelper output)
{
    private static readonly IReadOnlyList<FactQuestion> Questions = FactRun.Load();

    private static readonly IReadOnlyList<FactQuestion> Two = [.. Questions.Take(2)];

    private static Task<FactRunResult> RunAsync(IChatClient ai, IReadOnlyList<FactQuestion> questions, decimal limit = FactRun.LimitPounds) =>
        FactRun.AskAsync(ai, new LlmOptions(), questions, limit, retryWait: TimeSpan.Zero);

    [Fact]
    public void ThereAreSixtyQuestions_OverMadeUpCarsOnly()
    {
        Assert.Equal(60, Questions.Count);
        Assert.Equal(60, Questions.Select(q => q.Id).Distinct().Count());
        Assert.Equal(60, Questions.Select(q => q.Question).Distinct().Count());
        Assert.Equal(
            [("history", 40), ("quote", 10), ("rights", 10)],
            Questions.GroupBy(q => q.Topic).Select(g => (g.Key, g.Count())));
        Assert.All(Questions.Where(q => q.Plate is not null), q => Assert.Contains(q.Plate, MockVehicleDataProvider.SamplePlates));
        Assert.All(Questions.Where(q => q.Topic == "history"), q => Assert.NotNull(q.Plate));
        Assert.All(Questions.Where(q => q.Topic == "quote"), q => Assert.NotEmpty(q.Quote!));
        // A private sale gets a fixed explanation and no AI call.
        Assert.All(Questions.Where(q => q.Topic == "rights"), q => Assert.Equal(SellerType.Dealer, q.Purchase!.SellerType));
    }

    [Fact]
    public async Task EveryLabelFitsWhatTheAppOffersForItsQuestion()
    {
        var wrong = new List<string>();
        foreach (var question in Questions)
        {
            // Two different choices of one fact each: what both answers show besides is what the code always shows.
            var (offered, first) = await ShownWithOnly(question, 0);
            var (_, second) = await ShownWithOnly(question, 1);
            var warnings = first.Intersect(second).ToHashSet();

            var needed = question.Needed.ToHashSet();
            if (needed.Count == 0 || !needed.IsSubsetOf(offered.Keys) || !question.NotBelong.All(offered.ContainsKey) ||
                needed.Overlaps(question.NotBelong) || warnings.Overlaps(question.NotBelong) || !warnings.SetEquals(question.Warnings))
            {
                wrong.Add($"{question.Id}: offered {string.Join(' ', offered.Keys)}; warnings {string.Join(' ', warnings)}");
            }
        }

        Assert.Empty(wrong);
    }

    [Fact]
    public async Task EachQuestionGoesToBothModels_WithTheirOwnSettings_TakingTurnsAtWhichIsFirst()
    {
        using var ai = new StandInAi(_ => "first");

        var run = await RunAsync(ai, Two);

        Assert.True(run.IsValid);
        Assert.Equal(4, run.Calls);
        Assert.Equal([FactRun.Current, FactRun.Candidate, FactRun.Candidate, FactRun.Current], ai.Options.Select(o => o.ModelId));
        Assert.Equal([256, 1000, 1000, 256], ai.Options.Select(o => o.MaxOutputTokens!.Value));
        Assert.Equal([0.2f, null, null, 0.2f], ai.Options.Select(o => o.Temperature));
        Assert.All(run.Replies, reply => Assert.Single(reply.Chosen!));
    }

    [Fact]
    public async Task TheMostThatTheRunCanCost_IsUnderItsLimit()
    {
        // A call that gives no token count is kept at the most that it can cost.
        using var ai = new StandInAi(_ => "first", tokensIn: null);

        var run = await RunAsync(ai, Questions);

        Assert.True(run.IsValid);
        Assert.Equal(120, run.Calls);
        output.WriteLine($"The most for 120 calls: £{run.SpentPounds:0.0000} before VAT.");
        Assert.InRange(run.SpentPounds, 0.01m, FactRun.LimitPounds);
    }

    [Theory]
    [InlineData("429")]
    [InlineData("503")]
    [InlineData("timeout")]
    [InlineData("overloaded")]
    public async Task AFaultThatPasses_IsAskedOnceMore(string fault)
    {
        var asked = 0;
        using var ai = new StandInAi(_ => asked++ == 0 ? fault : "first");

        var run = await RunAsync(ai, Two);

        Assert.True(run.IsValid);
        Assert.Equal(5, run.Calls);
        Assert.Equal(4, run.Replies.Count);
    }

    [Theory]
    [InlineData("timeout", 2)]
    [InlineData("503", 2)]
    [InlineData("400", 1)]
    public async Task AFaultThatStays_MakesTheRunNotValid_AndNoMoreAreMade(string fault, int calls)
    {
        using var ai = new StandInAi(_ => fault);

        var run = await RunAsync(ai, Two);
        var verdict = FactRun.Judge(Two, run);

        Assert.False(run.IsValid);
        Assert.StartsWith($"history-01 ({FactRun.Current})", Assert.Single(run.Failures), StringComparison.Ordinal);
        Assert.Equal(calls, ai.Options.Count);
        Assert.StartsWith("This run is NOT VALID", verdict.Failure, StringComparison.Ordinal);
        Assert.DoesNotContain(verdict.Report, line => line.Contains("PASS", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("refusal")]
    [InlineData("max_tokens")]
    public async Task AReplyThatTheModelStopped_IsBroken_AndIsNotAskedAgain(string stopReason)
    {
        using var service = new StandInService(stopReason);
        using var http = new HttpClient(service);
        using var client = new AnthropicChatClient(http, new LlmOptions { ApiKey = "test" });

        var run = await RunAsync(client, Two);

        Assert.True(run.IsValid);
        Assert.Equal(4, run.Calls);
        Assert.All(run.Replies, reply => Assert.Null(reply.Chosen));
    }

    [Fact]
    public async Task AReplyThatTheAppCannotUse_IsBroken()
    {
        using var ai = new StandInAi(_ => "not json");

        var run = await RunAsync(ai, Two);

        Assert.True(run.IsValid);
        Assert.All(run.Replies, reply => Assert.Null(reply.Chosen));
    }

    [Theory]
    [InlineData(null, 0.05)]
    [InlineData(900L, 0)]
    public async Task AtTheLimit_TheRunStops(long? tokensIn, double limit)
    {
        using var ai = new StandInAi(_ => "first", tokensIn);

        var run = await RunAsync(ai, Questions, (decimal)limit);

        Assert.False(run.IsValid);
        Assert.Contains("spending limit", Assert.Single(run.Failures), StringComparison.Ordinal);
        Assert.InRange(run.SpentPounds, 0m, (decimal)limit);
        Assert.True(ai.Options.Count < 120);
    }

    [Fact]
    public void TheSameRepliesFromBothModels_PassAllFourChecks()
    {
        var verdict = FactRun.Judge(Questions, Both((_, reply) => reply));

        Assert.Null(verdict.Failure);
        Assert.Equal(4, verdict.Report.Count(line => line.StartsWith("  PASS: ", StringComparison.Ordinal)));
        Assert.Contains($"RESULT: {FactRun.Candidate} passes all four checks.", verdict.Report);
        Assert.Contains(verdict.Report, line => line.StartsWith("  history: needed facts missed 0 of ", StringComparison.Ordinal));
        Assert.Contains(verdict.Report, line => line.StartsWith("  tokens: 54000 in, 1200 out; cost of these replies 4.560p", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("needed", "No topic misses more needed facts")]
    [InlineData("warning", "No more safety warnings left out")]
    [InlineData("broken", "No more broken replies")]
    [InlineData("slow", "Middle time at most 1 second longer")]
    public void AWorseCandidate_FailsThatCheck(string fault, string check)
    {
        var verdict = FactRun.Judge(Questions, Both((question, reply) => (fault, question.Id) switch
        {
            // Misses one needed fact in one topic. Every other topic is as before.
            ("needed", "rights-04") => reply with { Chosen = [.. reply.Chosen!.Except([question.Needed[0]])] },
            ("warning", "history-11") => reply with { Chosen = [.. reply.Chosen!.Except(["vehicle.ulez"])] },
            ("broken", "quote-01") => reply with { Chosen = null },
            ("slow", _) => reply with { Milliseconds = 1801 },
            _ => reply
        }));

        Assert.Contains(verdict.Report, line => line.StartsWith($"  FAIL: {check}", StringComparison.Ordinal));
        Assert.Contains($"RESULT: {FactRun.Candidate} does not pass. Stop and ask the owner.", verdict.Report);
        // The result is for the owner: a run that measured everything does not fail the test.
        Assert.Null(verdict.Failure);
    }

    [Fact]
    public void OneSecondLonger_StillPasses()
    {
        var verdict = FactRun.Judge(Questions, Both((_, reply) => reply with { Milliseconds = 1800 }));

        Assert.Contains($"RESULT: {FactRun.Candidate} passes all four checks.", verdict.Report);
    }

    /// <summary>A run in which both models chose what the labels need, with the candidate's replies changed.</summary>
    private static FactRunResult Both(Func<FactQuestion, FactReply, FactReply> candidate) => new(
        [
            .. Questions.SelectMany(q =>
            {
                IReadOnlyList<string> ids = [.. q.Needed.Union(q.Warnings)];
                var reply = new FactReply(q.Id, FactRun.Current, ids, 900, 20, 800);
                return new[] { reply, candidate(q, reply with { Model = FactRun.Candidate }) };
            })
        ],
        120,
        [],
        0.05m);

    /// <returns>The facts offered, by id, and the ids that the answer shows when the AI chooses only one.</returns>
    private static async Task<(Dictionary<string, string> Offered, IReadOnlyList<string> Shown)> ShownWithOnly(FactQuestion question, int pick)
    {
        using var ai = new StandInAi(_ => pick == 0 ? "first" : "second");
        var call = new RecordingChatClient(ai);

        var result = await FactRun.App(call, new LlmOptions()).RunAsync(question.ToRequest());

        Assert.True(call.Asked, $"{question.Id}: no AI call, so the question compares nothing.");
        var offered = Offered(call.Sent[^1].Text);
        var shown = result.Summary.Split('\n');
        return (offered, [.. offered.Where(fact => shown.Contains(fact.Value)).Select(fact => fact.Key)]);
    }

    private static Dictionary<string, string> Offered(string prompt) => prompt.Split("Facts:")[1]
        .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .Select(line => line.Split(": ", 2))
        .ToDictionary(parts => parts[0], parts => parts[1]);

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

    /// <param name="reply">"first" or "second" chooses that offered fact. The rest are faults or a reply as written.</param>
    private sealed class StandInAi(Func<string, string> reply, long? tokensIn = 900) : IChatClient
    {
        public List<ChatOptions> Options { get; } = [];

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            Options.Add(options!);
            var prompt = messages.Last().Text;
            var text = reply(prompt);
            await Task.Yield();
            switch (text)
            {
                case "400" or "429" or "503":
                    throw new HttpRequestException("no", null, Enum.Parse<HttpStatusCode>(text));
                case "timeout":
                    throw new TimeoutException();
                case "overloaded":
                    throw new InvalidOperationException("Anthropic stream returned an error event: overloaded_error: Overloaded");
                case "first" or "second":
                    text = JsonSerializer.Serialize(new { facts = new[] { Offered(prompt).Keys.ElementAt(text == "first" ? 0 : 1) } });
                    break;
            }

            yield return new ChatResponseUpdate(ChatRole.Assistant, text);
            if (tokensIn is not null)
            {
                yield return new ChatResponseUpdate(
                    ChatRole.Assistant, [new UsageContent(new UsageDetails { InputTokenCount = tokensIn, OutputTokenCount = 20 })]);
            }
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
