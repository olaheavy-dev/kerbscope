using System.Text.RegularExpressions;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.Agents.Llm;

internal static class PromptPrivacy
{
    /// <summary>Keeps this request's plate out of the prompt, however it is spaced or punctuated, in any case.</summary>
    public static string RedactRegistration(string? message, string? registrationNumber)
    {
        var plate = JevVerifiers.NormaliseRegistration(registrationNumber ?? string.Empty);
        return plate.Length == 0
            ? message ?? string.Empty
            : Regex.Replace(
                message ?? string.Empty,
                string.Join(@"[^\p{L}\p{N}]*", plate.Select(c => Regex.Escape(c.ToString()))),
                "[registration]",
                RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    }
}
