using System.Text.Json.Serialization;
using Kerbscope.Core.Rag;

namespace Kerbscope.Agents.Harness;

/// <summary>
/// The checked fact of an earlier question, beside the answer to a new one such as "is that dangerous?" (#590). It never
/// says that it answers the new question. The person's own words are not in it: the page has them, and shows them from there.
/// </summary>
/// <param name="Number">The number, from 1, of that question in <see cref="AgentRunRequest.History"/>.</param>
/// <param name="FactId">"obd.code" or "source.1".</param>
/// <param name="Title">What the fact is, such as "Fault code P0420" or the title of the guide.</param>
/// <param name="Source">Where a fault code's meaning comes from. Null for a guide, which has a <paramref name="Citation"/>.</param>
/// <param name="ComesFirst">
/// True when nothing answers the new question, so this is all that the answer has. False when it stands closed under an answer.
/// </param>
public sealed record EarlierFact(
    int Number,
    string FactId,
    string Title,
    string Text,
    string? Source,
    RagCitation? Citation,
    bool ComesFirst)
{
    public const string Label = "About your earlier question";
    public const string NoAnswer = "Kerbscope could not find a checked answer to this question.";

    /// <summary>The fact in the words of any other answer.</summary>
    [JsonIgnore]
    public string Sentence { get; init; } = Text;

    /// <summary>
    /// All that the person reads here, for the summary and for a saved answer. A guide can hold the answer to the new
    /// question, so only a fault code says that there is none.
    /// </summary>
    [JsonIgnore]
    public string Words => string.Join("\n", new[] { Label, Sentence, ComesFirst && Citation is null ? NoAnswer : null }.OfType<string>());
}
