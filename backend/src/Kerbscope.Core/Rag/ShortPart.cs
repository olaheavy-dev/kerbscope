using System.Text.RegularExpressions;

namespace Kerbscope.Core.Rag;

/// <summary>
/// One part of a passage in short, plain words (#539). A person approves the words, and the AI never writes or changes
/// them.
/// </summary>
/// <param name="Title">What the part is about. The page shows it when an answer has more than one part.</param>
/// <param name="UseFor">Lower-case words that name the subject of this part.</param>
/// <param name="Words">Null while nobody has approved words for it. The answer then has the full text.</param>
public sealed record ShortPart(string Title, IReadOnlyList<string> UseFor, string? Words)
{
    /// <summary>
    /// Words that say nothing about which part a question is about. Every other word that is no part's own can be a
    /// subject, a damage or a mistake in the spelling that we do not know. So keep out a word that could be any of those,
    /// also "fail": a tread can fail. ShortPartTests tries one mistake in each word of each part.
    /// </summary>
    private static readonly HashSet<string> Everyday =
    [
        .. """
           a an the this that these those there theres is are was were be been am im i ive me my we our you your it its s he she
           they them do does did have has had can could will would should may might must need in on of to for with and or if at by
           from near under how much many what whats which when why who someone somebody any some please tell say says mean means about
           ok okay allowed legal illegal legally law limit minimum least enough low small big large car cars vehicle van mot test
           tester pass passes passed safe dangerous danger drive driving drove road tyre tyres
           side sidewall wall diesel exhaust mm cm m old used
           """.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)
    ];

    /// <summary>
    /// What can happen to any part of a car. Each names a part of ours only beside its thing: "diesel with a missing exhaust"
    /// is not about the filter.
    /// </summary>
    private static readonly HashSet<string> Happenings =
        ["removed", "remove", "removing", "deleted", "delete", "missing", "gutted", "tampered", "taken off", "cut open"];

    /// <summary>
    /// The parts to show, in the order of the file, which has the most dangerous one first. Some of the parts only when
    /// the question names them and nothing that we do not know. Every part otherwise, because too few words can tell a
    /// person that a dangerous car is all right.
    /// </summary>
    public static IReadOnlyList<ShortPart> For(string question, IReadOnlyList<ShortPart> parts) =>
        Named(question, parts) is { Count: > 0 } named ? named : parts;

    /// <summary>The parts that the question names. None when it also has a word that we do not know.</summary>
    public static IReadOnlyList<ShortPart> Named(string question, IReadOnlyList<ShortPart> parts, IReadOnlySet<string>? alsoKnown = null)
    {
        ArgumentNullException.ThrowIfNull(question);
        ArgumentNullException.ThrowIfNull(parts);

        var asked = Spaced(question);
        var named = parts.Where(part => part.UseFor.Any(Says)).ToArray();
        if (named.Any(part => !part.UseFor.Any(word => Says(word) && !Happenings.Contains(word))))
        {
            return [];
        }

        // The longest first, so "cut open" goes before "cut".
        var rest = parts.SelectMany(part => part.UseFor).Select(Spaced).OrderByDescending(word => word.Length)
            .Aggregate(asked, (text, word) => text.Replace(word, " ", StringComparison.Ordinal).Replace(word, " ", StringComparison.Ordinal));
        var knowsAll = rest.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .All(word => Everyday.Contains(word) || alsoKnown?.Contains(word) == true || word.All(char.IsAsciiDigit) || (word.EndsWith("mm", StringComparison.Ordinal) && word[..^2].All(char.IsAsciiDigit)));
        return knowsAll ? named : [];

        bool Says(string word) => asked.Contains(Spaced(word), StringComparison.Ordinal);
    }

    /// <summary>
    /// True when only something like "missing" ties the question to the passage, as in "my diesel is missing", which is an
    /// engine that runs badly.
    /// </summary>
    public static bool IsOnlyAHappening(string question, IReadOnlyList<ShortPart> parts)
    {
        ArgumentNullException.ThrowIfNull(parts);

        var asked = Spaced(question);
        string[] said = [.. parts.SelectMany(part => part.UseFor).Where(word => asked.Contains(Spaced(word), StringComparison.Ordinal))];
        return said.Length > 0 && said.All(Happenings.Contains);
    }

    /// <summary>Whole words only, with a space at each side: "cut" is not in "cute".</summary>
    private static string Spaced(string text) =>
        $" {string.Join(' ', new string([.. OneSpelling.Of(text).ToLowerInvariant().Replace("'", "", StringComparison.Ordinal).Replace("\u2019", "", StringComparison.Ordinal).Select(c => char.IsLetterOrDigit(c) ? c : ' ')]).Split(' ', StringSplitOptions.RemoveEmptyEntries))} ";
}

/// <summary>Words of a passage that an answer shows. Each text can hold a Markdown link.</summary>
/// <param name="Title">Null when nothing else of the passage shows beside it.</param>
public sealed partial record PassageWords(string? Title, string Words)
{
    /// <summary>The approved words for a question. Null when the full text must show, because one of the parts has none.</summary>
    public static IReadOnlyList<PassageWords>? For(string question, IReadOnlyList<ShortPart> parts)
    {
        var shown = ShortPart.For(question, parts);
        return shown.Count == 0 || shown.Any(part => part.Words is null)
            ? null
            : [.. shown.Select(part => new PassageWords(shown.Count > 1 ? part.Title : null, part.Words!))];
    }

    /// <summary>For a reader that shows no Markdown: "name (address)" for each link, or only its name.</summary>
    public static string WithoutMarkdown(string text, bool withAddress = true) =>
        MarkdownLink().Replace(text, withAddress ? "$1 ($2)" : "$1");

    [GeneratedRegex(@"\[([^\]\n]+)\]\((https://[^\s)]+)\)")]
    private static partial Regex MarkdownLink();
}
