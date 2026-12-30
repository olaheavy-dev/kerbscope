using System.Buffers;
using System.Globalization;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;

namespace Kerbscope.Agents.Llm;

/// <summary>
/// A text as a person reads it, for finding a plate however its letters are written: full width, with accents, with
/// hidden characters inside, or encoded for a web address, HTML or JSON. It is only for searching: each character
/// remembers its place in the text that was typed, which stays as it is.
/// </summary>
internal sealed partial class PlainLetters
{
    private readonly StringBuilder _plain = new();
    private readonly List<(int Start, int End)> _places = [];

    public PlainLetters(string text)
    {
        for (var position = 0; position < text.Length;)
        {
            var (read, length) = ReadAt(text, position);
            foreach (var rune in Decomposed(read).EnumerateRunes())
            {
                if (IsInvisible(rune))
                {
                    if (_places.Count > 0)
                    {
                        // An accent belongs to the letter before it.
                        _places[^1] = (_places[^1].Start, position + length);
                    }

                    continue;
                }

                _plain.Append(rune);
                for (var i = 0; i < rune.Utf16SequenceLength; i++)
                {
                    _places.Add((position, position + length));
                }
            }

            position += length;
        }

        Text = _plain.ToString();
    }

    public string Text { get; }

    /// <summary>Where a part of <see cref="Text"/> stands in the text that was typed.</summary>
    public (int Start, int End) PlaceOf(Match match) =>
        (_places[match.Index].Start, _places[match.Index + match.Length - 1].End);

    private static (string Read, int Length) ReadAt(string text, int position)
    {
        if (text[position] is '%' or '&' or '\\')
        {
            var encoded = Encoded().Match(text, position);
            if (encoded.Groups["byte"].Success)
            {
                return ReadPercent(encoded);
            }

            if (encoded.Groups["unit"].Success)
            {
                return (((char)int.Parse(encoded.Groups["unit"].Value, NumberStyles.HexNumber, CultureInfo.InvariantCulture)).ToString(), encoded.Length);
            }

            if (encoded.Success)
            {
                return (WebUtility.HtmlDecode(encoded.Value), encoded.Length);
            }
        }

        Rune.DecodeFromUtf16(text.AsSpan(position), out var rune, out var length);
        return (rune.ToString(), length);
    }

    /// <summary>One character can take up to four of "%C2". "20%" and "50%ab" are not one, and stay as they are.</summary>
    private static (string Read, int Length) ReadPercent(Match encoded)
    {
        var bytes = encoded.Groups["byte"].Captures.Select(b => Convert.FromHexString(b.Value)[0]).ToArray();
        if (Rune.DecodeFromUtf8(bytes, out var rune, out var used) != OperationStatus.Done)
        {
            return ("%", 1);
        }

        var last = encoded.Groups["byte"].Captures[used - 1];
        return (rune.ToString(), last.Index + last.Length - encoded.Index);
    }

    /// <summary>"Ｌ", "𝐋", "Ⓛ" and "Ĺ" all start with a plain "L" once they are taken apart.</summary>
    private static string Decomposed(string read)
    {
        // Half of a letter pair cannot be taken apart, and it is part of no plate.
        return read.Any(char.IsSurrogate) && !Rune.TryGetRuneAt(read, 0, out _) ? "\uFFFD" : read.Normalize(NormalizationForm.FormKD);
    }

    private static bool IsInvisible(Rune rune) => Rune.GetUnicodeCategory(rune) is
        UnicodeCategory.Format or UnicodeCategory.NonSpacingMark or UnicodeCategory.EnclosingMark;

    /// <summary>"%20", "%2520" (encoded twice), "\u0020", "&amp;#32;" and "&amp;nbsp;".</summary>
    [GeneratedRegex(@"\G(?:(?:%(?:25)*(?<byte>[0-9A-F]{2})){1,4}|\\u(?<unit>[0-9A-F]{4})|&(?:#\d{1,7}|#x[0-9A-F]{1,6}|[a-z]{2,8});)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Encoded();
}
