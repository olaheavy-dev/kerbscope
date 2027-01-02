using System.Text.Json;

namespace Kerbscope.Agents.Finding;

/// <summary>What the AI says about its own choice. Only our code decides what a person then reads.</summary>
internal enum FindingOutcome
{
    /// <summary>A chosen fact answers the question.</summary>
    Answered,

    /// <summary>The chosen facts are about the same thing, and do not answer what was asked.</summary>
    Related,

    /// <summary>A clear question that nothing of ours is about.</summary>
    NoSource,

    /// <summary>Nobody can know what the question is about.</summary>
    Unclear
}

/// <summary>The reply of the AI that chooses our facts, after our checks (#674). It holds ids and no words.</summary>
/// <param name="Ids">Best first, each one once.</param>
/// <param name="About">The line of the earlier question that says what this one is about, from 1. 0 for none.</param>
internal sealed record ChosenFacts(IReadOnlyList<string> Ids, int About, FindingOutcome Outcome)
{
    private static readonly Dictionary<string, FindingOutcome> Outcomes = new(StringComparer.OrdinalIgnoreCase)
    {
        ["answered"] = FindingOutcome.Answered,
        ["related"] = FindingOutcome.Related,
        ["no_source"] = FindingOutcome.NoSource,
        ["unclear"] = FindingOutcome.Unclear
    };

    /// <summary>The same for every question, because the AI service compiles each new schema. Our code checks the ids.</summary>
    public static JsonElement Schema { get; } = JsonSerializer.SerializeToElement(new Dictionary<string, object>
    {
        ["type"] = "object",
        ["properties"] = new Dictionary<string, object>
        {
            ["facts"] = new Dictionary<string, object>
            {
                ["type"] = "array",
                ["description"] = "Ids only, such as guide.1 or mot.latest. Never the text of a fact.",
                ["items"] = new Dictionary<string, object> { ["type"] = "string" }
            },
            ["about"] = new Dictionary<string, object> { ["type"] = "integer" },
            ["outcome"] = new Dictionary<string, object> { ["type"] = "string", ["enum"] = Outcomes.Keys }
        },
        ["required"] = new[] { "facts", "about", "outcome" },
        ["additionalProperties"] = false
    });

    /// <summary>Null when the reply cannot be used. Then <paramref name="unusable"/> says why, with no text of the reply.</summary>
    /// <param name="isKnown">Whether our code gave this id to the AI for this question.</param>
    /// <param name="earlier">How many earlier questions the AI got.</param>
    /// <param name="aSearchFailed">Then "no source" may only mean that the search was down.</param>
    public static ChosenFacts? Parse(string json, Func<string, bool> isKnown, int earlier, bool aSearchFailed, out string? unusable)
    {
        List<string> ids = [];
        int about;
        FindingOutcome outcome;
        try
        {
            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;
            foreach (var id in root.GetProperty("facts").EnumerateArray())
            {
                var name = id.GetString() ?? string.Empty;
                // The AI can copy the text after an id. The id still says which fact it means, and our code writes the text.
                if (!isKnown(name) && name.Split(':', 2)[0].Trim() is var start && isKnown(start))
                {
                    name = start;
                }

                if (!ids.Contains(name, StringComparer.Ordinal))
                {
                    ids.Add(name);
                }
            }

            about = root.GetProperty("about").GetInt32();
            if (!Outcomes.TryGetValue(root.GetProperty("outcome").GetString() ?? string.Empty, out outcome))
            {
                unusable = "unknown outcome";
                return null;
            }
        }
        catch (Exception ex) when (ex is JsonException or InvalidOperationException or KeyNotFoundException or FormatException)
        {
            unusable = "not the JSON format asked for";
            return null;
        }

        var needsFacts = outcome is FindingOutcome.Answered or FindingOutcome.Related;
        unusable = !ids.All(isKnown) ? "an id that we did not give"
            : about < 0 || about > earlier ? "an earlier question that is not there"
            : needsFacts != ids.Count > 0 ? "an outcome that does not fit its facts"
            : outcome == FindingOutcome.NoSource && aSearchFailed ? "no source after a failed search"
            : null;
        return unusable is null ? new(ids, about, outcome) : null;
    }
}
