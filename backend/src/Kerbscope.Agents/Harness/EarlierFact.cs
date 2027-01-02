using System.Text.Json.Serialization;
using Kerbscope.MCP;

namespace Kerbscope.Agents.Harness;

/// <summary>The meaning of a fault code, such as "Fault code P0420".</summary>
public sealed record EarlierCode(string Title, string Text, string Source);

/// <summary>
/// The checked fact of an earlier question, beside the answer to a new one such as "is that dangerous?" (#590). It is a
/// <see cref="Code"/> or a <see cref="Guide"/>. The person's own words are not in it: the page has them, and shows them
/// from there.
/// </summary>
/// <param name="Number">The number, from 1, of that question in <see cref="AgentRunRequest.History"/>.</param>
/// <param name="FactId">"obd.code" or "source.1".</param>
/// <param name="Names">Our own word for what the question names, such as "P0420" or "lump". The page keeps it when it cuts a long question.</param>
/// <param name="ComesFirst">
/// True when the new question names nothing, so this comes before everything else. False when it stands closed under an answer.
/// </param>
/// <param name="SaysNoAnswer">True when the fact cannot answer the new question, and the page has to say so.</param>
public sealed record EarlierFact(int Number, string FactId, string Names, bool ComesFirst, bool SaysNoAnswer)
{
    public const string Label = "About your earlier question";
    public const string NoAnswer = "Kerbscope could not find a checked answer to your new question.";

    public EarlierCode? Code { get; init; }

    /// <param name="notChecked">The other codes of that question, which the answer names as not checked.</param>
    internal static EarlierFact OfCode(int number, ObdCodeEntry entry, IReadOnlyList<string> notChecked, bool comesFirst, bool saysNoAnswer) =>
        new(number, AnswerFacts.ObdCode, entry.Code, comesFirst, saysNoAnswer)
        {
            Code = new($"Fault code {entry.Code}", AnswerFacts.FromObd($"{entry.Description}.", notChecked).Text, entry.StandardSource),
            Sentence = AnswerFacts.FromObd($"OBD {entry.Code} ({entry.StandardSource}): {entry.Description}.", notChecked).Text
        };

    public GuidePassage? Guide { get; init; }

    /// <summary>The fact in the words of any other answer.</summary>
    [JsonIgnore]
    public string Sentence { get; init; } = string.Empty;

    /// <summary>All that the person reads here, for the summary and for a saved answer.</summary>
    [JsonIgnore]
    public string Words => string.Join("\n", new[] { Label, Sentence, SaysNoAnswer ? NoAnswer : null }.OfType<string>());
}
