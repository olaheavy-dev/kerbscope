using System.Text.Json;
using Kerbscope.Core.Models;
using Kerbscope.Infrastructure.GovUk;
using Xunit;

namespace Kerbscope.UnitTests;

public sealed class RecallStatusTests
{
    [Theory]
    [InlineData("\"Yes\"", RecallStatus.Outstanding)]
    [InlineData("\" YES \"", RecallStatus.Outstanding)]
    [InlineData("\"No\"", RecallStatus.NoneOutstanding)]
    [InlineData("\"Unknown\"", RecallStatus.Unknown)]
    [InlineData("\"Unavailable\"", RecallStatus.Unknown)]
    [InlineData("\"Something new\"", RecallStatus.Unknown)]
    [InlineData("\"\"", RecallStatus.Unknown)]
    // A new kind of value must not stop the MOT tests from being read, and must never look clean.
    [InlineData("false", RecallStatus.Unknown)]
    [InlineData("{\"value\":\"No\"}", RecallStatus.Unknown)]
    public void Only_a_plain_no_means_that_nothing_is_outstanding(string value, RecallStatus expected)
    {
        Assert.Equal(expected, Read($$"""{"registration":"YP17KRI","hasOutstandingRecall":{{value}}}"""));
    }

    [Theory]
    [InlineData("""{"registration":"YP17KRI"}""")]
    [InlineData("""{"registration":"YP17KRI","hasOutstandingRecall":null}""")]
    public void Says_nothing_when_dvsa_says_nothing(string json) => Assert.Null(Read(json));

    private static RecallStatus? Read(string json) =>
        JsonSerializer.Deserialize<DvsaMotVehicleDto>(json)!.ToDomain().Recall;
}
