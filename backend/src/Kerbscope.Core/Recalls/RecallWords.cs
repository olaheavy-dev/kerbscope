using System.Text.RegularExpressions;

namespace Kerbscope.Core.Recalls;

/// <summary>Tidies DVSA's words for people and for the search. It changes no meaning.</summary>
internal static partial class RecallWords
{
    private const char Unreadable = '\uFFFD';

    /// <summary>DVSA's words, with the spaces, unreadable characters and capitals tidied.</summary>
    public static string Tidy(string text)
    {
        var plain = Spaces().Replace(text.Replace(Unreadable, ' '), " ").Trim();
        plain = string.Join(' ', SentenceBreak().Split(plain).Select(WithoutCapitals));
        if (plain.Length > 0) plain = char.ToUpperInvariant(plain[0]) + plain[1..];
        return plain.Length > 0 && char.IsLetterOrDigit(plain[^1]) ? $"{plain}." : plain;
    }

    /// <summary>One sentence can be in capitals and the next one not.</summary>
    private static string WithoutCapitals(string sentence)
    {
        var letters = sentence.Count(char.IsLetter);
        if (!sentence.Contains(' ', StringComparison.Ordinal) || sentence.Count(char.IsUpper) <= letters * 0.7) return sentence;
        var lower = Words().Replace(sentence, word => Initials.Contains(word.Value) || word.Value.Any(char.IsDigit)
            ? word.Value
            : word.Value.ToLowerInvariant());
        return char.ToUpperInvariant(lower[0]) + lower[1..];
    }

    /// <summary>Initials that stay in capitals when a whole text is in capitals.</summary>
    private static readonly HashSet<string> Initials = new(StringComparer.Ordinal)
    {
        "ABS", "AC", "AEB", "CO2", "DC", "DPF", "DSG", "ECE", "ECU", "EGR", "EPB", "ESC", "ESP", "EV", "HV", "ISOFIX", "LED", "LPG",
        "PCM", "PHEV", "SRS", "TAKATA", "UK", "USB", "VIN",
    };

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();

    [GeneratedRegex(@"[\p{L}\p{N}]+")]
    private static partial Regex Words();

    [GeneratedRegex(@"(?<=[.!?]) ")]
    private static partial Regex SentenceBreak();
}
