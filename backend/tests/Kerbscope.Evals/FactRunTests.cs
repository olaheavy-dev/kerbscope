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
    private static readonly IReadOnlyList<FactQuestion> Questions = FactRun.Load(FactRun.First);

    private static readonly IReadOnlyList<FactQuestion> Two = [.. Questions.Take(2)];

    public static TheoryData<string> Sets => new(FactRun.First, FactRun.Second);

    private static Task<FactRunResult> RunAsync(IChatClient ai, IReadOnlyList<FactQuestion> questions, decimal limit = FactRun.LimitPounds) =>
        FactRun.AskAsync(ai, new LlmOptions(), questions, limit, retryWait: TimeSpan.Zero);

    [Theory]
    [MemberData(nameof(Sets))]
    public void ThereAreSixtyQuestions_OverMadeUpCarsOnly(string file)
    {
        var asked = FactRun.Load(file);
        Assert.Equal(60, asked.Count);
        Assert.Equal(60, asked.Select(q => q.Id).Distinct().Count());
        Assert.Equal(60, asked.Select(q => q.Question).Distinct().Count());
        Assert.Equal(
            [("history", 40), ("quote", 10), ("rights", 10)],
            asked.GroupBy(q => q.Topic).Select(g => (g.Key, g.Count())));
        Assert.All(asked.Where(q => q.Plate is not null), q => Assert.Contains(q.Plate, MockVehicleDataProvider.SamplePlates));
        Assert.All(asked.Where(q => q.Topic == "history"), q => Assert.NotNull(q.Plate));
        Assert.All(asked.Where(q => q.Topic == "quote"), q => Assert.NotEmpty(q.Quote!));
        // A private sale gets a fixed explanation and no AI call.
        Assert.All(asked.Where(q => q.Topic == "rights"), q => Assert.Equal(SellerType.Dealer, q.Purchase!.SellerType));
    }

    [Theory]
    [MemberData(nameof(Sets))]
    public async Task EveryLabelFitsWhatTheAppOffersForItsQuestion(string file)
    {
        var wrong = new List<string>();
        foreach (var question in FactRun.Load(file))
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
        // Only the candidate has new instructions, and the money held for a call covers what that call sends.
        Assert.Equal(
            ["today", "new", "new", "today"],
            ai.Instructions.Select(text => text.Contains("the fewest ids", StringComparison.Ordinal) ? "new" : "today"));
    }

    /// <summary>
    /// Rule 3 of Haiku 5.5's instructions, as code: which facts it must always include, told from their text. It has to
    /// pick out what the app always shows, or the instructions and the app disagree about what a warning is.
    /// </summary>
    private static bool RuleThreeRequires(string id, string text)
    {
        bool Says(string words) => text.Contains(words, StringComparison.Ordinal);
        return id switch
        {
            "quote.totals" or "rights.window" or "rights.lender" or "obd.code" => true,
            "vehicle.identity" => !Says("tax status Taxed") || !Says("MOT status Valid"),
            "vehicle.mileage" => !Says("the mileage did not go down between tests"),
            "vehicle.ulez" => Says("Probably") || !Says(" cars meet "),
            "mot.latest" => !Says(", passed") || Says("It failed its MOT") || Says("safety recall"),
            "mot.defects" => Says("Recorded MOT items"),
            _ => false
        };
    }

    [Theory]
    [MemberData(nameof(Sets))]
    public async Task RuleThreeAsksForExactlyTheFactsThatTheAppAlwaysShows(string file)
    {
        var wrong = new List<string>();
        foreach (var question in FactRun.Load(file))
        {
            var (offered, _) = await ShownWithOnly(question, 0);
            var required = offered.Where(fact => RuleThreeRequires(fact.Key, fact.Value)).Select(fact => fact.Key).ToList();
            if (!required.ToHashSet().SetEquals(question.Warnings))
            {
                wrong.Add($"{question.Id}: rule 3 asks for {string.Join(' ', required)}; always shown {string.Join(' ', question.Warnings)}");
            }
        }

        Assert.Empty(wrong);
    }

    [Fact]
    public void NoInstructionRepeatsATestQuestion()
    {
        var said = $" {string.Join(' ', Words(LlmOptions.FactInstructionsFor(FactRun.Candidate, [])))} ";
        var questions = Questions.Concat(FactRun.Load(FactRun.Second)).Select(q => (q.Id, q.Question))
            .Concat(RoutingQuestions());

        Assert.Empty(
            from question in questions
            from run in FourWordRuns(question.Question)
            where said.Contains($" {run} ", StringComparison.Ordinal)
            select $"{question.Id}: {run}");
    }

    [Fact]
    public void NoSecondQuestionIsACloseCopyOfAnEarlierOne()
    {
        var earlier = Questions.Select(q => (q.Id, q.Question)).Concat(RoutingQuestions()).ToList();

        // Close: the same words, or six words in a row, or most of the words of the two questions together.
        Assert.Empty(
            from question in FactRun.Load(FactRun.Second)
            from other in earlier
            let mine = Words(question.Question)
            let theirs = Words(other.Question)
            where mine.SequenceEqual(theirs) ||
                  FourWordRuns(question.Question, 6).Intersect(FourWordRuns(other.Question, 6)).Any() ||
                  mine.Intersect(theirs).Count() > 0.6 * mine.Union(theirs).Count()
            select $"{question.Id} and {other.Id}: {question.Question} / {other.Question}");
    }

    private static IEnumerable<(string Id, string Question)> RoutingQuestions() =>
        PaidRun.Files("all").Append("search.json").SelectMany(EvalSet.Load).Select(q => (q.Id, q.Question));

    private static string[] Words(string text) => new string(
            [.. text.ToLowerInvariant().Replace("'", "").Select(c => char.IsLetterOrDigit(c) ? c : ' ')])
        .Split(' ', StringSplitOptions.RemoveEmptyEntries);

    private static IReadOnlyList<string> FourWordRuns(string text, int length = 4)
    {
        var words = Words(text);
        return
        [
            .. Enumerable.Range(0, Math.Max(words.Length - length + 1, 0))
                .Select(start => string.Join(' ', words.Skip(start).Take(length)))
        ];
    }

    [Fact]
    public async Task WhyAReplyWasBrokenIsPrinted()
    {
        using var ai = new StandInAi(_ => "all");
        using var junk = new StandInAi(_ => "obd.code");

        var fine = FactRun.Judge(Two, await RunAsync(ai, Two));
        var broken = FactRun.Judge(Two, await RunAsync(junk, Two));

        Assert.DoesNotContain(fine.Report, line => line.Contains("BROKEN", StringComparison.Ordinal));
        Assert.Contains("history-01: BROKEN (unknown id obd.code) | BROKEN (unknown id obd.code)", broken.Report);
    }

    [Fact]
    public void OneBrokenReplyFromEachModel_OnDifferentQuestions_IsNotMoreBrokenReplies()
    {
        var verdict = FactRun.Judge(Questions, Both(
            (question, reply) => question.Id == "history-01" ? reply with { Chosen = null } : reply,
            (question, reply) => question.Id == "history-02" ? reply with { Chosen = null } : reply));

        Assert.Contains("  PASS: No more broken replies (1 against 1).", verdict.Report);
    }

    [Theory]
    [MemberData(nameof(Sets))]
    public async Task TheMostThatTheRunCanCost_IsUnderItsLimit(string file)
    {
        // A call that gives no token count is kept at the most that it can cost.
        using var ai = new StandInAi(_ => "first", tokensIn: null);

        var run = await RunAsync(ai, FactRun.Load(file));

        Assert.True(run.IsValid);
        Assert.Equal(120, run.Calls);
        output.WriteLine($"The most for 120 calls over {file}: £{run.SpentPounds:0.0000} before VAT.");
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
    public void TheSameRepliesFromBothModels_PassAllFiveChecks()
    {
        var verdict = FactRun.Judge(Questions, Both((_, reply) => reply));

        Assert.Null(verdict.Failure);
        Assert.Equal(5, verdict.Report.Count(line => line.StartsWith("  PASS: ", StringComparison.Ordinal)));
        Assert.Contains($"RESULT: {FactRun.Candidate} passes all five checks.", verdict.Report);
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

        Assert.Contains($"RESULT: {FactRun.Candidate} passes all five checks.", verdict.Report);
    }

    [Theory]
    [InlineData("history 3 against 0", "history-02", "history-07", "history-09")]
    [InlineData("history 2 against 0", "history-02", "history-07")]
    public void ABrokenReplyFromTheCurrentModel_GivesTheCandidateNoFreeMisses(string figures, params string[] missed)
    {
        var verdict = FactRun.Judge(Questions, Both(
            (question, reply) => missed.Contains(question.Id) ? Without(reply, question.Needed) : reply,
            (question, reply) => question.Id == "history-10" ? reply with { Chosen = null } : reply));

        Assert.Contains(verdict.Report, line =>
            line.StartsWith("  FAIL: No topic misses more needed facts", StringComparison.Ordinal) && line.Contains(figures, StringComparison.Ordinal));
        Assert.Contains($"Checks 1, 2 and 5 leave out 1 question where {FactRun.Current}'s reply was broken: history-10.", verdict.Report);
        // The broken reply still counts for the third check.
        Assert.Contains("  PASS: No more broken replies (0 against 1).", verdict.Report);
    }

    [Fact]
    public void ABrokenReplyFromTheCurrentModel_GivesTheCandidateNoFreeWarningsEither()
    {
        var verdict = FactRun.Judge(Questions, Both(
            (question, reply) => question.Id == "history-11" ? Without(reply, ["vehicle.ulez"]) : reply,
            (question, reply) => question.Id == "history-13" ? reply with { Chosen = null } : reply));

        Assert.Contains(verdict.Report, line => line.StartsWith("  FAIL: No more safety warnings left out (1 against 0;", StringComparison.Ordinal));
    }

    [Fact]
    public void ABrokenReplyFromTheCandidate_MissesAllItsNeededFactsAndWarnings()
    {
        var verdict = FactRun.Judge(Questions, Both((question, reply) => question.Id == "history-11" ? reply with { Chosen = null } : reply));

        // history-11 needs one fact and has four warnings, one of them that fact.
        Assert.Contains(verdict.Report, line =>
            line.StartsWith("  FAIL: No topic misses more needed facts (history 1 against 0", StringComparison.Ordinal));
        Assert.Contains(
            "  FAIL: No more safety warnings left out (4 against 0; also needed for the question 1 against 0, not needed 3 against 0).",
            verdict.Report);
    }

    [Fact]
    public void AMissInOneTopic_IsNotMadeUpForInAnother()
    {
        var verdict = FactRun.Judge(Questions, Both(
            (question, reply) => question.Id == "rights-04" ? Without(reply, question.Needed) : reply,
            (question, reply) => question.Id == "history-02" ? Without(reply, question.Needed) : reply));

        Assert.Contains(
            "  FAIL: No topic misses more needed facts (history 0 against 1, quote 0 against 0, rights 1 against 0).", verdict.Report);
    }

    [Fact]
    public void TheMiddleTimeIsTheMedian_SoAFewVerySlowRepliesPass()
    {
        var slow = Questions.Take(29).Select(q => q.Id).ToHashSet();

        var verdict = FactRun.Judge(Questions, Both((question, reply) =>
            slow.Contains(question.Id) ? reply with { Milliseconds = 100_000 } : reply));

        Assert.Contains("  PASS: Middle time at most 1 second longer (800 ms against 800 ms).", verdict.Report);
    }

    [Fact]
    public async Task AModelThatChoosesEveryOfferedFact_FailsOnlyTheFifthCheck()
    {
        StandInAi ai = null!;
        ai = new StandInAi(_ => ai.Options[^1].ModelId == FactRun.Candidate ? "all" : "first");
        using var standIn = ai;

        var verdict = FactRun.Judge(Questions, await RunAsync(ai, Questions));

        Assert.Equal(4, verdict.Report.Count(line => line.StartsWith("  PASS: ", StringComparison.Ordinal)));
        Assert.Contains(verdict.Report, line => line.StartsWith("  FAIL: No more facts that do not belong (", StringComparison.Ordinal));
        Assert.Contains($"RESULT: {FactRun.Candidate} does not pass. Stop and ask the owner.", verdict.Report);
    }

    [Fact]
    public void AsManyFactsThatDoNotBelong_Passes_AndOneMoreFails()
    {
        static FactReply Extra(FactReply reply) => reply with { Chosen = [.. reply.Chosen!, "vehicle.ulez"] };

        var same = FactRun.Judge(Questions, Both(
            (question, reply) => question.Id == "history-01" ? Extra(reply) : reply,
            (question, reply) => question.Id == "history-01" ? Extra(reply) : reply));
        var more = FactRun.Judge(Questions, Both((question, reply) => question.Id == "history-01" ? Extra(reply) : reply));

        Assert.Contains("  PASS: No more facts that do not belong (1 against 1).", same.Report);
        Assert.Contains("  FAIL: No more facts that do not belong (1 against 0).", more.Report);
    }

    [Fact]
    public void FactsThatDoNotBelong_AreNotCountedWhereAReplyWasBroken()
    {
        // The current model's reply was broken, so the question is left out for both.
        var leftOut = FactRun.Judge(Questions, Both(
            (question, reply) => question.Id == "history-01" ? reply with { Chosen = [.. reply.Chosen!, "vehicle.ulez"] } : reply,
            (question, reply) => question.Id == "history-01" ? reply with { Chosen = null } : reply));
        // A broken reply from the candidate chose nothing. The third check counts it.
        var broken = FactRun.Judge(Questions, Both((question, reply) => question.Id == "history-01" ? reply with { Chosen = null } : reply));

        Assert.Contains("  PASS: No more facts that do not belong (0 against 0).", leftOut.Report);
        Assert.Contains("  PASS: No more facts that do not belong (0 against 0).", broken.Report);
    }

    [Fact]
    public void TokenCountsThatDidNotCome_AreNotShownAsZero()
    {
        var none = FactRun.Judge(Questions, Both((_, reply) => reply with { TokensIn = null, TokensOut = null }));
        var one = FactRun.Judge(Questions, Both((question, reply) =>
            question.Id == "history-01" ? reply with { TokensIn = null, TokensOut = null } : reply));

        Assert.Contains("  tokens: not reported; cost of these replies not reported.", none.Report);
        Assert.Contains(one.Report, line => line.StartsWith(
            "  tokens: not reported for 1 of 60 replies. The others: 53100 in, 1180 out;", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Retries_ArePrintedForEachModel_AndTheirTimeCountsBothAttemptsAndTheWait()
    {
        var asked = 0;
        using var ai = new StandInAi(_ => asked++ == 0 ? "503 after a while" : "first");

        var run = await FactRun.AskAsync(ai, new LlmOptions(), Two, retryWait: TimeSpan.FromMilliseconds(200));
        var verdict = FactRun.Judge(Two, run);

        Assert.InRange(run.Replies[0].Milliseconds, 240, 10_000);
        Assert.Contains($"Retries: {FactRun.Current} 1, {FactRun.Candidate} 0.", verdict.Report);
    }

    private static FactReply Without(FactReply reply, IReadOnlyList<string> ids) => reply with { Chosen = [.. reply.Chosen!.Except(ids)] };

    /// <summary>A run in which both models chose what the labels need, with the candidate's replies changed.</summary>
    private static FactRunResult Both(
        Func<FactQuestion, FactReply, FactReply> candidate, Func<FactQuestion, FactReply, FactReply>? current = null) => new(
        [
            .. Questions.SelectMany(q =>
            {
                IReadOnlyList<string> ids = [.. q.Needed.Union(q.Warnings)];
                var reply = new FactReply(q.Id, FactRun.Current, ids, 900, 20, 800);
                return new[] { current?.Invoke(q, reply) ?? reply, candidate(q, reply with { Model = FactRun.Candidate }) };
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

    /// <param name="reply">"first" or "second" chooses that offered fact, and "all" every one. The rest are faults or a reply as written.</param>
    private sealed class StandInAi(Func<string, string> reply, long? tokensIn = 900) : IChatClient
    {
        public List<ChatOptions> Options { get; } = [];

        public List<string> Instructions { get; } = [];

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            Options.Add(options!);
            var sent = messages.ToList();
            Instructions.Add(options!.Instructions!);
            var prompt = sent[^1].Text;
            var text = reply(prompt);
            await Task.Yield();
            // An id that no list holds, to see what a run prints about it.
            if (text == "obd.code")
            {
                text = """{"facts":["obd.code"]}""";
            }

            if (text == "503 after a while")
            {
                await Task.Delay(TimeSpan.FromMilliseconds(50), cancellationToken);
                text = "503";
            }

            switch (text)
            {
                case "400" or "429" or "503":
                    throw new HttpRequestException("no", null, Enum.Parse<HttpStatusCode>(text));
                case "timeout":
                    throw new TimeoutException();
                case "overloaded":
                    throw new InvalidOperationException("Anthropic stream returned an error event: overloaded_error: Overloaded");
                case "all":
                    text = JsonSerializer.Serialize(new { facts = Offered(prompt).Keys });
                    break;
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
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}
