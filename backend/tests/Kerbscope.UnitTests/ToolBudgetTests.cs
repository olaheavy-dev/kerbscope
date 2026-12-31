using System.Runtime.CompilerServices;
using System.Text.Json;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Models;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.Infrastructure.Rag;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;

namespace Kerbscope.UnitTests;

/// <summary>Every tool that runs counts, has its receipt and its event, and none runs past the limit.</summary>
public sealed class ToolBudgetTests
{
    private const string Car = "YP17 KRI";
    private const string Search = "search_uk_knowledge";
    private const string Code = "lookup_obd_code";
    private static readonly string[] CarChecks = ["dvla_ves_lookup", "verify_mileage_and_ulez", "dvsa_mot_history"];

    private static readonly string[] Specialists =
    [
        KerbscopeAgentCatalog.MotHistoryAnalystId, KerbscopeAgentCatalog.MechanicQuoteAuditorId,
        KerbscopeAgentCatalog.ConsumerRightsSpecialistId, KerbscopeAgentCatalog.AdvocateLetterDrafterId
    ];

    private static readonly string[] Questions =
        ["is that code serious?", "is that bad?", "is that dangerous?", "what about P0171?", "what about ULEZ?", "and the clutch?"];

    public static TheoryData<int> Budgets() => [.. Enumerable.Range(0, 9)];

    [Theory]
    [MemberData(nameof(Budgets))]
    public async Task WhatRanIsWhatTheReceiptsSay_AndNeverMoreThanTheLimit(int budget)
    {
        foreach (var specialist in Specialists)
        {
            foreach (var says in Questions)
            {
                foreach (var car in new[] { null, Car })
                {
                    foreach (var earlier in new[] { null, "What does P2002 mean?", "Is a worn brake disc a fail?" })
                    {
                        var kind = $"{specialist}, \"{says}\", {car ?? "no car"}, after \"{earlier}\"";
                        var (result, guides) = await AskAsync(budget, specialist, says, car, earlier);
                        var (whole, _) = await AskAsync(8, specialist, says, car, earlier);
                        var ran = Tools(result);

                        Assert.True(ran.Length <= budget, $"{ran.Length} of {budget}: {kind}");
                        Assert.True(guides.Searches == ran.Count(t => t == Search), $"{guides.Searches} searches, {string.Join(", ", ran)}: {kind}");
                        Assert.True(guides.CodeLookups == (says.Contains("P0171", StringComparison.Ordinal) ? 0 : ran.Count(t => t == Code)), $"{guides.CodeLookups} code lookups, {string.Join(", ", ran)}: {kind}");
                        Assert.Equal(ran, result.Events
                            .Where(e => e.Type == AgentRunEventTypes.ToolExecuted)
                            .Select(e => (string)e.Data["toolName"]!));
                        // A lower limit only leaves out the last ones.
                        Assert.True(ran.SequenceEqual(Tools(whole).Take(budget)), $"{string.Join(", ", ran)}: {kind}");
                        // What a search found is in the answer.
                        Assert.All(
                            result.ToolReceipts.Where(r => r.ToolName == Search && r.Succeeded),
                            r => Assert.Contains(result.Citations.Append(result.Earlier?.Guide?.Citation).OfType<RagCitation>(), c => r.Summary.Contains(c.SectionRef, StringComparison.Ordinal)));
                    }
                }
            }
        }
    }

    [Theory]
    [InlineData("what about P0171?", null, Code, Search)]
    [InlineData("is that code serious?", "What does P2002 mean?", Code)]
    [InlineData("is that bad?", "Is a worn brake disc a fail?", Search)]
    [InlineData("is that the turbo?", "What does P2002 mean?", Search, Code)]
    public async Task AnOpenCarLeavesRoomForTwoMore(string says, string? earlier, params string[] more)
    {
        var (result, _) = await AskAsync(new AgentHarnessOptions().MaximumToolIterations, Specialists[0], says, Car, earlier);

        Assert.Equal([.. CarChecks, .. more], Tools(result));
        if (more.Contains(Code))
        {
            Assert.Contains("obd.code", result.FactIds.Append(result.Earlier?.FactId));
        }
    }

    /// <summary>The new question comes first. With no room for the code, the answer has nothing about the earlier question.</summary>
    [Fact]
    public async Task AnOldCodeThatDoesNotFitIsNotLookedUpAndNotShown()
    {
        var (result, _) = await AskAsync(4, Specialists[0], "is that the turbo?", Car, "What does P2002 mean?");

        Assert.Equal([.. CarChecks, Search], Tools(result));
        Assert.Null(result.Earlier);
        Assert.DoesNotContain("P2002", JsonSerializer.Serialize(result), StringComparison.Ordinal);
    }

    private static string[] Tools(AgentRunResult result) => [.. result.ToolReceipts.Select(r => r.ToolName)];

    private static async Task<(AgentRunResult Result, CountedGuides Guides)> AskAsync(
        int budget, string specialist, string says, string? car, string? earlier)
    {
        using var ai = new LinkingAi(specialist);
        var guides = new CountedGuides();
        var cars = new MockVehicleDataProvider();
        var (multi, limits, dvla, dvsa) =
            (new MultiAgentOptions(), new AgentHarnessOptions { MaximumToolIterations = budget }, new DvlaVesOptions(), new DvsaMotOptions());
        var harness = new KerbscopeAgentHarness(
            limits, new McpOptions(), new UkVehicleDataMcpTools(cars, cars, dvla, dvsa, guides),
            new CarVerifierMcpTools(cars, cars, dvla, dvsa), [], ai);
        var orchestrator = new KerbscopeMultiAgentOrchestrator(multi, new SpecialistChooser(multi, limits, ai), harness);
        var isLetter = specialist == KerbscopeAgentCatalog.AdvocateLetterDrafterId;
        var result = await orchestrator.RunAsync(new AgentRunRequest(
            says, car,
            History: earlier is null ? null : [new(earlier)],
            QuoteItems: specialist == KerbscopeAgentCatalog.MechanicQuoteAuditorId ? [new QuoteLineItem("Front brake discs", 220m, true)] : null,
            CraInput: isLetter || specialist == KerbscopeAgentCatalog.ConsumerRightsSpecialistId
                ? new CraCheckInput(new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 10), SellerType.Dealer, PaymentMethod.Cash)
                : null,
            DealerLetter: isLetter));
        return (result, guides);
    }

    private sealed class CountedGuides : IRagKnowledgeStore
    {
        private static readonly SeedCorpusKnowledgeStore Guides = new(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));

        public int Searches { get; private set; }

        /// <summary>Only the lookup of a fault code asks for one collection. P2002 has a part in the MOT manual, and P0171 has none.</summary>
        public int CodeLookups { get; private set; }

        public int ChunkCount => Guides.ChunkCount;

        public Task<IReadOnlyList<RagSearchHit>> SearchAsync(RagSearchRequest request, CancellationToken ct = default)
        {
            if (request.Collection is null)
            {
                Searches++;
            }
            else
            {
                CodeLookups++;
            }

            return Guides.SearchAsync(request, ct);
        }
    }

    private sealed class LinkingAi(string specialist) : IChatClient
    {
        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await Task.CompletedTask;
            yield return new(ChatRole.Assistant, messages.Last().Text.Contains("<question>", StringComparison.Ordinal)
                ? JsonSerializer.Serialize(new { specialist, follows = "1" })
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
