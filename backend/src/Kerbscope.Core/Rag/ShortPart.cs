namespace Kerbscope.Core.Rag;

/// <summary>
/// One part of a passage in short, plain words (#539). A person approves the words, and the AI never writes or changes
/// them.
/// </summary>
/// <param name="Title">What the part is about. Only for the person who edits the file.</param>
/// <param name="UseFor">Lower-case words that show that a question is about this part.</param>
public sealed record ShortPart(string Title, IReadOnlyList<string> UseFor, string Words)
{
    /// <summary>
    /// The part with the most words of the question. The first of those that are equal, so the first of all when the
    /// question names none. Null when the passage has no short words.
    /// </summary>
    public static ShortPart? For(string question, IReadOnlyList<ShortPart> parts)
    {
        ArgumentNullException.ThrowIfNull(question);
        ArgumentNullException.ThrowIfNull(parts);

        var asked = Spaced(question);
        // MaxBy keeps the first of the equal ones.
        return parts.MaxBy(part => part.UseFor.Count(word => asked.Contains(Spaced(word), StringComparison.Ordinal)));
    }

    /// <summary>Whole words only, with a space at each side: "cut" is not in "cute".</summary>
    private static string Spaced(string text) =>
        $" {string.Join(' ', new string([.. text.ToLowerInvariant().Select(c => char.IsLetterOrDigit(c) ? c : ' ')]).Split(' ', StringSplitOptions.RemoveEmptyEntries))} ";
}
