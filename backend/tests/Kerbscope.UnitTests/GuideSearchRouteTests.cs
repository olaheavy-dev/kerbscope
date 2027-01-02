using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Core.Models;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.Infrastructure.Rag;
using Kerbscope.MCP;

namespace Kerbscope.UnitTests;

/// <summary>Only a person's own question in our chat may reach the search that can cost money, with no plate in it (#671).</summary>
public sealed class GuideSearchRouteTests
{
    private readonly SeedCorpusKnowledgeStore _today = new(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));
    private readonly Door _door = new();

    [Theory]
    [InlineData("What does YP17 KRI cost to tax?", null, "What does [registration] cost to tax?")]
    // Typed like this it has no shape that we know, so it is found only because it is the plate of the open car.
    [InlineData("What does yp 1-7 kri cost to tax?", "YP17 KRI", "What does [registration] cost to tax?")]
    public async Task AQuestionInTheChat_GoesThroughTheDoor_WithNoPlate(string question, string? car, string sent)
    {
        await AskAsync(new AgentRunRequest(question, RegistrationNumber: car, Topic: HelpTopic.History));

        Assert.Equal([sent], _door.Sent);
    }

    [Fact]
    public async Task ALetter_StaysOnTodaysSearch()
    {
        var result = await AskAsync(new AgentRunRequest(
            "Write a letter to the dealer to reject the car",
            CraInput: new CraCheckInput(new DateOnly(2027, 1, 1), new DateOnly(2027, 1, 2), SellerType.Dealer, PaymentMethod.Cash),
            DealerLetter: true, Topic: HelpTopic.Letter));

        Assert.NotEmpty(result.Citations);
        Assert.Empty(_door.Sent);
    }

    [Fact]
    public async Task OtherPrograms_AndALookupBySection_StayOnTodaysSearch()
    {
        var tools = Tools();

        Assert.NotEmpty((await tools.SearchForOtherAgentsAsync("Section 99 voluntary termination")).Hits);
        Assert.NotEmpty((await tools.SearchUkKnowledgeAsync("Section 99 voluntary termination")).Hits);
        await tools.LookupObdCodeAsync("P0420");

        Assert.Empty(_door.Sent);
    }

    private UkVehicleDataMcpTools Tools()
    {
        var records = new MockVehicleDataProvider();
        return new(records, records, new DvlaVesOptions(), new DvsaMotOptions(), _today, guideSearch: _door);
    }

    private async Task<AgentRunResult> AskAsync(AgentRunRequest request)
    {
        var records = new MockVehicleDataProvider();
        var options = new AgentHarnessOptions();
        var multiAgent = new MultiAgentOptions();
        var harness = new KerbscopeAgentHarness(
            options, new McpOptions(), Tools(),
            new CarVerifierMcpTools(records, records, new DvlaVesOptions(), new DvsaMotOptions(), TimeProvider.System), [],
            timeProvider: TimeProvider.System);
        return await new KerbscopeMultiAgentOrchestrator(multiAgent, new SpecialistChooser(multiAgent, options), harness).RunAsync(request);
    }

    private sealed class Door : IGuideSearch
    {
        public List<string> Sent { get; } = [];

        public Task<IReadOnlyList<RagSearchHit>> SearchAsync(string question, string withoutPlate, int topK, CancellationToken ct)
        {
            Sent.Add(withoutPlate);
            return Task.FromResult<IReadOnlyList<RagSearchHit>>([]);
        }
    }
}
