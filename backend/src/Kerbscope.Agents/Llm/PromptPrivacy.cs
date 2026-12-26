using System.Text.RegularExpressions;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.Agents.Llm;

internal static partial class PromptPrivacy
{
    private const string Replacement = "[registration]";

    /// <summary>
    /// Keeps number plates out of the prompt: this request's own, however it is spaced or punctuated, and
    /// any other text that looks like one. A person can name a second car in the question.
    /// </summary>
    public static string RedactRegistration(string? message, string? registrationNumber)
    {
        var text = message ?? string.Empty;
        var plate = JevVerifiers.NormaliseRegistration(registrationNumber ?? string.Empty);
        if (plate.Length > 0)
        {
            text = Regex.Replace(
                text,
                string.Join(@"[^\p{L}\p{N}]*", plate.Select(c => Regex.Escape(c.ToString()))),
                Replacement,
                RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        }

        text = OlderPlate().Replace(CurrentPlate().Replace(text, Replacement), Replacement);
        return OlderPlateInAnyCase().Replace(text, match => IsCommon(match) ? match.Value : Replacement);
    }

    /// <summary>
    /// "is 45 mpg", "E10 car" and "in 2019" have the shape of an older plate, but their letters are words.
    /// A word that is missing here hides a few harmless letters from the AI. The question still makes sense.
    /// </summary>
    private static readonly HashSet<string> CommonWords = new(StringComparer.OrdinalIgnoreCase)
    {
        // Two letters
        "am", "an", "as", "at", "be", "by", "do", "go", "he", "hi", "if", "in", "is", "it", "me", "my", "no", "of",
        "on", "or", "so", "to", "up", "us", "we",
        // Three letters
        "add", "age", "ago", "all", "and", "any", "are", "ask", "bad", "big", "bit", "but", "buy", "can", "car",
        "did", "due", "end", "far", "fee", "few", "fit", "fix", "for", "fun", "gas", "get", "got", "had", "has",
        "her", "him", "his", "hit", "hot", "how", "its", "job", "key", "law", "led", "let", "log", "lot", "low",
        "man", "may", "met", "mid", "new", "nor", "not", "now", "off", "oil", "old", "one", "our", "out", "own",
        "pay", "per", "put", "ran", "red", "rev", "run", "saw", "say", "see", "set", "she", "six", "tax", "ten",
        "the", "too", "top", "try", "two", "use", "van", "via", "was", "way", "who", "why", "win", "yes", "yet",
        "you",
        // Months, units, makes, models and engines
        "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
        "bhp", "day", "kwh", "mil", "min", "mph", "mpg", "psi", "rpm", "sec",
        "amg", "bmw", "cdi", "dci", "gsi", "gti", "hdi", "kia", "mot", "reg", "rio", "tdi", "tsi", "vin", "vti",
        "vxi", "zoe"
    };

    /// <summary>Two words around two figures have to be common both, because "my 12 bcd" can be a plate.</summary>
    private static bool IsCommon(Match match) =>
        match.Groups["word"].Captures.All(word => CommonWords.Contains(word.Value));

    /// <summary>"AB12 CDE". A place and a word, such as "SW19 for", also goes, which does not change the topic.</summary>
    [GeneratedRegex(@"\b[A-Z]{2}[0-9]{2}[\s-]*[A-Z]{3}\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex CurrentPlate();

    /// <summary>
    /// "AB 12 CDE", "A123 BCD", "ABC 123D" and, from Northern Ireland, "ABZ 1234". Only in capitals and not after a make
    /// or an engine name. In capitals the letters are nearly always a plate, so common words go too.
    /// </summary>
    [GeneratedRegex(
        @"\b(?!(?:BMW|CDI|GTI|KIA|MOT|RIO|TDI|TSI|VIN|ZOE)\b)(?:[A-Z]{2}[\s-]+[0-9]{2}[\s-]*[A-Z]{3}|[A-Z][0-9]{1,3}[\s-]*[A-Z]{3}|[A-Z]{3}[\s-]*[0-9]{1,3}[A-Z]|(?=[A-Z]*[IZ])[A-Z]{2,3}[\s-]*[0-9]{1,4})\b",
        RegexOptions.CultureInvariant)]
    private static partial Regex OlderPlate();

    /// <summary>The same shapes in small letters or mixed ones. <see cref="CommonWords"/> says which to keep.</summary>
    [GeneratedRegex(
        @"\b(?:(?<word>[A-Z]{2})[\s-]+[0-9]{2}[\s-]*(?<word>[A-Z]{3})|[A-Z][0-9]{1,3}[\s-]*(?<word>[A-Z]{3})|(?<word>[A-Z]{3})[\s-]*[0-9]{1,3}[A-Z]|(?=[A-Z]*[IZ])(?<word>[A-Z]{2,3})[\s-]*[0-9]{1,4})\b",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex OlderPlateInAnyCase();
}
