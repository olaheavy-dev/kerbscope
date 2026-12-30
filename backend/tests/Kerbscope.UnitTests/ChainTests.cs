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
/// answer is always the one that its own chain started with, never one from beside it.
/// </summary>
public sealed class ChainTests
{
    private const string Fiesta = "YP17 KRI";
    private static readonly string[] Codes = ["P0420", "P0171", "P0300", "P0442"];
    private static readonly string[] Guides =
        ["Is a worn brake disc a fail?", "There is a bulge in my tyre", "Do I have to pay ULEZ?", "Someone removed the DPF"];

    /// <summary>New questions that name nothing, so no words can tell them from a follow-up.</summary>
    private static readonly string[] Open = ["is this any good?", "is it ok?", "should I get it?", "is it right?"];
    private static readonly string[] Follow = ["why?", "is that bad?", "can I still drive with it?", "is it an easy fix?"];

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
                var start = link is { } from ? before[from].Start : at;
                var asked = before.Append(new Turn(says, car, start, null)).ToArray();
                var result = await chat.AskAsync(says, car, before, link + 1);

                var found = result.GoesOnFrom is { } number ? number - 1 : at;
                // The one code in the answer is the code of the start.
                var code = asked[start].Says.Split(' ').FirstOrDefault(Codes.Contains);
                var shown = Codes.Where(c => result.Summary.Contains(c, StringComparison.Ordinal)).ToArray();
                if (found != start || !shown.SequenceEqual(code is null ? [] : [code]))
                {
                    wrong.Add($"{string.Join(" | ", asked.Select(t => t.Says))}: found {found}, not {start}; shows {string.Join(", ", shown)}");
                }

                // As the page does: it keeps the number that the answer gave.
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
        Assert.Equal(2, why.GoesOnFrom);
        Assert.DoesNotContain("obd.code", why.FactIds);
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

        Assert.Equal(isUsed, own.FactIds.Contains("obd.code"));
        Assert.Equal(isUsed ? 1 : 2, own.GoesOnFrom);
        Assert.DoesNotContain("obd.code", other.FactIds);
        // The number is the one in the list that was sent, also when a question before it was left out.
        Assert.Equal(2, other.GoesOnFrom);
    }

    /// <summary>With no AI, or a pressed topic, nobody linked anything.</summary>
    [Fact]
    public async Task AQuestionWithATopicGoesOnFromNothing()
    {
        using var chat = new Chat();

        var result = await chat.AskAsync("why?", Fiesta, [new("What does P0420 mean?", Fiesta, 0, null)], 1, HelpTopic.History);

        Assert.Null(result.GoesOnFrom);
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
            throw new NotSupportedException();

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}
