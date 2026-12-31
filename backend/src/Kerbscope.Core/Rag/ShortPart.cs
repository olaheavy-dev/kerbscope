namespace Kerbscope.Core.Rag;

/// <summary>
/// One part of a passage in short, plain words (#539). A person approves the words, and the AI never writes or changes
/// them.
/// </summary>
/// <param name="Title">What the part is about. Only for the person who edits the file.</param>
/// <param name="UseFor">Lower-case words that show that a question is about this part.</param>
public sealed record ShortPart(string Title, IReadOnlyList<string> UseFor, string Words)
{
    /// <summary>A sentence that is true only until a day, such as a tax rate. It stops by itself.</summary>
    public (DateOnly LastDay, string Words)? Dated { get; init; }

    /// <summary>Official pages to open next, such as a checker.</summary>
    public IReadOnlyList<PassageLink> Links { get; init; } = [];

    /// <summary>The page shows this with the free advice service of each nation.</summary>
    public string? FreeAdvice { get; init; }

    /// <summary>The official page of this part, when it is not the page of the whole file.</summary>
    public string? SourceUrl { get; init; }

    public string WordsOn(DateOnly today) => Dated is { } dated && today <= dated.LastDay ? $"{Words} {dated.Words}" : Words;

    /// <summary>
    /// The part with the most words of the question. The first of those that are equal, so the first of all when the
    /// question names none. Null when the passage has no short words.
    /// </summary>
    public static ShortPart? For(string question, IReadOnlyList<ShortPart> parts)
    {
        ArgumentNullException.ThrowIfNull(question);
        ArgumentNullException.ThrowIfNull(parts);

        // MaxBy keeps the first of the equal ones.
        return parts.MaxBy(part => WordsIn(question, part.UseFor));
    }

    /// <summary>How many of the words are in the question.</summary>
    internal static int WordsIn(string question, IReadOnlyList<string> words)
    {
        var asked = Spaced(question);
        return words.Count(word => asked.Contains(Spaced(word), StringComparison.Ordinal));
    }

    /// <summary>Whole words only, with a space at each side: "cut" is not in "cute".</summary>
    private static string Spaced(string text) =>
        $" {string.Join(' ', new string([.. text.ToLowerInvariant().Select(c => char.IsLetterOrDigit(c) ? c : ' ')]).Split(' ', StringSplitOptions.RemoveEmptyEntries))} ";
}

public sealed record PassageLink(string Name, string Url);
