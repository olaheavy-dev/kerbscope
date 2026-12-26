using System.Text;
using System.Text.RegularExpressions;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.Agents.Llm;

/// <summary>
/// Keeps number plates out of the prompt: this request's own, however it is spaced or punctuated, and
/// most other text that looks like one. A person can name a second car, and a tester can type a plate.
/// </summary>
internal static partial class PromptPrivacy
{
    private const string Replacement = "[registration]";

    /// <summary>The start and the end of a plate. An underscore does not count as part of a word here.</summary>
    private const string Start = @"(?<![\p{L}\p{N}])";
    private const string End = @"(?![\p{L}\p{N}])";
    private const string Gap = @"[\s\-\u2010-\u2015./_]*";

    /// <summary>
    /// Words with the shape of an older plate's letters, as in "is 45 mpg", "e10 car" and "in 2019". They are
    /// kept only next to a gap and not in capitals, where the letters are nearly always a plate. When a word
    /// is missing here, the AI does not see it, and it may choose a less useful fact.
    /// </summary>
    private static readonly HashSet<string> CommonWords = new(StringComparer.OrdinalIgnoreCase)
    {
        "am", "an", "as", "at", "be", "by", "do", "ev", "go", "he", "hi", "if", "ii", "in", "is", "it", "me", "mi",
        "my", "no", "of", "on", "or", "so", "to", "uk", "up", "us", "we",
        "add", "age", "ago", "all", "and", "any", "are", "ask", "bad", "big", "bit", "but", "buy", "cam", "can",
        "car", "cyl", "did", "diy", "due", "end", "eng", "far", "fee", "few", "fit", "fix", "for", "fun", "gap", "gas", "get", "got",
        "had", "has", "her", "him", "his", "hit", "hot", "how", "ice", "its", "job", "key", "law", "led", "let",
        "log", "lot", "low", "man", "max", "may", "met", "mid", "nav", "new", "nor", "not", "now", "off", "oil",
        "old", "one", "our", "out", "own", "pad", "pay", "per", "put", "ran", "red", "reg", "rev", "run", "saw", "say",
        "see", "set", "she", "six", "tax", "ten", "the", "too", "top", "try", "two", "use", "van", "via", "was",
        "way", "who", "why", "win", "yes", "yet", "you",
        "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
        "day", "ltr", "mil", "min", "mls", "mth", "pct", "ron", "sec", "spd", "str", "yrs"
    };

    /// <summary>Makes, engines, car parts and money terms. People write these in capitals and without a gap too.</summary>
    private static readonly HashSet<string> CarTerms = new(StringComparer.OrdinalIgnoreCase)
    {
        "abs", "amg", "awd", "bhp", "bmw", "cca", "cdi", "cgi", "cra", "dci", "dct", "dpf", "dsg", "ecu", "egr", "fca", "fsi", "gsi", "gti",
        "hdi", "hpi", "kia", "kwh", "mot", "mpg", "mph", "pcp", "psi", "rac", "rio", "rpm", "rwd", "sri", "suv", "sxi", "tdi",
        "tsi", "vat", "vin", "vti", "vtr", "vxi", "zoe"
    };

    public static string RedactRegistration(string? message, string? registrationNumber)
    {
        var text = message ?? string.Empty;
        var found = Find(CurrentPlate(), text)
            .Concat(OwnPlate(text, registrationNumber) ?? Enumerable.Empty<Match>())
            .Concat(new[] { SpacedPlate(), PrefixPlate(), SuffixPlate(), NorthernIrishPlate() }
                .SelectMany(shape => Find(shape, text))
                .Where(match => !IsOrdinary(match)))
            .OrderBy(match => match.Index);

        // Every shape is looked for in the original text, so hiding one plate never leaves half of the next.
        var hidden = new StringBuilder();
        var position = 0;
        foreach (var match in found)
        {
            var end = match.Index + match.Length;
            if (match.Index >= position)
            {
                hidden.Append(text, position, match.Index - position).Append(Replacement);
            }

            position = Math.Max(position, end);
        }

        return hidden.Append(text, position, text.Length - position).ToString();
    }

    private static MatchCollection? OwnPlate(string text, string? registrationNumber)
    {
        var plate = JevVerifiers.NormaliseRegistration(registrationNumber ?? string.Empty);
        if (plate.Length == 0)
        {
            return null;
        }

        var letters = string.Join(@"[^\p{L}\p{N}]*", plate.Select(c => Regex.Escape(c.ToString())));
        // "S1" is also inside "brake pads 1.5mm", so a very short plate has to stand alone.
        var pattern = plate.Length <= 3 ? Start + letters + End : letters;
        return Regex.Matches(text, pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    }

    /// <summary>Every match, also one that starts inside another: "x5 abz 1234" has two.</summary>
    private static IEnumerable<Match> Find(Regex shape, string text)
    {
        for (var match = shape.Match(text); match.Success; match = shape.Match(text, match.Index + 1))
        {
            yield return match;
        }
    }

    /// <summary>Two words around two figures both have to be ordinary, because "my 12 bcd" can be a plate.</summary>
    private static bool IsOrdinary(Match match)
    {
        if (ModelName().IsMatch(match.Value))
        {
            return true;
        }

        var isCapitals = !match.Value.Any(char.IsLower);
        var hasGap = !match.Value.All(char.IsLetterOrDigit);
        return match.Groups["word"].Captures.All(word =>
            CarTerms.Contains(word.Value) || (hasGap && !isCapitals && CommonWords.Contains(word.Value)));
    }

    /// <summary>"AB12 CDE". A place and a word, such as "SW19 for", also goes, which does not change the topic.</summary>
    [GeneratedRegex(Start + "[A-Z]{2}[0-9]{2}" + Gap + "[A-Z]{3}" + End, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex CurrentPlate();

    /// <summary>"AB 12 CDE".</summary>
    [GeneratedRegex(Start + "(?<word>[A-Z]{2})" + Gap + "[0-9]{2}" + Gap + "(?<word>[A-Z]{3})" + End, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex SpacedPlate();

    /// <summary>"A123 BCD", from 1983 to 2001.</summary>
    [GeneratedRegex(Start + "[A-Z]" + Gap + "[0-9]{1,3}" + Gap + "(?<word>[A-Z]{3})" + End, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex PrefixPlate();

    /// <summary>"ABC 123D", from 1963 to 1983.</summary>
    [GeneratedRegex(Start + "(?<word>[A-Z]{3})" + Gap + "[0-9]{1,3}" + Gap + "[A-Z]" + End, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex SuffixPlate();

    /// <summary>"ABZ 1234". These have an I or a Z.</summary>
    [GeneratedRegex(Start + "(?=[A-Z]*[IZ])(?<word>[A-Z]{2,3})" + Gap + "[0-9]{1,4}" + End, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex NorthernIrishPlate();

    /// <summary>Models with the shape of a Northern Irish plate: "ID.3", "iX35", "iQ" and "ZS 2019".</summary>
    [GeneratedRegex(@"^(?:ID[\s.]?[3-7]|IX\s?(?:[1-3]|20|35|55)|IQ\s?[1-9]|ZS\s20[12][0-9])$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ModelName();
}
