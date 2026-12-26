using System.Text.RegularExpressions;

namespace Kerbscope.Core.Recalls;

/// <summary>
/// The family of a car, such as "GOLF" for "GOLF LIFE". The MOT records and DVSA's recall file write the same car
/// in different ways ("CR-V" and "CRV HYBRID", "320D" and "3 SERIES SALOON"), so both are brought to one key.
/// </summary>
/// <param name="Key">Equal for two names of the same family.</param>
/// <param name="Name">The family in the words of the record, for people to read.</param>
public sealed partial record CarModelFamily(string Key, string Name)
{
    /// <summary>Names whose first word says too little.</summary>
    private static readonly HashSet<string> TwoWordNames = new(StringComparer.Ordinal)
    {
        "MODEL", "GRAND", "SANTA", "LAND", "HI", "URBAN", "ID", "AMG", "RANGE", "GRANDE", "SPACE",
    };

    /// <summary>Words that make another car of the name before them: a Transit Custom is not a Transit.</summary>
    private static readonly HashSet<string> OtherCarWords = new(StringComparer.Ordinal)
    {
        "CUSTOM", "CONNECT", "COURIER", "PICASSO", "AIRCROSS", "CACTUS", "SPACETOURER", "PLUS", "CROSS",
        "ALLSPACE", "EVOQUE", "VELAR", "VERSO", "CITY", "CROSSBACK",
    };

    private static readonly string[] MiniBodies =
        ["COUNTRYMAN", "CLUBMAN", "PACEMAN", "ACEMAN", "CONVERTIBLE", "ROADSTER", "COUPE"];

    /// <summary>Null when the record names no model.</summary>
    public static CarModelFamily? Of(string make, string model)
    {
        var makeWords = Words(make);
        var words = Words(model);
        // "DS 3" is a whole name, so its make stays.
        if (makeWords is [not "DS", ..] && words.Length > 0 && words[0] == makeWords[0]) words = words[1..];

        if (makeWords is ["MINI", ..])
        {
            // The file calls the hatchback "Mini Hatchback", "3 Door Hatch" and "Cooper"; the MOT record "COOPER".
            var body = MiniBodies.FirstOrDefault(words.Contains);
            return new CarModelFamily(body ?? "HATCH", body is null ? "MINI" : $"MINI {body}");
        }

        if (words.Length == 0 || words is ["UNKNOWN", ..]) return null;

        if (makeWords is ["BMW", ..] && BmwNumber().Match(words[0]) is { Success: true } bmw)
        {
            return new CarModelFamily($"{bmw.Groups[1].Value}SERIES", $"{bmw.Groups[1].Value} SERIES");
        }

        // A "Grand" C4 Picasso or Scenic is on the plain name's lines. A Grand Cherokee is another car.
        if (makeWords is ["CITROEN" or "RENAULT", ..] && words is ["GRAND", _, ..]) words = words[1..];

        if (makeWords is ["MERCEDES" or "LEXUS", ..])
        {
            var badge = LettersThenNumber().Match(string.Concat(words.Take(2)));
            if (badge.Success)
            {
                var letters = badge.Groups[1].Value;
                return letters.Length == 1
                    ? new CarModelFamily($"{letters}CLASS", $"{letters} CLASS")
                    : new CarModelFamily(letters, letters);
            }
        }

        var used = NameLength(words);
        var key = string.Concat(words.Take(used));
        var other = words.Skip(used).Where(word => OtherCarWords.Contains(word)
            // "Sport" is a trim of most cars, and another car only here.
            || (word == "SPORT" && (key is "RANGEROVER" or "DISCOVERY"))).ToArray();
        return new CarModelFamily(
            string.Join('+', [key, .. other]),
            string.Join(' ', [AsWritten(model, key), .. other]));
    }

    /// <summary>The start of the model as the record writes it, so "CR-V" keeps its hyphen.</summary>
    private static string AsWritten(string model, string key)
    {
        for (var start = 0; start < model.Length; start++)
        {
            var (at, end) = (0, start);
            while (end < model.Length && at < key.Length)
            {
                var letter = char.ToUpperInvariant(model[end++]);
                if (letter == key[at]) at++;
                else if (char.IsLetterOrDigit(letter)) break;
            }

            if (at == key.Length && char.IsLetterOrDigit(model[start])) return model[start..end];
        }

        return key;
    }

    private static int NameLength(string[] words)
    {
        if (words.Length < 2) return 1;
        var (first, second) = (words[0], words[1]);
        var isOneNameInTwo =
            TwoWordNames.Contains(first)
            // "C CLASS", "3 SERIES", "X TRAIL", "F TYPE"
            || first.Length == 1
            // "CR V", "HR V", "CH R"
            || (first.Length == 2 && second.Length == 1 && first.All(char.IsLetter))
            // "MX 5", "RAV 4", "DS 3"
            || (first.Length <= 3 && first.All(char.IsLetter) && second.Length == 1 && char.IsDigit(second[0]));
        return isOneNameInTwo ? 2 : 1;
    }

    private static string[] Words(string text) =>
        NotLetterOrDigit().Replace(Apostrophe().Replace(text.ToUpperInvariant(), string.Empty), " ")
            .Split(' ', StringSplitOptions.RemoveEmptyEntries);

    [GeneratedRegex("['`’]")]
    private static partial Regex Apostrophe();

    [GeneratedRegex("[^A-Z0-9]+")]
    private static partial Regex NotLetterOrDigit();

    /// <summary>"320D" and "M340I" are both a 3 Series. An "M3" has its own name in the file.</summary>
    [GeneratedRegex("^M?([1-8])[0-9]{2}[A-Z]{0,3}$")]
    private static partial Regex BmwNumber();

    /// <summary>"C220", "A 180", "SLK200", and "CT200H" of Lexus.</summary>
    [GeneratedRegex("^([A-Z]{1,3})[0-9]{2,3}[A-Z]?")]
    private static partial Regex LettersThenNumber();
}
