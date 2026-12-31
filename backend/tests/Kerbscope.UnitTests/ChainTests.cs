using System.Globalization;
using System.Runtime.CompilerServices;
using System.Text.Json;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;

namespace Kerbscope.UnitTests;

/// <summary>
/// Every chat of up to 4 questions, where each one starts something new or goes on from an earlier one. The subject of an
/// answer is always the one that its own chain started with, never one from beside it. A chain goes on only from a fault code
/// or a named rule of the MOT manual, and only over questions that name nothing (#590). After anything else, the follow-up
/// starts again.
/// </summary>
public sealed class ChainTests
{
    private const string Fiesta = "YP17 KRI";
    private static readonly string[] Codes = ["P0420", "P0171", "P0300", "P0442"];
    private static readonly string[] Guides =
        ["Is a worn brake disc a fail?", "There is a bulge in my tyre", "Do I have to pay ULEZ?", "Someone removed the DPF"];

    /// <summary>New questions that name nothing, so no words can tell them from a follow-up.</summary>
    private static readonly string[] Open = ["is this any good?", "is it ok?", "should I get it?", "is it right?"];
    private static readonly string[] Follow = ["what does that mean?", "is that bad?", "can I still drive with it?", "is it expensive to fix?"];

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    public async Task TheSubjectIsTheOneThatTheChainStartedWith(int turnsBeforeTheCar)
    {
        using var chat = new Chat();
        var wrong = new List<string>();
        var count = 0;
        await GoOnAsync([]);

        Assert.True(wrong.Count == 0, $"{wrong.Count} of {count} wrong\n{string.Join('\n', wrong.Take(20))}");
        Assert.True(count > 400, $"{count} chats");

        async Task GoOnAsync(Turn[] before)
        {
            var at = before.Length;
            if (at == 4)
            {
                return;
            }

            var car = at < turnsBeforeTheCar ? null : Fiesta;
            foreach (var says in new[] { $"What does {Codes[at]} mean?", Guides[at], Open[at] })
            {
                await AskAsync(says, null);
            }

            for (var link = 0; link < at; link++)
            {
                await AskAsync(Follow[at], link);
            }

            async Task AskAsync(string says, int? link)
            {
                count++;
                var start = link is { } from && before[from].Start is var its && its < at && (Codes.Any(before[its].Says.Contains) || before[its].Says is not "Do I have to pay ULEZ?" && Guides.Contains(before[its].Says))
                    // Only questions that name nothing may stand between them.
                    && before[(its + 1)..].All(turn => Follow.Contains(turn.Says) || turn.Says is "is it ok?") ? its : at;
                var asked = before.Append(new Turn(says, car, start, null)).ToArray();
                var result = await chat.AskAsync(says, car, before, link + 1);

                var found = result.GoesOnFrom is { } number ? number - 1 : at;
                // The one code in the answer is the code of the start.
                var code = asked[start].Says.Split(' ').FirstOrDefault(Codes.Contains);
                var shown = Codes.Where(c => $"{result.Summary} {result.Earlier?.Names}".Contains(c, StringComparison.Ordinal)).ToArray();
                if (found != start || !shown.SequenceEqual(code is null ? [] : [code]))
                {
                    wrong.Add($"{string.Join(" | ", asked.Select(t => t.Says))}: found {found}, not {start}; shows {string.Join(", ", shown)}");
                }

                // The number that the answer gave stays with the question. With 4 turns the page never leaves one out.
                await GoOnAsync([.. before, new Turn(says, car, start, result.GoesOnFrom)]);
            }
        }
    }

    /// <summary>All three are about the same open car, so only the mark tells that the second one started something new.</summary>
    [Fact]
    public async Task ANewQuestionAboutTheCarEndsTheOldSubject()
    {
        using var chat = new Chat();

        var code = await chat.AskAsync("What does P0420 mean?", Fiesta, [], null);
        var good = await chat.AskAsync("is this any good?", Fiesta, [new("What does P0420 mean?", Fiesta, 0, code.GoesOnFrom)], null);
        var why = await chat.AskAsync("why?", Fiesta,
            [new("What does P0420 mean?", Fiesta, 0, code.GoesOnFrom), new("is this any good?", Fiesta, 1, good.GoesOnFrom)], 2);

        Assert.Null(good.GoesOnFrom);
        Assert.Null(why.GoesOnFrom);
        Assert.DoesNotContain("obd.code", why.FactIds);
        Assert.Null(why.Earlier);
    }

    /// <summary>
    /// Two questions that name nothing can match a guide by chance once they are joined. So each one gets what it gets with no
    /// link, whatever the chain: its start is no longer sent, or an answer failed and left no mark.
    /// </summary>
    [Theory]
    [InlineData(null)]
    [InlineData(Fiesta)]
    public async Task QuestionsThatNameNothingNeverFindAGuideTogether(string? car)
    {
        using var chat = new Chat();
        string[] open =
        [
            .. Open, .. Follow, "is it dangerous?", "is that dangerous?", "is that serious?", "is that code serious?", "how much is it?",
            "is it expensive to fix?", "is it safe to drive?", "what does that mean?", "do I need to replace it?", "is that legal?",
            "how long do I have?", "can I ignore it?", "will it pass?", "what should I do now?", "should I be worried?", "is that normal?"
        ];
        var wrong = new List<string>();
        var honest = 0;
        foreach (var says in open)
        {
            var alone = Shown(await chat.AskAsync(says, car, [], null));
            honest += alone.StartsWith(AgentRunStatuses.EvidenceUnavailable, StringComparison.Ordinal) ? 1 : 0;
            foreach (var linked in open)
            {
                foreach (var between in open.Take(6))
                {
                    // The middle one has a mark of a question that is not sent, or none after a failed answer.
                    foreach (int? mark in new int?[] { null, 1 })
                    {
                        var result = await chat.AskAsync(
                            says, car, [new(between, car, 0, null), new(linked, car, 0, mark)], 2);
                        if (Shown(result) != alone)
                        {
                            wrong.Add($"{between} | {linked} ({mark}) | {says}: {string.Join(", ", result.Citations.Select(c => c.SectionRef))}");
                        }
                    }
                }
            }
        }

        Assert.True(wrong.Count == 0, $"{wrong.Count} wrong\n{string.Join('\n', wrong.Take(20))}");
        Assert.True(car is not null || honest > 10, $"{honest} with no source");

        static string Shown(AgentRunResult result) =>
            $"{result.Status}: {result.Summary} {string.Join(", ", result.FactIds.Concat(result.Citations.Select(c => c.SectionRef)))} {result.Earlier}";
    }

    /// <summary>The whole chat, as the page sends it: the last three questions, and the mark only of one that is still there.</summary>
    [Fact]
    public async Task AFourthFollowUpSaysThatItFoundNothing()
    {
        using var chat = new Chat();
        string[] chain = ["What does P0420 mean?", "is that bad?", "what does that mean?", "is it expensive to fix?", "is that bad?"];
        var asked = new List<(string Says, int? Start)>();
        AgentRunResult? result = null;
        foreach (var says in chain)
        {
            var first = Math.Max(0, asked.Count - 3);
            Turn[] sent = [.. asked.Skip(first).Select(q => new Turn(q.Says, null, 0, q.Start >= first ? q.Start - first + 1 : null))];
            result = await chat.AskAsync(says, null, sent, sent.Length == 0 ? null : sent.Length);
            Assert.Equal(asked.Count < 4, result.FactIds.Contains("obd.code"));
            asked.Add((says, result.GoesOnFrom + first - 1));
        }

        Assert.Equal(AgentRunStatuses.EvidenceUnavailable, result!.Status);
        Assert.StartsWith("No matching source found for this question.", result.Summary, StringComparison.Ordinal);
        Assert.Empty(result.Citations);
    }

    /// <summary>A forged or old mark. It can only choose an earlier question of this list and this car. Any other one is a stop.</summary>
    [Theory]
    [InlineData(null, false)]
    [InlineData(1, true)]
    [InlineData(0, false)]
    [InlineData(-1, false)]
    [InlineData(2, false)]
    [InlineData(3, false)]
    [InlineData(int.MaxValue, false)]
    [InlineData(int.MinValue, false)]
    public async Task AMarkOnlyChoosesAnEarlierQuestionOfThisCar(int? mark, bool isUsed)
    {
        using var chat = new Chat();

        var own = await chat.AskAsync("is that bad?", Fiesta, [new("What does P0420 mean?", Fiesta, 0, null), new("why?", Fiesta, 0, mark)], 2);
        var other = await chat.AskAsync("is that bad?", Fiesta, [new("What does P0420 mean?", "MK15 CLI", 0, null), new("why?", Fiesta, 0, mark)], 1);

        Assert.Equal(isUsed, own.Earlier?.FactId == "obd.code");
        Assert.Equal(isUsed ? 1 : null, own.GoesOnFrom);
        Assert.DoesNotContain("obd.code", other.FactIds);
        Assert.Null(other.Earlier);
        Assert.Null(other.GoesOnFrom);
    }

    /// <summary>With no AI, or a pressed topic, nobody linked anything.</summary>
    [Fact]
    public async Task AQuestionWithATopicGoesOnFromNothing()
    {
        using var chat = new Chat();

        var result = await chat.AskAsync("why?", Fiesta, [new("What does P0420 mean?", Fiesta, 0, null)], 1, HelpTopic.History);

        Assert.Null(result.GoesOnFrom);
        Assert.Null(result.Earlier);
        Assert.DoesNotContain("obd.code", result.FactIds);
    }

    /// <param name="Start">Which turn its chain started with, from 0.</param>
    /// <param name="GoesOnFrom">What the answer said.</param>
    private sealed record Turn(string Says, string? Car, int Start, int? GoesOnFrom);

    private sealed class Chat : IDisposable
    {
        private static readonly IRagKnowledgeStore Found = new RememberedGuides();
        private readonly LinkingAi _ai = new();
        private readonly KerbscopeMultiAgentOrchestrator _orchestrator;

        public Chat()
        {
            var cars = new MockVehicleDataProvider();
            var (multi, limits, dvla, dvsa) = (new MultiAgentOptions(), new AgentHarnessOptions(), new DvlaVesOptions(), new DvsaMotOptions());
            var harness = new KerbscopeAgentHarness(
                limits, new McpOptions(), new UkVehicleDataMcpTools(cars, cars, dvla, dvsa, Found),
                new CarVerifierMcpTools(cars, cars, dvla, dvsa), [], _ai);
            _orchestrator = new KerbscopeMultiAgentOrchestrator(multi, new SpecialistChooser(multi, limits, _ai), harness);
        }

        public Task<AgentRunResult> AskAsync(string says, string? car, Turn[] before, int? link, HelpTopic? topic = null)
        {
            _ai.Link = link?.ToString(CultureInfo.InvariantCulture) ?? "none";
            return _orchestrator.RunAsync(new AgentRunRequest(
                says, car,
                History: [.. before.Select(t => new EarlierQuestion(t.Says, HelpTopic.History, null, t.Car, t.GoesOnFrom))],
                Topic: topic));
        }

        public void Dispose() => _ai.Dispose();
    }

    private sealed class LinkingAi : IChatClient
    {
        public string Link { get; set; } = "none";

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await Task.CompletedTask;
            yield return new(ChatRole.Assistant, messages.Last().Text.Contains("<question>", StringComparison.Ordinal)
                ? JsonSerializer.Serialize(new { specialist = KerbscopeAgentCatalog.MotHistoryAnalystId, follows = Link })
                : """{"facts":["none"]}""");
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
