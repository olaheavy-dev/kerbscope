using System.Text.RegularExpressions;
using Kerbscope.Core.Rag;
using Kerbscope.MCP;

namespace Kerbscope.Agents.Harness;

/// <summary>
/// A passage of our sources that an answer shows (#539): the short words of the part that the question is about, with the
/// full text behind them. Each text can hold a Markdown link.
/// </summary>
/// <param name="Words">The short words, or the full text when nobody has approved short ones yet.</param>
/// <param name="FullText">What the page keeps closed until it is asked for. Null when <paramref name="Words"/> is all of it.</param>
/// <param name="Where">Where in the UK it applies, when that is not all of it.</param>
/// <param name="Links">Official pages to open next, such as a checker.</param>
/// <param name="FreeAdvice">Words that the page shows before the free advice service of each nation.</param>
public sealed partial record GuidePassage(string FactId, string Words, string? FullText, string? Where, RagCitation Citation,
    IReadOnlyList<PassageLink> Links, string? FreeAdvice)
{
    internal static GuidePassage From(string factId, KnowledgeHitDto hit) => new(
        factId,
        hit.ShortWords ?? hit.Content,
        hit.ShortWords is null ? null : hit.Content,
        hit.Where,
        hit.Citation,
        hit.Links ?? [],
        hit.FreeAdvice);

    /// <summary>In an answer that is only text, and in a saved one: the source, its licence by name, and the words.</summary>
    internal string Sentence => MarkdownLink().Replace(
        $"{Citation.SectionRef} ({Citation.Title}){(Citation.Licence == "OGL-3.0" ? ", Open Government Licence v3.0" : "")}: {Words} {Where}".TrimEnd(),
        "$1");

    [GeneratedRegex(@"\[([^\]\n]+)\]\(https://[^\s)]+\)")]
    private static partial Regex MarkdownLink();
}
