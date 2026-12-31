using System.Text.RegularExpressions;

namespace Kerbscope.Core.Rag;

/// <summary>
/// People write "sub-frame", "sub frame" and "subframe". Search and the choice of parts read each of these as one word, in
/// the question and in the passage. Nobody sees the result.
/// </summary>
internal static partial class OneSpelling
{
    [GeneratedRegex(@"\bsub[\s-]*frames?\b", Options)]
    private static partial Regex Subframe();

    [GeneratedRegex(@"\bseat[\s-]*belts?\b", Options)]
    private static partial Regex SeatBelt();

    [GeneratedRegex(@"\blog[\s-]*books?\b", Options)]
    private static partial Regex LogBook();

    [GeneratedRegex(@"\bwrit(?:e|ten)[\s-]*offs?\b", Options)]
    private static partial Regex WriteOff();

    [GeneratedRegex(@"\b(?:rust(?:y|ed|ing|s)?|corro(?:ded|des|ding))\b", Options)]
    private static partial Regex Rust();

    [GeneratedRegex(@"\binsurers\b", Options)]
    private static partial Regex Insurers();

    // Our passage on tyres says "tyre", and only a tyre has a sidewall.
    [GeneratedRegex(@"\bside[\s-]*walls?\b", Options)]
    private static partial Regex Sidewall();

    private const RegexOptions Options = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant;

    public static string Of(string text)
    {
        text = Subframe().Replace(text, "subframe");
        text = SeatBelt().Replace(text, "seatbelt");
        text = LogBook().Replace(text, "logbook");
        text = WriteOff().Replace(text, "writeoff");
        text = Insurers().Replace(text, "insurer");
        text = Rust().Replace(text, "corrosion");
        return Sidewall().Replace(text, "tyre");
    }
}
