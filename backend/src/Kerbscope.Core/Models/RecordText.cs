namespace Kerbscope.Core.Models;

/// <summary>
/// Makes the words of a record safe to show as part of one line (#282). A line break in them would start a line that
/// reads as one of our own checks, and a hidden character can change what a person sees. Every other character stays
/// as it is.
/// </summary>
public static class RecordText
{
    /// <summary>
    /// Turns line breaks and other control characters into spaces, takes out zero width and direction-changing
    /// characters, and trims the ends.
    /// </summary>
    public static string Clean(string? text) => string.Concat((text ?? string.Empty)
            .ReplaceLineEndings(" ")
            .Where(c => !IsHidden(c))
            .Select(c => char.IsControl(c) ? ' ' : c))
        .Trim();

    private static bool IsHidden(char c) => c is
        '\u061C' or
        (>= '\u200B' and <= '\u200F') or
        (>= '\u202A' and <= '\u202E') or
        '\u2060' or
        (>= '\u2066' and <= '\u2069') or
        '\uFEFF';
}
