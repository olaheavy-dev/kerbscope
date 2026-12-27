using System.Text.Json;
using Kerbscope.Core.Models;
using Kerbscope.Infrastructure.GovUk;

namespace Kerbscope.UnitTests;

public sealed class MotPartExamplesTests
{
    private sealed record Example(string Text, string Type, string Zone);

    // One independent defect per made-up test. No original vehicle or test fields.
    private static IReadOnlyList<MotDefect> ReadDefects(object[] defects)
    {
        var json = JsonSerializer.Serialize(new
        {
            registration = "YP17KRI",
            motTests = new[] { new { completedDate = "2026-03-14", defects } }
        });
        var vehicle = JsonSerializer.Deserialize<DvsaMotVehicleDto>(json)!.ToDomain();
        return Assert.Single(vehicle.Tests).Defects;
    }

    [Fact]
    public void MotReaderPlacesTheExamplesInTheAreasExpectedByTheViewer()
    {
        var json = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Data", "mot-parts.json"));
        var examples = JsonSerializer.Deserialize<Example[]>(json, JsonSerializerOptions.Web)!;
        Assert.NotEmpty(examples);
        foreach (var example in examples)
        {
            var defect = Assert.Single(ReadDefects([new { text = example.Text, type = example.Type }]));
            Assert.Equal(new MotDefect(example.Text, example.Type, example.Zone), defect);
        }
    }

    [Fact]
    public void EmptyAndBlankItemsDisappearAndUnrecognisedWordsHaveNoLocation()
    {
        Assert.Empty(ReadDefects([]));
        var defect = Assert.Single(ReadDefects([new { text = " " }, new { text = "Other item" }]));
        Assert.Equal(new MotDefect("Other item", "UNKNOWN", "general"), defect);
    }
}
