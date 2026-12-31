using System.Text.RegularExpressions;
using Kerbscope.Core.Models;

namespace Kerbscope.UnitTests;

/// <summary>Our web server works the short answer out, and the API only takes a code that it knows (#584).</summary>
public sealed partial class ShortAnswerTests
{
    /// <summary>A new rule in the frontend must be added here too, or a car with that answer could not be saved.</summary>
    [Fact]
    public async Task TheCodes_AreTheRulesOfTheFrontend_AndClear()
    {
        var folder = new DirectoryInfo(AppContext.BaseDirectory);
        while (!File.Exists(Path.Combine(folder.FullName, "global.json")))
        {
            folder = folder.Parent!;
        }

        var file = await File.ReadAllTextAsync(
            Path.Combine(folder.FullName, "frontend", "src", "lib", "vehicles", "buyerAnswer.ts"));
        var rules = Word().Matches(Rules().Match(file).Groups[1].Value).Select(word => word.Groups[1].Value).ToList();

        Assert.NotEmpty(rules);
        Assert.Equal([.. rules, ShortAnswer.Clear], ShortAnswer.Codes);
        Assert.Contains(ShortAnswer.Items, rules);
    }

    [GeneratedRegex(@"export const RULES = \[(.*?)\] as const;", RegexOptions.Singleline)]
    private static partial Regex Rules();

    [GeneratedRegex("\"([^\"]+)\"")]
    private static partial Regex Word();
}
