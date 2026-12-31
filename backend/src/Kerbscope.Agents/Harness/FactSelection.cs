using System.Text.Json;

namespace Kerbscope.Agents.Harness;

/// <summary>Whether the answer passed its check, and why. Reason codes are safe to show and log.</summary>
public sealed record AnswerVerificationResult(bool Passed, string ReasonCode);

/// <summary>
/// Checks the fact ids the AI returns and joins our sentences. No text from the AI is ever kept.
/// </summary>
public static class FactSelection
{
    /// <summary>
    /// The same for every request, because the API compiles and caches each different schema. It only
    /// limits the ids to known ones: <see cref="TryParse"/> checks that each has a fact in this run.
    /// </summary>
    public static JsonElement Schema { get; } = JsonSerializer.SerializeToElement(new Dictionary<string, object>
    {
        ["type"] = "object",
        ["properties"] = new Dictionary<string, object>
        {
            ["facts"] = new Dictionary<string, object>
            {
                ["type"] = "array",
                ["minItems"] = 1,
                ["items"] = new Dictionary<string, object>
                {
                    ["type"] = "string",
                    ["enum"] = AnswerFacts.AllIds
                }
            }
        },
        ["required"] = new[] { "facts" },
        ["additionalProperties"] = false
    });

    /// <summary>
    /// Returns false for broken JSON, an empty list or an id with no fact in this run. Otherwise
    /// <paramref name="chosen"/> holds what the AI chose and every warning that it left out, as <see cref="InOrder"/>
    /// orders them.
    /// <paramref name="unusable"/> says why it returned false. It holds no text of the reply but an id.
    /// </summary>
    public static bool TryParse(
        string json, IReadOnlyList<AnswerFact> facts, out IReadOnlyList<AnswerFact> chosen, out string? unusable)
    {
        const string notTheFormat = "not the JSON format asked for";
        chosen = [];
        unusable = null;
        var picked = new List<AnswerFact>();

        try
        {
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.ValueKind != JsonValueKind.Object ||
                !document.RootElement.TryGetProperty("facts", out var ids) ||
                ids.ValueKind != JsonValueKind.Array)
            {
                unusable = notTheFormat;
                return false;
            }

            if (ids.GetArrayLength() == 0)
            {
                unusable = "empty list";
                return false;
            }

            foreach (var element in ids.EnumerateArray())
            {
                if (element.ValueKind != JsonValueKind.String)
                {
                    unusable = notTheFormat;
                    return false;
                }

                // Anthropic does not guarantee the capitals of an enum value, so match without case.
                var id = element.GetString();
                var fact = facts.FirstOrDefault(f => string.Equals(f.Id, id, StringComparison.OrdinalIgnoreCase));
                if (fact is null)
                {
                    unusable = UnknownId(id!);
                    return false;
                }

                if (!picked.Contains(fact))
                {
                    picked.Add(fact);
                }
            }
        }
        // GetString throws InvalidOperationException for half of a surrogate pair, such as "\ud800".
        catch (Exception ex) when (ex is JsonException or InvalidOperationException)
        {
            unusable = "broken JSON";
            return false;
        }

        chosen = InOrder(facts.Where(f => f.AlwaysShow).Union(picked));
        return true;
    }

    /// <summary>
    /// The order of every answer, with the AI or without it: the warnings (facts that are always shown) in the order of
    /// <see cref="AnswerFacts.AllIds"/>, then the other checked facts, then the sources, both as given. The owner chose
    /// "Warnings first" (decision 0006).
    /// </summary>
    public static IReadOnlyList<AnswerFact> InOrder(IEnumerable<AnswerFact> facts) =>
    [
        .. facts
            .OrderBy(f => f.AlwaysShow ? AnswerFacts.AllIds.Index().First(x => x.Item == f.Id).Index : int.MaxValue)
            // OrderBy is stable, so the rest keep their order, and this only moves sources behind them.
            .ThenBy(f => AnswerFacts.IsSource(f.Id))
    ];

    /// <summary>
    /// Names the id only when Kerbscope knows it, such as "obd.code" for a car with no fault code. Anything else could
    /// repeat what the person wrote, a number plate included, and so must not reach a log.
    /// </summary>
    private static string UnknownId(string id) =>
        AnswerFacts.AllIds.FirstOrDefault(known => string.Equals(known, id, StringComparison.OrdinalIgnoreCase)) is { } ours
            ? $"unknown id {ours}"
            : "unknown id that is not one of ours";

    /// <summary>One fact per line, so the pages must keep line breaks.</summary>
    public static string Join(IReadOnlyList<AnswerFact> facts) => string.Join("\n", facts.Select(f => f.Shown));
}
