using Kerbscope.Core.Rag;
using Kerbscope.MCP;

namespace Kerbscope.Agents.Harness;

/// <summary>
/// A passage of our sources that an answer shows (#539): the short words of each part that the question can be about, with
/// the full text behind them.
/// </summary>
/// <param name="Words">The short words, or the full text when nobody has approved short ones yet.</param>
/// <param name="FullText">What the page keeps closed until it is asked for. Null when <paramref name="Words"/> is all of it.</param>
/// <param name="Where">Where in the UK it applies, when that is not all of it. It can hold a Markdown link.</param>
public sealed record GuidePassage(string FactId, IReadOnlyList<PassageWords> Words, string? FullText, string? Where, RagCitation Citation)
{
    internal static GuidePassage From(string factId, KnowledgeHitDto hit) => new(
        factId,
        hit.ShortWords ?? [new PassageWords(null, hit.Content, [], null)],
        hit.ShortWords is null ? null : hit.Content,
        hit.Where,
        hit.Citation);

    /// <summary>Titles say nothing here, because one part alone has none in an answer.</summary>
    internal bool ShowsAllOf(GuidePassage other) => Citation == other.Citation
        && other.Words.All(part => Words.Any(mine => mine.Words == part.Words));

    /// <summary>
    /// In an answer that is only text, and in a saved one: the source, its licence by name, and the words. On one line,
    /// because the page reads each line of an answer as one fact.
    /// </summary>
    internal string Sentence => PassageWords.WithoutMarkdown(
        $"{Citation.SectionRef} ({Citation.Title}){(Citation.Licence == "OGL-3.0" ? ", Open Government Licence v3.0" : "")}: {OnOneLine} {Where}".TrimEnd(),
        withAddress: false);

    private string OnOneLine =>
        string.Join(' ', Words.Select(part => part.Title is null ? part.Words : $"{part.Title}: {part.Words}")).ReplaceLineEndings(" ").Replace("  ", " ", StringComparison.Ordinal);
}
