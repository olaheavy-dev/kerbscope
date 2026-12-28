using Kerbscope.Agents.Harness;

namespace Kerbscope.UnitTests;

public sealed class FactSelectionTests
{
    private static readonly AnswerFact Rights = new("rights.window", "Rights.", true);
    private static readonly AnswerFact Vehicle = new("vehicle.identity", "Vehicle.", false);
    private static readonly AnswerFact Ulez = new("vehicle.ulez", "Ulez.", false);
    private static readonly AnswerFact Defects = new("mot.defects", "Defects.", true);
    private static readonly AnswerFact Source1 = new("source.1", "Source one.", false);
    private static readonly AnswerFact Source2 = new("source.2", "Source two.", false);

    [Fact]
    public void KeepsTheChosenOrder() =>
        Assert.Equal(
            [Ulez, Vehicle],
            Choose("""{"facts":["vehicle.ulez","vehicle.identity"]}""", Vehicle, Ulez));

    [Fact]
    public void PutsMissingWarningsFirst() =>
        Assert.Equal(
            [Rights, Defects, Vehicle],
            Choose("""{"facts":["vehicle.identity"]}""", Defects, Vehicle, Rights));

    [Fact]
    public void PutsWarningsThatTheAiPickedFirstToo_InTheOrderOfTheIds_ThenItsOtherFactsInItsOwnOrder() =>
        Assert.Equal(
            [Rights, Defects, Ulez, Vehicle, Source1],
            Choose(
                """{"facts":["source.1","vehicle.ulez","mot.defects","vehicle.identity","rights.window"]}""",
                Vehicle, Ulez, Defects, Rights, Source1));

    [Fact]
    public void PutsSourcesAfterCheckedFacts() =>
        Assert.Equal(
            [Rights, Source2, Source1],
            Choose("""{"facts":["source.2","source.1","rights.window"]}""", Rights, Source1, Source2));

    [Fact]
    public void IgnoresCapitalsAndRepeats() =>
        Assert.Equal(
            [Ulez, Vehicle],
            Choose("""{"facts":["Vehicle.ULEZ","vehicle.ulez","VEHICLE.IDENTITY"]}""", Vehicle, Ulez));

    [Theory]
    [InlineData("""{"facts":["quote.totals"]}""")]
    [InlineData("""{"facts":["vehicle.identity","made.up"]}""")]
    public void RejectsAnIdWithNoFactInThisRun(string json) => AssertRejected(json);

    [Theory]
    [InlineData("""{"facts":[]}""")]
    [InlineData("""{"facts":["vehicle.identity" """)]
    [InlineData("You were overcharged.")]
    [InlineData("")]
    [InlineData("null")]
    [InlineData("""["vehicle.identity"]""")]
    [InlineData("""{"answer":["vehicle.identity"]}""")]
    [InlineData("""{"facts":"vehicle.identity"}""")]
    [InlineData("""{"facts":[1]}""")]
    [InlineData("""{"facts":[null]}""")]
    [InlineData("""{"facts":["\ud800"]}""")]
    public void RejectsEmptyListBrokenJsonAndPlainText(string json) => AssertRejected(json);

    [Fact]
    public void Join_PutsEachFactOnItsOwnLine() =>
        Assert.Equal("Rights.\nVehicle.", FactSelection.Join([Rights, Vehicle]));

    [Fact]
    public void Schema_AllowsOnlyAListOfTheKnownIds()
    {
        var schema = FactSelection.Schema;
        var facts = schema.GetProperty("properties").GetProperty("facts");

        Assert.Equal("object", schema.GetProperty("type").GetString());
        Assert.False(schema.GetProperty("additionalProperties").GetBoolean());
        Assert.Equal(["facts"], schema.GetProperty("required").EnumerateArray().Select(e => e.GetString()));
        Assert.Equal("array", facts.GetProperty("type").GetString());
        Assert.Equal(1, facts.GetProperty("minItems").GetInt32());
        Assert.Equal("string", facts.GetProperty("items").GetProperty("type").GetString());
        Assert.Equal(
            AnswerFacts.AllIds,
            facts.GetProperty("items").GetProperty("enum").EnumerateArray().Select(e => e.GetString()!));
    }

    private static IReadOnlyList<AnswerFact> Choose(string json, params AnswerFact[] facts)
    {
        Assert.True(FactSelection.TryParse(json, facts, out var chosen, out _));
        return chosen;
    }

    private static void AssertRejected(string json)
    {
        Assert.False(FactSelection.TryParse(json, [Vehicle], out var chosen, out _));
        Assert.Empty(chosen);
    }
}
