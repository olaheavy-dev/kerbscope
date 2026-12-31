using System.Text.RegularExpressions;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.Infrastructure.Rag;
using Kerbscope.MCP;

namespace Kerbscope.UnitTests;

/// <summary>The harness and the card take their time from the registered clock, not the computer's own (#493).</summary>
public sealed partial class HarnessClockTests
{
    private const string Car = "YP17 KRI";

    /// <summary>The day the sample car's records are read. It does not move when the test's clock does.</summary>
    private static readonly FixedClock RecordsClock = new(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero));

    private sealed class FixedClock(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => utcNow;
    }

    [Theory]
    [InlineData(-1, false)]
    [InlineData(0, false)]
    [InlineData(1, true)]
    public async Task TheCard_SaysThatTheMotRanOut_OnlyAfterItsLastDay(int daysAfterLastDay, bool ranOut)
    {
        var records = new MockVehicleDataProvider(RecordsClock);
        var lastDay = (await records.LookupVehicleAsync(Car))!.MotExpiryDate!.Value;
        var now = new DateTimeOffset(lastDay.AddDays(daysAfterLastDay), new TimeOnly(12, 0), TimeSpan.Zero);

        var result = await RunAsync(records, new FixedClock(now));

        var latest = Assert.Single(result.Card!.Lines, line => line.Id == "mot.latest");
        var date = lastDay.ToString("d MMMM yyyy", System.Globalization.CultureInfo.GetCultureInfo("en-GB"));
        Assert.Contains(ranOut ? $"It ran out on {date}." : $"Valid until {date}.", latest.Text, StringComparison.Ordinal);
    }

    /// <summary>23:30 UTC in British Summer Time is already the next day in the UK.</summary>
    [Fact]
    public async Task TheCard_TakesTheDayInTheUk_NotTheUtcDay()
    {
        const string car = "LD21 VWI";
        var records = new MockVehicleDataProvider(RecordsClock);
        var lastDay = (await records.LookupVehicleAsync(car))!.MotExpiryDate!.Value;
        Assert.Equal((4, 4), (lastDay.Month, lastDay.Day));
        var now = new DateTimeOffset(lastDay, new TimeOnly(23, 30), TimeSpan.Zero);

        var result = await RunAsync(records, new FixedClock(now), car);

        var latest = Assert.Single(result.Card!.Lines, line => line.Id == "mot.latest");
        Assert.Contains("It ran out on 4 April", latest.Text, StringComparison.Ordinal);
    }

    [Fact]
    public async Task EventsAndToolReceipts_CarryTheTimeOfTheClock()
    {
        var now = new DateTimeOffset(2031, 2, 3, 4, 5, 6, TimeSpan.Zero);

        var result = await RunAsync(new MockVehicleDataProvider(RecordsClock), new FixedClock(now));

        Assert.NotEmpty(result.Events);
        Assert.All(result.Events, evt => Assert.Equal(now, evt.OccurredAt));
        Assert.NotEmpty(result.ToolReceipts);
        Assert.All(result.ToolReceipts, receipt => Assert.Equal(now, receipt.ExecutedAt));
    }

    [Fact]
    public void NoSourceFileOfTheAgents_ReadsTheComputersOwnClock()
    {
        var folder = new DirectoryInfo(AppContext.BaseDirectory);
        while (!File.Exists(Path.Combine(folder.FullName, "Kerbscope.slnx")))
        {
            folder = folder.Parent!;
        }

        var files = Directory
            .EnumerateFiles(Path.Combine(folder.FullName, "src", "Kerbscope.Agents"), "*.cs", SearchOption.AllDirectories)
            .ToList();

        Assert.Contains(files, file => file.EndsWith("KerbscopeAgentHarness.cs", StringComparison.Ordinal));
        // The one use that may stay: the constructor's clock for a caller that gives none.
        Assert.DoesNotContain(files, file => OwnClock().IsMatch(
            File.ReadAllText(file).Replace("timeProvider ?? TimeProvider.System;", string.Empty, StringComparison.Ordinal)));
    }

    [GeneratedRegex(@"\bDateTime(Offset)?\.(UtcNow|Now|Today)\b|\bTimeProvider\.System\b|\bGetUkToday\(\s*(\w+\s*:\s*)?(null|default)?\s*\)")]
    private static partial Regex OwnClock();

    private static async Task<AgentRunResult> RunAsync(MockVehicleDataProvider records, TimeProvider clock, string car = Car)
    {
        var dvlaOptions = new DvlaVesOptions();
        var dvsaOptions = new DvsaMotOptions();
        var knowledge = new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));
        var harnessOptions = new AgentHarnessOptions();
        var multiAgentOptions = new MultiAgentOptions();
        var harness = new KerbscopeAgentHarness(
            harnessOptions,
            new McpOptions(),
            new UkVehicleDataMcpTools(records, records, dvlaOptions, dvsaOptions, knowledge),
            new CarVerifierMcpTools(records, records, dvlaOptions, dvsaOptions, clock),
            [],
            timeProvider: clock);
        var orchestrator = new KerbscopeMultiAgentOrchestrator(
            multiAgentOptions, new SpecialistChooser(multiAgentOptions, harnessOptions), harness);

        return await orchestrator.RunAsync(new AgentRunRequest("What is its MOT history?", RegistrationNumber: car, Topic: HelpTopic.History));
    }
}
