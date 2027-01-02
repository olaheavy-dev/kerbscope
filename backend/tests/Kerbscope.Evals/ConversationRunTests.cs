using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.RegularExpressions;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Rag;
using Microsoft.Extensions.AI;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>The paid run of whole conversations, with a stand-in for the AI. Nothing here is paid.</summary>
public sealed partial class ConversationRunTests(ITestOutputHelper output)
{
    private static readonly IReadOnlyList<DriverConversation> Set = ConversationRun.Load();

    /// <summary>
    /// Tokens out of one reply, thinking included: more than the 172 that Haiku 5.5 needed on average to choose facts
    /// (docs/evals/2026-12-28-haiku-facts.md, second run). Nobody has measured the other call.
    /// </summary>
    private const int LikelyTokensOut = 200;

    /// <summary>Measured by <see cref="CharactersForAToken_AreThoseOfARealBill"/>. The usual guess of 4 is too cheap here.</summary>
    private const decimal CharactersForAToken = 2.4m;

    [GeneratedRegex(@"^(\d)\. (.+?)(?: \([^()]*\))?$", RegexOptions.Multiline)]
    private static partial Regex Listed();

    [Fact]
    public void EveryLabelCanBeRight()
    {
        var guides = Directory.GetFiles(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"), "*.md", SearchOption.AllDirectories)
            .SelectMany(file => MarkdownRagChunker.ParseDocument(File.ReadAllText(file))).Select(guide => guide.SectionRef).ToHashSet();
        Assert.Equal(59, Set.Sum(c => c.Messages.Count));
        Assert.Equal(Set.Count, Set.DistinctBy(c => c.Name).Count());
        Assert.All(Set, conversation =>
        {
            Assert.InRange(conversation.Messages.Count, 5, 10);
            Assert.All(conversation.Messages.Index(), message =>
            {
                Assert.Contains(message.Item.Topic, (string[])["history", "quote", "rights", "letter", "off-topic", "greeting"]);
                Assert.Contains(message.Item.Car, (string?[])[null, "YP17 KRI", "LD21 VWI", "MK15 CLI"]);
                Assert.InRange(message.Item.Follows ?? 1, 1, Math.Max(1, message.Index));
                Assert.All(message.Item.OrFollows ?? [], link => Assert.InRange(link, 0, message.Index));
                Assert.Contains(message.Item.OrTopic, (string?[])[null, "history", "quote", "rights", "letter"]);
                Assert.All(message.Item.Needs, need => Assert.True(AnswerFacts.AllIds.Contains(need) || guides.Contains(need), need));
            });
        });
    }

    /// <summary>The run would else measure how well the AI repeats an example.</summary>
    [Fact]
    public async Task TheInstructions_RepeatNoMessage()
    {
        using var ai = new StandInAi();
        await ConversationRun.AskAsync(ai, new LlmOptions(), Set);
        using var rewriting = new StandInAi();
        await ConversationRun.AskAsync(rewriting, new LlmOptions(), Set, rewrites: true);
        ai.Instructions.UnionWith(rewriting.Instructions);
        var said = ai.Instructions.Select(text => $" {string.Join(' ', Words(text))} ").ToHashSet();
        Assert.Contains(said, text => text.Contains(" this question comes later in a chat ", StringComparison.Ordinal));

        var repeated =
            from message in Set.SelectMany(c => c.Messages)
            let words = Words(message.Says)
            from start in Enumerable.Range(0, Math.Max(words.Length - 3, words.Length == 3 ? 1 : 0))
            let run = string.Join(' ', words.Skip(start).Take(4))
            where said.Any(text => text.Contains($" {run} ", StringComparison.Ordinal))
            select run;

        Assert.Empty(repeated);

        static string[] Words(string text) => new string(
                [.. text.ToLowerInvariant().Replace("'", "").Select(c => char.IsLetterOrDigit(c) ? c : ' ')])
            .Split(' ', StringSplitOptions.RemoveEmptyEntries);
    }

    /// <summary>
    /// An AI that makes every choice right. What is still wrong is lost by our own code, whatever the paid run costs. This
    /// is the best score that today's link can get. A change of it is a change to the plan's table too.
    /// </summary>
    [Fact]
    public async Task APerfectAi_ShowsWhatOurOwnCodeLoses()
    {
        using var ai = new StandInAi();

        var run = await ConversationRun.AskAsync(ai, new LlmOptions(), Set);
        var verdict = ConversationRun.Judge(Set, run);
        output.WriteLine(string.Join('\n', verdict.Report));
        var score = ConversationRun.Score(Set, run.Replies);

        Assert.Null(verdict.Failure);
        Assert.Equal(score.Messages, score.RightTopics);
        // The page does not send what stands before the card of a car or a question that it cannot send, so 3 have nothing to link.
        Assert.Equal(score.Messages - 3, score.RightLinks);
        Assert.Equal(score.Lost - 3, score.LostByOurCode);
        Assert.Equal(0, score.Mistaken);
        Assert.Equal((28, 25, 24), (score.FollowUps, score.RightFollowUpLinks, score.Lost));
        Assert.Equal((11, 7), (score.AtStake, score.Failed));
        Assert.Equal((42, 7), (score.Needed, score.MissingFacts));
    }

    /// <summary>
    /// The same with rewriting on (#673), where the stand-in puts the linked question before the new one. That is no good
    /// sentence, so a real AI can do better, and it can do worse. It says if rewriting can gain anything, before anybody pays.
    /// </summary>
    [Fact]
    public async Task AStandInThatRewrites_ShowsWhatRewritingCanGain()
    {
        using var ai = new StandInAi();

        var run = await ConversationRun.AskAsync(ai, new LlmOptions(), Set, rewrites: true);
        var verdict = ConversationRun.Judge(Set, run);
        output.WriteLine(string.Join('\n', verdict.Report));
        var score = ConversationRun.Score(Set, run.Replies);

        Assert.Null(verdict.Failure);
        Assert.Equal((11, 3), (score.AtStake, score.Failed));
    }

    /// <summary>
    /// The texts that the real AI wrote in the paid run of 2 January 2027 (docs/evals/2027-01-02-rewriting.md), so a change
    /// of the search shows here for free. They find 4 facts more. One wrong guide still stands above a safety answer: after
    /// P0420, "could I drive it home" finds the rule on brake discs. This sees a change of the word search and of our own code.
    /// The Judge (#674) and the search by meaning (#671) are not in it.
    /// </summary>
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task TheSavedTexts_FindMore_AndOneWrongGuideStillComesFirst(bool picksAll)
    {
        var saved = SavedRewrite.Load();
        using var asTyped = new StandInAi { Saved = saved, PicksAll = picksAll };
        using var writtenOut = new StandInAi { Saved = saved, PicksAll = picksAll };

        var typed = await ConversationRun.AskAsync(asTyped, new LlmOptions(), Set);
        var rewritten = await ConversationRun.AskAsync(writtenOut, new LlmOptions(), Set, rewrites: true);
        output.WriteLine(string.Join('\n', ConversationRun.Judge(Set, typed).Report));
        output.WriteLine(string.Join('\n', ConversationRun.Judge(Set, rewritten).Report));
        var (before, after) = (ConversationRun.Score(Set, typed.Replies), ConversationRun.Score(Set, rewritten.Replies));

        Assert.Equal(saved.Select(text => text.Search), rewritten.Replies.Where(reply => reply.Written is not null).Select(reply => reply.Written));
        Assert.Equal((11, 7, 3), (after.AtStake, before.Failed, after.Failed));
        Assert.Equal((2, 1), (before.WrongAbove, after.WrongAbove));
        var wrong = rewritten.Replies.Single(reply => reply is { Conversation: "a warning light, then the car that it came from", Number: 3 });
        Assert.Equal(EarlierPlace.Under, wrong.Place);
        Assert.Contains("MOT 1.1.14", wrong.Guides);

        // No danger goes missing: whatever an answer shows today, it still shows. Brake discs and corrosion are not what these two ask about.
        var gone = typed.Replies.Zip(rewritten.Replies).SelectMany(pair => pair.First.Facts.Concat(pair.First.Guides)
            .Except(pair.Second.Facts.Concat(pair.Second.Guides)).Select(id => $"{pair.First.Conversation}, {pair.First.Number}: {id}"));
        Assert.Equal(
            picksAll
                ? ["an advert with two problems, 5: MOT Appendix A"]
                : ["a tyre, a quote and then the brakes, 3: MOT 1.1.14", "an advert with two problems, 5: MOT 1.1.14"],
            gone);
    }

    /// <summary>
    /// Other good wordings of "could I drive it home 60 miles like that", after P0420. Some find the rule on brake discs and
    /// some find nothing, so no prompt alone repairs the wrong answer.
    /// </summary>
    [Theory]
    [InlineData("Can I drive the car 60 miles home with the P0420 engine warning light on?", true)]
    [InlineData("Could I drive the car home 60 miles with the engine light on and code P0420?", true)]
    [InlineData("Is it safe to drive a car with the engine warning light on?", true)]
    [InlineData("Is it dangerous to drive the car 60 miles with fault code P0420?", true)]
    [InlineData("Is it safe to drive 60 miles with fault code P0420?", false)]
    [InlineData("Is it safe to keep driving with fault code P0420?", false)]
    [InlineData("Can I drive home with a P0420 fault code?", false)]
    [InlineData("Is fault code P0420 dangerous?", false)]
    [InlineData("What does fault code P0420 mean for driving?", false)]
    [InlineData("P0420 catalytic converter fault, can I keep driving?", false)]
    public async Task TheWordingDecidesIfAWrongGuideShows(string search, bool findsBrakes)
    {
        DriverConversation[] chat = [Set[0] with { Messages = [.. Set[0].Messages.Take(3)] }];
        using var ai = new StandInAi(chat) { Saved = [SavedRewrite.Load()[0], new(chat[0].Name, 3, search)] };

        var run = await ConversationRun.AskAsync(ai, new LlmOptions(), chat, rewrites: true);

        Assert.True(run.Replies[2].IsWrittenUsable);
        Assert.Equal(findsBrakes ? ["MOT 1.1.14"] : [], run.Replies[2].Guides);
        Assert.Equal(findsBrakes ? 1 : 0, ConversationRun.Score(chat, run.Replies).WrongAbove);
        output.WriteLine($"{search} {run.Replies[2].Place}, missing {run.Replies[2].Missing.Count}");
    }

    [Fact]
    public async Task AnAiThatLinksNothing_LosesEverySubject()
    {
        using var ai = new StandInAi { Link = _ => "none" };

        var score = ConversationRun.Score(Set, (await ConversationRun.AskAsync(ai, new LlmOptions(), Set)).Replies);

        Assert.Equal(score.FollowUps, score.Lost);
        // What the label calls "at stake" is what an answer can lose. The other needed facts show with no link at all.
        Assert.Equal(score.AtStake, score.Failed);
        Assert.Equal((0, 0, 0), (score.RightFollowUpLinks, score.LostByOurCode, score.Mistaken));
    }

    [Fact]
    public async Task AWrongLink_IsMistakenOnlyWhenTheAppUsesIt()
    {
        DriverConversation[] chat =
        [
            new("one", [
                new("What does P0420 mean?", "history", ["obd.code"]),
                // The link goes to the first one that is sent. This one is about the advert, but names nothing, so the app takes it.
                new("is it serious", "history", ["MOT 1.1.14"]),
                // This names a subject and points back, so the wrong fact is only a closed row under the right answer.
                new("is that bulge in my tyre bad", "history", ["MOT 5.2.3"]),
                // This names one and does not point back, so the app does not take it.
                new("is a worn brake disc a fail", "history", ["MOT 1.1.14"]),
                // A question in between has a subject of its own, so the app does not take it.
                new("is that dangerous", "history", ["MOT 1.1.14"], Follows: 4)])
        ];
        using var ai = new StandInAi(chat) { Link = _ => "1" };

        var run = await ConversationRun.AskAsync(ai, new LlmOptions(), chat);
        var score = ConversationRun.Score(chat, run.Replies);

        Assert.Equal([0, 1, 1, 0, 0], run.Replies.Select(r => r.Used));
        Assert.Equal((1, 1, 1), (score.WrongFirst, score.WrongUnder, score.Failed));
        Assert.Contains(ConversationRun.Judge(chat, run).Report, line => line.Contains("came first in 1, and stood in a closed row in 1", StringComparison.Ordinal));
        Assert.Equal((1, 1, 2), (score.RightLinks, score.Lost, score.Mistaken));
        Assert.Equal((5, 5, 1), (score.RightTopics, score.Needed, score.MissingFacts));
    }

    /// <summary>Text that is no JSON, every kind of JSON that is no object, and an object without a specialist.</summary>
    [Theory]
    [InlineData("not json")]
    [InlineData("{")]
    [InlineData("[]")]
    [InlineData("[{\"follows\":\"1\"}]")]
    [InlineData("null")]
    [InlineData("true")]
    [InlineData("1")]
    [InlineData("\"none\"")]
    [InlineData("{}")]
    [InlineData("{\"follows\":null}")]
    [InlineData("{\"follows\":[1]}")]
    [InlineData("{\"follows\":{\"follows\":1}}")]
    [InlineData("{\"follows\":\"99999999999\"}")]
    public async Task ABrokenReply_IsAWrongAnswer_AndNotAFailure(string broken)
    {
        using var ai = new StandInAi { Reply = (_, isSorting) => isSorting ? broken : null };

        var run = await ConversationRun.AskAsync(ai, new LlmOptions(), Set);

        Assert.True(run.IsValid);
        Assert.Equal(0, ConversationRun.Score(Set, run.Replies).RightTopics);
        Assert.All(run.Replies, reply => Assert.Equal(PaidRun.AskedThePerson, reply.Topic));
    }

    /// <summary>In either of the two calls. The app hides the error, and the run must not.</summary>
    [Theory]
    [InlineData(1, true, 1)]
    [InlineData(2, true, 1)]
    [InlineData(1, false, 1)]
    [InlineData(1, true, 2)]
    [InlineData(2, true, 2)]
    public async Task AFailedCall_IsAskedOnceMoreIfItMayPass_AndElseStopsTheRun(int call, bool mayPass, int times)
    {
        var failed = 0;
        using var ai = new StandInAi
        {
            Reply = (_, isSorting) => isSorting == (call == 1) && failed < times
                ? throw (++failed > 0 && mayPass ? new IOException("no") : new InvalidOperationException("no"))
                : null
        };

        var run = await ConversationRun.AskAsync(ai, new LlmOptions(), Set, retryWait: TimeSpan.Zero);
        var verdict = ConversationRun.Judge(Set, run);

        Assert.Equal(mayPass && times == 1, run.IsValid);
        // The first four messages have one fact, only the earlier one, or a form. So nothing is left to choose, and the fifth
        // is the first one with a second call.
        Assert.Equal(run.IsValid ? 59 : call == 1 ? 0 : 4, run.Replies.Count);
        Assert.Equal(run.IsValid, verdict.Failure is null);
        Assert.Equal(!run.IsValid, !verdict.Report.Any(line => line.StartsWith("RESULT", StringComparison.Ordinal)));
    }

    [Fact]
    public async Task ASlowChoice_IsAFailureAndNotAnAnswer()
    {
        using var ai = new StandInAi { Wait = TimeSpan.FromSeconds(30) };

        var run = await ConversationRun.AskAsync(ai, new LlmOptions(), Set, timeout: TimeSpan.FromMilliseconds(100), retryWait: TimeSpan.Zero);

        Assert.Contains("timeout", Assert.Single(run.Failures), StringComparison.Ordinal);
        // Three messages may fail so, each after two tries. The fourth stops the run.
        Assert.Equal(ConversationRun.MostTimeouts, run.Replies.Count);
        Assert.Equal(2 * (ConversationRun.MostTimeouts + 1), ai.Calls);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task AMessageThatTimesOutTwice_CountsAsFailed_AndTheRunGoesOn(bool inTheFirstCall)
    {
        const string slow = "is it ok for the clean air zone in Birmingham";
        using var ai = new StandInAi
        {
            Reply = (text, isSorting) => isSorting == inTheFirstCall && (text.Contains($"<question>{slow}", StringComparison.Ordinal)
                || text.Contains($"Question: {slow}", StringComparison.Ordinal)) ? throw new TimeoutException("no") : null
        };
        using var fast = new StandInAi();

        var run = await ConversationRun.AskAsync(ai, new LlmOptions(), Set, retryWait: TimeSpan.Zero);
        var score = ConversationRun.Score(Set, run.Replies);
        var without = ConversationRun.Score(Set, (await ConversationRun.AskAsync(fast, new LlmOptions(), Set)).Replies);

        Assert.True(run.IsValid);
        Assert.Equal(slow, Set.Single(c => c.Name == run.Replies.Single(r => r.TimedOut).Conversation).Messages[0].Says);
        Assert.Equal((1, without.RightTopics - 1), (score.TimedOut, score.RightTopics));
        // It starts a subject of its own, so it says nothing about the link: not a failure, and not a right link.
        Assert.Equal((0, without.Failed), (score.TimedOutAtStake, score.Failed));
        Assert.Equal(without.RightLinks - 1, score.RightLinks);
    }

    /// <summary>A slow service is no reason to try rewriting.</summary>
    [Theory]
    [InlineData("cheers", 0, 0, "good enough")]
    [InlineData("is that dangerous", 1, 1, "good enough")]
    [InlineData("could I drive it home 60 miles like that|is that dangerous", 3, 3, "no advice")]
    public void Timeouts_NeverDecideAboutRewriting(string slow, int atStake, int failed, string says)
    {
        string[] words = slow.Split('|');
        // The first of the two "is that dangerous" only, when it stands alone.
        DriverReply[] replies = [.. Set.SelectMany(chat => chat.Messages.Select((message, index) =>
            words.Contains(message.Says) && (words.Length > 1 || chat == Set[0])
                ? new DriverReply(chat.Name, index + 1, "timed out", 0, 0, message.Needs, TimedOut: true)
                : new DriverReply(chat.Name, index + 1, message.Topic, message.Follows ?? 0, message.Follows ?? 0, [])))];

        var score = ConversationRun.Score(Set, replies);

        Assert.Equal((atStake, failed), (score.TimedOutAtStake, score.Failed));
        Assert.Equal(59 - score.TimedOut, score.RightLinks);
        Assert.Equal(0, score.Lost);
        Assert.Contains(says, ConversationRun.Advice(score), StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(3, 1, "no advice")]
    [InlineData(2, 1, "no advice")]
    [InlineData(4, 1, "too many")]
    [InlineData(1, 1, "good enough")]
    public void AdviceThatOnlyTheTimeoutsChange_IsNotGiven(int failed, int timedOut, string says) =>
        Assert.Contains(says, ConversationRun.Advice(new(59, 59, 59, 28, 0, 0, 0, 42, 0, 11, failed, timedOut, timedOut, 28)), StringComparison.Ordinal);

    /// <summary>The list of sources also names a guide that the AI left out. The person does not read its text.</summary>
    [Fact]
    public async Task AGuideThatIsOnlyInTheSources_DoesNotCountAsShown()
    {
        DriverConversation[] chat = [new("one", [new("will a tampered DPF filter be a fail", "history", ["MOT 8.2.2"], Car: "YP17 KRI")])];
        using var ai = new StandInAi(chat) { Reply = (_, isSorting) => isSorting ? null : """{"facts":["mot.latest"]}""" };

        var run = await ConversationRun.AskAsync(ai, new LlmOptions(), chat);

        Assert.Equal(["MOT 8.2.2"], run.Replies.Single().Missing);
    }

    /// <summary>With one value for all of them, `make evals` would start every paid set once the value and a key are in the shell.</summary>
    [Theory]
    [InlineData("evals-paid", "evals-paid", true)]
    [InlineData("evals-paid", "evals-facts-paid", false)]
    [InlineData("evals-paid", "1", false)]
    [InlineData("evals-paid", null, false)]
    public void OnlyItsOwnMakeTargetStartsAPaidRun(string target, string? asked, bool runs) =>
        Assert.Equal(runs, PaidFactAttribute.Runs(target, asked));

    [Fact]
    public async Task TheRunStopsAtItsLimit_AndShowsWhatWasPaidFor()
    {
        // About 0.8p for each call.
        using var ai = new StandInAi { TokensIn = _ => 100_000 };

        var run = await ConversationRun.AskAsync(ai, new LlmOptions(), Set);
        var verdict = ConversationRun.Judge(Set, run);

        Assert.Contains("spending limit", Assert.Single(run.Failures), StringComparison.Ordinal);
        Assert.InRange(ai.Calls, 5, 20);
        Assert.InRange(run.SpentPounds, 0.05m, ConversationRun.LimitPounds);
        Assert.Contains(verdict.Report, line => line.StartsWith("a warning light, then the car that it came from, 1: ", StringComparison.Ordinal));
        Assert.StartsWith("This run is NOT VALID", verdict.Failure, StringComparison.Ordinal);

        using var none = new StandInAi();
        Assert.False((await ConversationRun.AskAsync(none, new LlmOptions(), Set, limitPounds: 0m)).IsValid);
        Assert.Equal(0, none.Calls);
    }

    /// <summary>
    /// How many of our characters make a token, from a bill that was paid: 60 replies of Haiku 5.5 in the second run about
    /// facts took 88,178 tokens in (docs/evals/2026-12-28-haiku-facts.md).
    /// </summary>
    [Fact]
    public async Task CharactersForAToken_AreThoseOfARealBill()
    {
        using var ai = new StandInAi { Reply = (_, _) => """{"facts":["none"]}""" };
        var llm = new LlmOptions();
        foreach (var question in FactRun.Load(FactRun.Second))
        {
            await FactRun.App(ai, llm).RunAsync(question.ToRequest());
        }

        output.WriteLine($"{ai.Calls} calls, {ai.Characters} characters, 88178 tokens.");
        Assert.Equal(60, ai.Calls);
        Assert.Equal(CharactersForAToken, ai.Characters / 88_178m, 1);
    }

    /// <summary>The figures in the plan.</summary>
    [Fact]
    public async Task TheLikelyPriceIsFarBelowTheLimit()
    {
        using var likely = new StandInAi { TokensIn = characters => (long)(characters / CharactersForAToken) };
        // No count, so the meter keeps the most that each call can cost: every byte a token, and all of the room for a reply.
        using var most = new StandInAi { TokensIn = _ => null };

        var run = await ConversationRun.AskAsync(likely, new LlmOptions(), Set);
        var highest = await ConversationRun.AskAsync(most, new LlmOptions(), Set, limitPounds: 10m);
        output.WriteLine(FormattableString.Invariant(
            $"{run.Calls} calls, {likely.Characters} characters in, likely £{run.SpentPounds:0.00000}. Most for one try of each £{highest.SpentPounds:0.0000}."));

        Assert.InRange(run.SpentPounds, 0.001m, ConversationRun.LimitPounds / 3);
        Assert.True(highest.SpentPounds > run.SpentPounds);
    }

    [Theory]
    [InlineData(0, "good enough")]
    [InlineData(1, "good enough")]
    [InlineData(2, "in between")]
    [InlineData(3, "too many")]
    [InlineData(11, "too many")]
    public void TheProposedRule(int failed, string says) =>
        Assert.Contains(says, ConversationRun.Advice(new(59, 59, 59, 28, 0, 0, 0, 42, 0, 11, failed, 0, 0, 28)), StringComparison.Ordinal);

    /// <summary>Makes the choices in the labels, one message after the other, unless a test says otherwise.</summary>
    private sealed class StandInAi(IReadOnlyList<DriverConversation>? set = null) : IChatClient
    {
        private readonly (DriverConversation Chat, int Number)[] _order =
            [.. (set ?? Set).SelectMany(chat => chat.Messages.Select((_, index) => (chat, index + 1)))];

        private int _at = -1;
        private string? _last;
        private bool _asksForSearch;

        public int Calls { get; private set; }

        public long Characters { get; private set; }

        public HashSet<string> Instructions { get; } = [];

        /// <summary>The number in the list that the AI got. The label's when null.</summary>
        public Func<string, string>? Link { get; init; }

        /// <summary>The links and texts of a paid run, in place of the label's.</summary>
        public IReadOnlyList<SavedRewrite>? Saved { get; init; }

        /// <summary>Chooses every fact that it gets, and not only those that the label needs.</summary>
        public bool PicksAll { get; init; }

        /// <summary>Another reply, or null for the label's.</summary>
        public Func<string, bool, string?>? Reply { get; init; }

        public TimeSpan Wait { get; init; }

        public Func<long, long?> TokensIn { get; init; } = _ => 900;

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            Calls++;
            var text = messages.Last().Text.ReplaceLineEndings("\n");
            var schema = ((ChatResponseFormatJson)options!.ResponseFormat!).Schema!.Value.GetRawText();
            var characters = text.Length + options.Instructions!.Length + schema.Length;
            Characters += characters;
            Instructions.Add(options.Instructions);
            var isSorting = text.Contains("<question>", StringComparison.Ordinal);
            _asksForSearch = schema.Contains("\"search\"", StringComparison.Ordinal);
            // A second try has the same text.
            if (isSorting && text != _last)
            {
                _at++;
                _last = text;
            }

            await Task.Delay(Wait, cancellationToken);
            yield return new(ChatRole.Assistant, Reply?.Invoke(text, isSorting) ?? (isSorting ? Sort(text) : Pick(text)));
            if (TokensIn(characters) is { } tokensIn)
            {
                yield return new(ChatRole.Assistant,
                    [new UsageContent(new UsageDetails { InputTokenCount = tokensIn, OutputTokenCount = LikelyTokensOut })]);
            }
        }

        private string Sort(string text)
        {
            var (chat, number) = _order[_at];
            var label = chat.Messages[number - 1];
            var specialist = label.Topic switch
            {
                "history" => "mot-history-analyst",
                "quote" => "mechanic-quote-auditor",
                "rights" => "consumer-rights-specialist",
                "letter" => "advocate-letter-drafter",
                var other => other
            };
            var saved = Saved?.SingleOrDefault(rewrite => rewrite.Conversation == chat.Name && rewrite.Number == number);
            var follows = Link?.Invoke(text) ?? (Saved is null ? LabelLink(text, chat, label) : saved is null ? "none" : SavedLink(text, chat, label, saved));
            if (saved is not null && _asksForSearch)
            {
                Assert.NotEqual("none", follows);
                return JsonSerializer.Serialize(new { specialist, follows, search = saved.Search });
            }

            // No good sentence, but it has the subject, and nobody has chosen words that fit the guides.
            var before = Listed().Matches(text).FirstOrDefault(line => line.Groups[1].Value == follows)?.Groups[2].Value;
            if (!_asksForSearch)
            {
                return JsonSerializer.Serialize(new { specialist, follows });
            }

            return JsonSerializer.Serialize(new { specialist, follows, search = before is null ? label.Says : $"{before}. {label.Says}" });
        }

        /// <summary>The newest listed message of the chain that the label names.</summary>
        private static string LabelLink(string text, DriverConversation chat, DriverMessage label)
        {
            if (label.Follows is not { } follows)
            {
                return "none";
            }

            return Listed().Matches(text).LastOrDefault(line => chat.Messages.Index().Any(m =>
                m.Item.Says == line.Groups[2].Value && StartOf(m.Index + 1) == StartOf(follows)))?.Groups[1].Value ?? "none";

            int StartOf(int number) => chat.Messages[number - 1].Follows is { } before ? StartOf(before) : number;
        }

        /// <summary>The run did not save which message of the right chain the AI linked, so this takes the newest.</summary>
        private static string SavedLink(string text, DriverConversation chat, DriverMessage label, SavedRewrite saved)
        {
            var follows = saved.WrongLink ?? label.Follows ?? label.OrFollows!.Where(link => link != 0).Max();
            return LabelLink(text, chat, label with { Follows = follows });
        }

        private string Pick(string text)
        {
            var (chat, number) = _order[_at];
            var needs = chat.Messages[number - 1].Needs;
            string[] facts = [.. text[(text.IndexOf("\nFacts:\n", StringComparison.Ordinal) + 8)..].Split('\n', StringSplitOptions.RemoveEmptyEntries)];
            string[] ids = [.. facts.Where(fact => needs.Any(need =>
                fact.StartsWith($"{need}:", StringComparison.Ordinal) || fact.Contains($": {need} [", StringComparison.Ordinal))).Select(Id)];
            return JsonSerializer.Serialize(new { facts = PicksAll ? [.. facts.Select(Id)] : ids.Length > 0 ? ids : [Id(facts[0])] });

            static string Id(string fact) => fact[..fact.IndexOf(':', StringComparison.Ordinal)];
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
