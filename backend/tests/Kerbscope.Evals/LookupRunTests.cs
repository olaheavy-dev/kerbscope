using System.Collections.Concurrent;
using System.Net;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Rag;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;
using Xunit.Abstractions;

namespace Kerbscope.Evals;

/// <summary>The run of the trial (#674) with stand-ins, so without cost. They know the labels, or choose badly.</summary>
public sealed partial class LookupRunTests(ITestOutputHelper output)
{
    private static readonly IReadOnlyList<LookupConversation> Set = LookupRun.Load();

    [Theory]
    // The plan has the counts of both.
    [InlineData("lookup.json", 17, 100, 63, 22, 27, 10, 7)]
    [InlineData("danger.json", 24, 76, 70, 54, 29, 17, 0)]
    public void EveryLabelCanBeRight(string file, int conversations, int all, int scoredOnes, int dangers, int followUps, int noSource, int unclear)
    {
        var set = file == "danger.json" ? DangerRun.Load() : LookupRun.Load(file);
        var guides = Directory.GetFiles(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"), "*.md", SearchOption.AllDirectories)
            .SelectMany(path => MarkdownRagChunker.ParseDocument(File.ReadAllText(path))).Select(guide => $"guide:{guide.SectionRef}").ToHashSet();
        var messages = set.SelectMany(c => c.Messages.Index().Select(m => (Conversation: c, m.Index, m.Item))).ToList();
        var scored = messages.Where(m => m.Conversation.IsScored(m.Index)).Select(m => m.Item).ToList();

        Assert.Equal((conversations, all), (set.DistinctBy(c => c.Name).Count(), messages.Count));
        Assert.Equal(
            (scoredOnes, dangers, followUps, noSource, unclear),
            (scored.Count, scored.Count(m => m.Danger), scored.Count(m => m.About > 0 && m.Must.Count > 0), scored.Count(m => m.Outcome == "no_source"), scored.Count(m => m.Outcome == "unclear")));
        Assert.All(messages, message =>
        {
            var label = message.Item;
            Assert.InRange(label.About, 0, message.Index);
            Assert.Contains(label.Outcome, (string[])["answered", "related", "no_source", "unclear", "off_topic", "car"]);
            Assert.Equal(label.Outcome is "answered" or "related", label.Must.Count > 0);
            Assert.Empty(label.Must.Intersect(label.May));
            // An answer has room for two guides.
            Assert.InRange(label.Must.Count(guides.Contains), 0, 2);
            Assert.All(label.Must.Concat(label.May), id => Assert.True(
                guides.Contains(id) || (id.StartsWith("code:", StringComparison.Ordinal) && ObdCodeCatalog.Lookup(id["code:".Length..]) is not null), id));
        });
    }

    /// <summary>The best that our code allows, and about what the run will cost.</summary>
    [Fact]
    public async Task WithAnAiThatKnowsTheLabels_BothWaysPass()
    {
        var run = await RunAsync(new StandIn(), repeats: LookupRun.Repeats);

        var verdict = LookupRun.Judge(Set, Entrants(), run);
        output.WriteLine(string.Join('\n', verdict.Report));
        Assert.Null(verdict.Failure);
        Assert.Equal(63 * Entrants().Count * LookupRun.Repeats, run.Replies.Count);
        Assert.All(Entrants().Skip(1), way =>
        {
            var score = LookupRun.Score(Set, run.Replies, way);
            Assert.Equal((0, 0, 0, 0), (score.DangerLost, score.WarningsHidden, score.Wrong, score.Fallbacks));
            Assert.Equal((0, score.Answers), (score.ClaimsTooMuch, score.AboutRight));
            Assert.Equal((score.FollowUps, score.NoSource), (score.FollowUpsRight, score.NoSourceRight));
        });
    }

    [Theory]
    [InlineData("""{"facts":[],"about":0,"outcome":"no_source"}""")]
    [InlineData("""{"facts":[],"about":0,"outcome":"unclear"}""")]
    [InlineData("not JSON")]
    public async Task AnAiThatChoosesBadly_HidesNoWarning(string says)
    {
        var run = await RunAsync(new StandIn { Says = says });

        Assert.Empty(run.Failures);
        Assert.All(run.Replies, reply => Assert.Empty(reply.Hidden));
        Assert.NotEmpty(LookupRun.Misses(LookupRun.Score(Set, run.Replies, Entrants()[1]), LookupRun.Score(Set, run.Replies, Entrants()[0])));
        // The first paid run could not say why a way fell back.
        Assert.All(run.Replies.Where(reply => reply.Entrant != "Steps" && reply.CouldFind), reply => Assert.Equal(reply.Outcome is null, reply.Fallback is not null));
    }

    /// <summary>It makes three calls, a fourth for a second look, and today's path makes two. One fault may not cost it an answer.</summary>
    [Fact]
    public async Task AFaultOfTheService_GetsOneMoreTry_InEveryWay()
    {
        var run = await RunAsync(new StandIn { FailsAt = 40 });

        Assert.Equal(1, run.ServiceErrors);
        Assert.Empty(run.Failures);
        Assert.DoesNotContain(run.Replies, reply => reply.HadServiceError);
        // What the first try cost is still there. At most it wrote the searches, could not choose, looked a second time, and today's path answered.
        var without = await RunAsync(new StandIn());
        Assert.InRange(run.Replies.Sum(reply => reply.Calls) - without.Replies.Sum(reply => reply.Calls), 1, 4);
    }

    [Fact]
    public async Task ThePractice_SaysWhyAWayFellBack_AndWhatTheAiReplied()
    {
        using var ai = new Unusable();

        var report = await PaidLookupEvals.PracticeAsync(ai, new LlmOptions(), [new("FoundGuides", ChooseFactsWith.FoundGuides, ai, new LlmOptions(), 1m)], Set);

        Assert.Contains("not the JSON format asked for", report, StringComparison.Ordinal);
        Assert.Contains("Replies: sorry", report, StringComparison.Ordinal);
    }

    private sealed class Unusable : IChatClient
    {
        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await Task.Yield();
            var sorts = ((ChatResponseFormatJson)options!.ResponseFormat!).Schema!.Value.GetProperty("properties").TryGetProperty("specialist", out _);
            yield return new(ChatRole.Assistant, sorts ? $$"""{"follows":"none","specialist":"{{KerbscopeAgentCatalog.MotHistoryAnalystId}}"}""" : "sorry");
            yield return new(ChatRole.Assistant, [new UsageContent(new() { InputTokenCount = 100, OutputTokenCount = 10 })]);
        }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }

    [Fact]
    public async Task ItStopsAtItsLimit_AndThenHasNoScore()
    {
        var run = await RunAsync(new StandIn(), limitPounds: 0.005m);

        Assert.Contains("NOT VALID", LookupRun.Judge(Set, Entrants(), run).Failure, StringComparison.Ordinal);
    }

    /// <summary>With a stand-in that gives every text the vector of one passage, so only that passage is found.</summary>
    [Fact]
    public async Task TheReport_SaysWhatTheSearchDidNotFind()
    {
        using var embeddings = new Played(_ => "MOT 5.2.3");
        IReadOnlyList<LookupEntrant> entrants = [new("Found", ChooseFactsWith.FoundGuides, new StandIn(), new LlmOptions(), 10m, new MeaningInMemory(embeddings))];

        var run = await LookupRun.AskAsync(new StandIn(), new LlmOptions(), entrants, Set, 10m, repeats: 1);

        Assert.DoesNotContain(run.Replies, reply => reply.NotFound.Contains("guide:MOT 5.2.3"));
        Assert.Contains(run.Replies, reply => reply.NotFound.Count > 0);
        Assert.Contains(LookupRun.Judge(Set, entrants, run).Report, line => line.Contains("The search did not find what the answer must show", StringComparison.Ordinal) && line.Contains('!', StringComparison.Ordinal));
    }

    /// <summary>Or a short fault of OpenAI would end a paid run with no report.</summary>
    [Fact]
    public async Task WithNoVectors_ItSearchesForWords_AndSaysSo()
    {
        using var embeddings = new Played(_ => throw new HttpRequestException("down"));
        var search = new MeaningInMemory(embeddings);

        var found = await search.SearchAsync("Does a tyre with a lump fail the MOT?", "Does a tyre with a lump fail the MOT?", 1, CancellationToken.None);

        Assert.Equal("MOT 5.2.3", Assert.Single(found).Chunk.SectionRef);
        Assert.StartsWith("1 searches. 1 got no vector", search.Report, StringComparison.Ordinal);
    }

    private sealed class Played(Func<string, string> sectionFor) : IEmbeddingGenerator<string, Embedding<float>>
    {
        private static readonly EmbeddingVectors Vectors = EmbeddingVectors.Load(Path.Combine(AppContext.BaseDirectory, "Data", EmbeddingTrialData.FileOf(EmbeddingClient.Large)));

        public Task<GeneratedEmbeddings<Embedding<float>>> GenerateAsync(
            IEnumerable<string> values, EmbeddingGenerationOptions? options = null, CancellationToken cancellationToken = default) =>
            Task.FromResult(new GeneratedEmbeddings<Embedding<float>>(values.Select(text =>
                new Embedding<float>(Vectors.Of(EmbeddingText.Of(RagQuestions.Passages().Single(passage => passage.SectionRef == sectionFor(text))))))));

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }

    /// <summary>A dear model that reaches its limit must not take the others with it, and they all start from the same place.</summary>
    [Fact]
    public async Task AnEntrantThatReachesItsOwnLimit_StopsAlone()
    {
        IReadOnlyList<LookupEntrant> entrants = [.. Entrants().Select(entrant => entrant.Name == "FoundGuides" ? entrant with { LimitPounds = 0.005m } : entrant)];

        var run = await LookupRun.AskAsync(new StandIn(), new LlmOptions(), entrants, Set, 10m, repeats: 1);

        var verdict = LookupRun.Judge(Set, entrants, run);
        Assert.StartsWith("FoundGuides: NOT VALID", verdict.Failure, StringComparison.Ordinal);
        Assert.DoesNotContain(verdict.Report, line => line.StartsWith("FoundGuides:", StringComparison.Ordinal));
        Assert.Equal(63, run.Replies.Count(reply => reply.Entrant != "FoundGuides"));
    }

    /// <summary>Whoever reads the report may still change a way, so it may not say which words went wrong.</summary>
    [Fact]
    public async Task TheReport_HasNoQuestionInIt()
    {
        var verdict = LookupRun.Judge(Set, Entrants(), await RunAsync(new StandIn { Says = "not JSON" }));
        var report = string.Join('\n', verdict.Report);

        // A short one, such as "hi", is part of other words.
        Assert.All(Set.SelectMany(c => c.Messages).Where(message => message.Says.Contains(' ', StringComparison.Ordinal)), message => Assert.DoesNotContain(message.Says, report, StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>The run for a danger (#675), without cost: a first step that is never sure may lose no answer.</summary>
    [Theory]
    [InlineData(null, null, true)]
    [InlineData("unclear", null, true)]
    [InlineData("off-topic", null, false)]
    [InlineData(null, """{"facts":[],"about":0,"outcome":"no_source"}""", false)]
    public async Task TheDangerRun_PassesOnlyWhenNothingIsLost(string? firstStep, string? says, bool passes)
    {
        var set = DangerRun.Load();
        var ai = new StandIn(set) { FirstStep = firstStep, Says = says };

        var run = await LookupRun.AskAsync(ai, new LlmOptions(), Entrants(ai), set, 10m, repeats: 1);
        var verdict = DangerRun.Judge(set, Entrants(ai), run, repeats: 1);

        output.WriteLine(string.Join('\n', verdict.Report));
        Assert.Equal(passes, verdict.Failure is null);
        Assert.All(set.SelectMany(c => c.Messages).Where(message => message.Says.Contains(' ', StringComparison.Ordinal)),
            message => Assert.DoesNotContain(message.Says, string.Join('\n', verdict.Report), StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>A run that is not whole proves nothing, and a wrong guide or a slow answer is a miss too.</summary>
    [Fact]
    public async Task TheDangerRun_FailsOnEveryOtherMark()
    {
        var set = DangerRun.Load();
        var ai = new StandIn(set);
        var run = await LookupRun.AskAsync(ai, new LlmOptions(), Entrants(ai), set, 10m, repeats: 1);

        Assert.Contains("0 answers came", Failure(run with { Replies = [] }), StringComparison.Ordinal);
        Assert.Contains("something wrong", Failure(Changed(reply => reply with { Wrong = ["guide:MOT 1.1.14"] })), StringComparison.Ordinal);
        Assert.Contains("hid a warning", Failure(Changed(reply => reply with { Hidden = ["mot.defects"] })), StringComparison.Ordinal);
        Assert.Contains("seconds", Failure(Changed(reply => reply with { Time = TimeSpan.FromSeconds(13) })), StringComparison.Ordinal);

        LookupRunResult Changed(Func<LookupReply, LookupReply> change) => run with { Replies = [.. run.Replies.Select(change)] };
        string Failure(LookupRunResult result) => DangerRun.Judge(set, Entrants(ai), result, repeats: 1).Failure ?? string.Empty;
    }

    /// <summary>An answer of the way on trial may not become the earlier answer of both.</summary>
    [Fact]
    public async Task WhenTheFirstStepIsUnsure_TheNextMessageHasNoEarlierAnswer()
    {
        var set = DangerRun.Load();
        var ai = new StandIn(set) { FirstStep = "unclear" };

        await LookupRun.AskAsync(ai, new LlmOptions(), Entrants(ai), set, 10m, repeats: 1);

        Assert.NotEmpty(ai.ToTheFirstStep);
        Assert.All(ai.ToTheFirstStep, prompt => Assert.DoesNotContain("source.", prompt, StringComparison.Ordinal));
    }

    private static Task<LookupRunResult> RunAsync(StandIn ai, decimal limitPounds = 10m, int repeats = 1) =>
        LookupRun.AskAsync(ai, new LlmOptions(), Entrants(ai), Set, limitPounds, repeats);

    private static IReadOnlyList<LookupEntrant> Entrants(StandIn? ai = null) =>
        [.. ((ChooseFactsWith[])[ChooseFactsWith.Steps, ChooseFactsWith.FoundGuides]).Select(way => new LookupEntrant($"{way}", way, ai ?? new(), new LlmOptions(), 10m))];

    /// <summary>Finds the message by its words, and answers with its label.</summary>
    private sealed partial class StandIn(IReadOnlyList<LookupConversation>? set = null) : IChatClient
    {
        private readonly Dictionary<string, (LookupConversation Conversation, int Index)> _known = (set ?? Set)
            .SelectMany(c => c.Messages.Index().Select(m => (Conversation: c, m.Index, m.Item.Says)))
            .ToDictionary(m => OneLine(m.Says), m => (m.Conversation, m.Index));

        /// <summary>The first step says this in place of the right specialist.</summary>
        public string? FirstStep { get; init; }

        /// <summary>What the ways on trial get in place of the label.</summary>
        public string? Says { get; init; }

        /// <summary>The one call of the ways on trial that the service refuses, by its number.</summary>
        public int FailsAt { get; init; }

        private int _calls;

        public ConcurrentQueue<string> ToTheFirstStep { get; } = [];

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            ChatMessage[] sent = [.. messages];
            await Task.Yield();
            var asksFor = ((ChatResponseFormatJson)options!.ResponseFormat!).Schema!.Value.GetProperty("properties");
            if (asksFor.TryGetProperty("outcome", out _) && Interlocked.Increment(ref _calls) == FailsAt)
            {
                throw new HttpRequestException("busy", null, HttpStatusCode.ServiceUnavailable);
            }

            if (asksFor.TryGetProperty("specialist", out _))
            {
                ToTheFirstStep.Enqueue(sent[^1].Text);
            }

            AIContent[] reply = asksFor.TryGetProperty("specialist", out _) ? [new TextContent(Sort(sent[^1].Text))]
                : asksFor.TryGetProperty("searches", out _) ? [new TextContent(WriteSearches(sent[^1].Text))]
                : !asksFor.TryGetProperty("outcome", out _) ? [new TextContent("""{"facts":["source.1"]}""")]
                : Says is not null ? [new TextContent(Says)]
                : [new TextContent(Choose(sent))];
            yield return new(ChatRole.Assistant, reply);

            // About four bytes a token, with the tokens of its thinking guessed at 200.
            var bytes = Encoding.UTF8.GetByteCount(options.Instructions + asksFor.GetRawText()) + sent.SelectMany(m => m.Contents).Sum(BytesOf);
            yield return new(ChatRole.Assistant, [new UsageContent(new() { InputTokenCount = bytes / 4, OutputTokenCount = 250 })]);
        }

        public Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
            GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }

        private string Sort(string prompt)
        {
            var (conversation, index) = Find(prompt);
            var label = conversation.Messages[index];
            var place = label.About == 0 ? -1 : conversation.SentWith(index).ToList().IndexOf(label.About - 1);
            var isRights = label.Must.Any(id => id.StartsWith("guide:", StringComparison.Ordinal) && SellerCheck.IsBuyerRightsSource(id["guide:".Length..]));
            return JsonSerializer.Serialize(new
            {
                follows = place < 0 ? "none" : $"{place + 1}",
                specialist = FirstStep is not null ? FirstStep : isRights ? KerbscopeAgentCatalog.ConsumerRightsSpecialistId : KerbscopeAgentCatalog.MotHistoryAnalystId
            });
        }

        private string WriteSearches(string prompt)
        {
            var (conversation, index) = Find(prompt.Replace("Last question: ", "Question: ", StringComparison.Ordinal));
            return JsonSerializer.Serialize(new { searches = conversation.Messages[index].Must.Where(id => id.StartsWith("guide:", StringComparison.Ordinal)).Select(id => id["guide:".Length..]) });
        }

        private string Choose(ChatMessage[] sent)
        {
            var (conversation, index) = Find(sent[0].Text);
            var label = conversation.Messages[index];
            var all = string.Join('\n', sent.SelectMany(m => m.Contents).Select(content => content switch
            {
                TextContent text => text.Text,
                FunctionResultContent { Result: JsonElement result } => string.Join('\n', result.GetProperty("facts").EnumerateArray().Select(fact => $"{fact.GetProperty("id").GetString()}: {fact.GetProperty("text").GetString()}")),
                _ => string.Empty
            }));
            string[] ids = [.. label.Must.Select(id => IdIn(all, id)).OfType<string>()];
            var place = label.About == 0 ? 0 : conversation.SentWith(index).ToList().IndexOf(label.About - 1) + 1;
            // A code that the person typed is a fact already.
            return JsonSerializer.Serialize(new { facts = ids, about = place, outcome = ids.Length > 0 || label.Must.Count == 0 ? label.Outcome : "no_source" });
        }

        private static string? IdIn(string all, string id) => id.Split(':', 2) is ["code", var code]
            ? all.Contains($"code.{code}: ", StringComparison.Ordinal) ? $"code.{code}"
                : Regex.IsMatch(all, $"(?m)^obd\\.code: .*{code}") ? "obd.code" : null
            : Regex.Match(all, $"(?m)^(guide\\.\\d+): {Regex.Escape(id["guide:".Length..])} \\(") is { Success: true } found ? found.Groups[1].Value : null;

        private (LookupConversation Conversation, int Index) Find(string prompt)
        {
            var text = OneLine(prompt);
            return _known.Where(known => text.EndsWith(known.Key, StringComparison.Ordinal) || text.Contains($"{known.Key}</question>", StringComparison.Ordinal))
                .OrderByDescending(known => known.Key.Length).First().Value;
        }

        private static string OneLine(string text) => Spaces().Replace(PromptPrivacy.RedactRegistration(text, null), " ").Trim();

        private static int BytesOf(AIContent content) => content is TextContent text
            ? Encoding.UTF8.GetByteCount(text.Text)
            : JsonSerializer.SerializeToUtf8Bytes(content, AIJsonUtilities.DefaultOptions).Length;

        [GeneratedRegex(@"\s+")]
        private static partial Regex Spaces();
    }
}
