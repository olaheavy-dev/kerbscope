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

        return OlderPlate().Replace(CurrentPlate().Replace(text, Replacement), Replacement);
    }

    /// <summary>"AB12 CDE". A place and a word, such as "SW19 for", also goes, which does not change the topic.</summary>
    [GeneratedRegex(@"\b[A-Z]{2}[0-9]{2}[\s-]*[A-Z]{3}\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex CurrentPlate();

    /// <summary>
    /// "AB 12 CDE", "A123 BCD", "ABC 123D" and, from Northern Ireland, "ABZ 1234". Only in capitals and not after a make
    /// or an engine name, because "is 45 mpg", "E10 car" and "BMW 320D" are part of the question.
    /// </summary>
    [GeneratedRegex(
        @"\b(?!(?:BMW|CDI|GTI|KIA|MOT|RIO|TDI|TSI|VIN|ZOE)\b)(?:[A-Z]{2}[\s-]+[0-9]{2}[\s-]*[A-Z]{3}|[A-Z][0-9]{1,3}[\s-]*[A-Z]{3}|[A-Z]{3}[\s-]*[0-9]{1,3}[A-Z]|(?=[A-Z]*[IZ])[A-Z]{2,3}[\s-]*[0-9]{1,4})\b",
        RegexOptions.CultureInvariant)]
    private static partial Regex OlderPlate();
}
