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
    /// <summary>
    /// Other families whose recalls may be for this car too. An E-208 is on lines for "208", and an S3 on lines for
    /// "A3". It does not work the other way: a petrol 208 needs no recall of the electric one's battery.
    /// </summary>
    public IReadOnlyList<string> AlsoUnder { get; private init; } = [];

    /// <summary>Names whose first word says too little.</summary>
    private static readonly HashSet<string> TwoWordNames = new(StringComparer.Ordinal)
    {
        "MODEL", "GRAND", "SANTA", "LAND", "HI", "URBAN", "ID", "AMG", "RANGE", "GRANDE", "SPACE", "MACH",
    };

    /// <summary>Words that make another car of the name before them: a Transit Custom is not a Transit.</summary>
    private static readonly HashSet<string> OtherCarWords = new(StringComparer.Ordinal)
    {
        "CUSTOM", "CONNECT", "COURIER", "PICASSO", "AIRCROSS", "CACTUS", "SPACETOURER", "CROSS",
        "ALLSPACE", "EVOQUE", "VELAR", "VERSO", "CITY", "CROSSBACK",
    };

    /// <summary>Words that finish a name of one letter or digit. "3 SPORT" of Mazda is a 3 with a trim.</summary>
    private static readonly HashSet<string> SecondHalves = new(StringComparer.Ordinal)
    {
        "SERIES", "CLASS", "KLASSE", "TYPE", "TRAIL", "PACE", "MAX", "HR", "ROC", "CROSS", "ZERO", "CROSSER", "ELYSEE", "MIEV",
    };

    /// <summary>
    /// Volkswagen's van, by its names and by the numbers that DVSA's file uses. A California is counted here, because
    /// most were built on it. The Multivan has been another car since the T7.
    /// </summary>
    private static readonly HashSet<string> VolkswagenVans = new(StringComparer.Ordinal)
    {
        "TRANSPORTER", "CARAVELLE", "CALIFORNIA", "SHUTTLE", "KOMBI", "T4", "T5", "T6",
    };

    /// <summary>Cars that Seat sold as "CUPRA ATECA", before Cupra was a make.</summary>
    private static readonly HashSet<string> SeatNames = new(StringComparer.Ordinal) { "ATECA", "LEON", "IBIZA", "BORN", "FORMENTOR" };

    private static readonly string[] MiniBodies =
        ["COUNTRYMAN", "CLUBMAN", "PACEMAN", "ACEMAN", "CONVERTIBLE", "ROADSTER", "COUPE"];

    /// <summary>Null when the record names no model.</summary>
    public static CarModelFamily? Of(string make, string model)
    {
        var makeWords = Words(make);
        var words = Words(model);
        if (words.Length == 0 || words is ["UNKNOWN", ..]) return null;

        // "DS 3" is a whole name, so its make stays.
        if (makeWords is [not "DS", ..] && words.Length > 0 && words[0] == makeWords[0]) words = words[1..];

        if (makeWords is ["DS" or "CITROEN", ..])
        {
            // "DS3 C-BACK" and "DS3 CBK" of the MOT records.
            words = Words(string.Join(' ', words).Replace("C BACK", "CROSSBACK", StringComparison.Ordinal)
                .Replace("CBK", "CROSSBACK", StringComparison.Ordinal));
        }

        if (makeWords is ["MINI", ..])
        {
            // The file calls the hatchback "Mini Hatchback", "3 Door Hatch" and "Cooper"; the MOT record "COOPER".
            // R60 is the maker's code for the first Countryman, and F60 for the second. R61 is the Paceman.
            var body = MiniBodies.FirstOrDefault(words.Contains)
                ?? (words.Contains("R60") || words.Contains("F60") ? "COUNTRYMAN" : words.Contains("R61") ? "PACEMAN" : null);
            return new CarModelFamily(body ?? "HATCH", body is null ? "MINI" : $"MINI {body}");
        }

        // The file has lines for "ABARTH" alone. Most are for the 500.
        if (makeWords is ["ABARTH", ..] && (words.Length == 0 || Abarth500().IsMatch(words[0])))
        {
            return new CarModelFamily("500", words.Length == 0 ? "500" : words[0]);
        }

        words = WithoutBrandWords(makeWords, words);
        if (words.Length == 0 || words is ["UNKNOWN", ..]) return null;

        if (makeWords is ["VOLKSWAGEN" or "VW", ..] && (words[0] == "T7" || words.Contains("MULTIVAN")))
        {
            return new CarModelFamily("MULTIVAN", "MULTIVAN") { AlsoUnder = ["TRANSPORTER"] };
        }

        if (makeWords is ["VOLKSWAGEN" or "VW", ..] && VolkswagenVans.Contains(words[0]))
        {
            return new CarModelFamily("TRANSPORTER", words[0]);
        }

        if (makeWords is ["BMW", ..] && BmwNumber().Match(words[0]) is { Success: true } bmw)
        {
            return new CarModelFamily($"{bmw.Groups[1].Value}SERIES", $"{bmw.Groups[1].Value} SERIES");
        }

        // A "Grand" C4 Picasso, Scenic or C-Max is on the plain name's lines. A Grand Cherokee is another car.
        if (makeWords is ["CITROEN" or "RENAULT" or "FORD", ..] && words is ["GRAND", _, ..]) words = words[1..];

        if (makeWords is ["MERCEDES" or "LEXUS", ..])
        {
            // The M-Class has "ML 350" on its boot.
            if (words is ["ML", ..] or ["M", "CLASS", ..] || MlNumber().IsMatch(words[0])) return new CarModelFamily("MCLASS", "M CLASS");
            var badge = LettersThenNumber().Match(string.Concat(words.Take(2)));
            if (badge.Success)
            {
                var letters = badge.Groups[1].Value;
                return letters.Length == 1
                    ? new CarModelFamily($"{letters}CLASS", $"{letters} CLASS")
                    : new CarModelFamily(letters, letters);
            }

            // The MOT records write most of them as only "C" or "E".
            if (makeWords[0] == "MERCEDES" && words[0] is [>= 'A' and <= 'Z' and var letter]
                && words is not [_, "SPRINTER" or "VITO" or "CITAN", ..]) return new CarModelFamily($"{letter}CLASS", $"{letter} CLASS");
        }

        var used = NameLength(makeWords, words);
        var key = string.Concat(words.Take(used));
        var other = words.Skip(used).Where((word, at) => (OtherCarWords.Contains(word) && !IsTrimHere(key, word))
            // The electric E-tron GT, Q8 and A6 share only a name with the other ones.
            || (word == "GT" && at == 0 && key == "ETRON")
            || (word == "TRON" && key is "Q8" or "SQ8" or "RSQ8" or "A6" or "S6")
            // "Plus" ends the names of trims too ("GOLF MATCH PLUS"), and the GR Yaris is not a Yaris "GR SPORT".
            || (word == "PLUS" && at == 0 && key == "GOLF")
            || (word == "GR" && key == "YARIS" && !words.Contains("SPORT"))
            // "Sport" is a trim of most cars, and another car only here.
            || (word == "SPORT" && (key is "RANGEROVER" or "DISCOVERY" or "SHOGUN"))).ToArray();
        var name = string.Join(' ', [AsWritten(model, key), .. other.Select(word => word == "TRON" ? "E-TRON" : word)]);
        return new CarModelFamily(
            string.Join('+', [key, .. other]),
            // "A 3" says too little, and "a Mazda 3" does not.
            key.Length == 1 ? $"{makeWords[0]} {name}" : name)
        {
            AlsoUnder = [.. Wider(makeWords, words, key).Select(wider => string.Join('+', [wider, .. other]))],
        };
    }

    /// <summary>Words that name another car after most names, but only a trim or a body here.</summary>
    private static bool IsTrimHere(string key, string word) =>
        (key, word) is ("DS4", "CROSSBACK") or ("TAYCAN" or "PANDA", "CROSS")
        // Ford's vans are other cars. "SE CONNECT" of Hyundai is a trim.
        || (word == "CONNECT" && key is not ("TRANSIT" or "TOURNEO"));

    /// <summary>Takes away what the record writes before or in the name, such as "MAZDA3" and "CUPRA ATECA".</summary>
    private static string[] WithoutBrandWords(string[] makeWords, string[] words) => (makeWords, words) switch
    {
        // "MG5EV" is DVSA's word for the MG5 EV.
        (["MG", ..], [['M', 'G', var digit, 'E', 'V'], ..]) => [digit.ToString(), .. words[1..]],
        (["MAZDA" or "MG", ..], [var first, ..]) when BrandThenName().Match(first) is { Success: true } name =>
            [name.Groups[1].Value, .. words[1..]],
        // The MOT records shorten long names: "R ROVER SPRT HSE", "RROVER EVOQUE", "R R EVOQUE" and "DISCOVRY SPT".
        (["LAND", ..], ["RROVER" or "RR", .. var rest]) => ["RANGE", "ROVER", .. WithSport(rest)],
        (["LAND", ..], ["R" or "RANGE", "ROVER" or "R", .. var rest]) => ["RANGE", "ROVER", .. WithSport(rest)],
        (["LAND", ..], ["DISCOVERY" or "DISCOVRY", .. var rest]) => ["DISCOVERY", .. WithSport(rest)],
        (["SEAT", ..], ["CUPRA", var next, ..]) when SeatNames.Contains(next) => words[1..],
        (["MERCEDES", ..], ["AMG", not "GT", ..]) => words[1..],
        (["FORD", ..], ["MUSTANG", "MACH", "E", ..]) => words[1..],
        (["TOYOTA", ..], ["GR", "YARIS", ..]) => ["YARIS", "GR", .. words[2..]],
        (["TOYOTA", ..], ["GR", "SUPRA" or "COROLLA", ..]) => words[1..],
        // "X-PRESSION" and the like were trims of the Aygo, years before the Aygo X.
        (["TOYOTA", ..], ["AYGO", "X", "PLAY" or "PRESSION" or "PRESS" or "CITE" or "CLUSIV" or "CLUSIVE" or "TREND" or "WAVE" or "STYLE", ..]) => words,
        (["TOYOTA", ..], ["AYGO", "X", .. var rest]) => ["AYGOX", .. rest],
        // These two are cars of their own, with the name of a bigger one in front.
        (["RENAULT", ..], ["MEGANE", "SCENIC", ..]) => words[1..],
        (["FORD", ..], ["FOCUS", "C", "MAX", ..] or ["FOCUS", "CMAX", ..]) => words[1..],
        (["MITSUBISHI", ..], ["SHOGUN" or "PAJERO", "PININ", ..]) => words[1..],
        (["TOYOTA", ..], ["GR", "86", ..]) => ["GR86", .. words[2..]],
        // "V60 CROSS COUNTRY" and "V60CC" are V60s.
        (["VOLVO", ..], [var first, ..]) when VolvoCrossCountry().Match(first) is { Success: true } volvo =>
            [volvo.Groups[1].Value, .. words[1..]],
        (["VOLVO", ..], [var first, "CROSS", "COUNTRY", .. var rest]) => [first, .. rest],
        (["POLESTAR", ..], [['P', 'S', var digit], ..]) => [digit.ToString(), .. words[1..]],
        (["AUDI", ..], ["TTS" or "TTRS", ..]) => ["TT", .. words[1..]],
        (["AUDI", ..], ["RS" or "S", "E", "TRON", ..]) => words[1..],
        (["KIA", ..], ["PRO", "CEED", ..]) => ["PROCEED", .. words[2..]],
        (["CITROEN", ..], ["C4" or "C5", "X", ..]) => [$"{words[0]}X", .. words[2..]],
        (["CITROEN", ..], ["E", "C4", "X", ..]) => ["C4X", .. words[3..]],
        (["SUZUKI", ..], ["SX4", "S", "CROSS", ..]) => words[1..],
        (["VOLKSWAGEN" or "VW", ..], ["MOVE" or "HIGH" or "TAKE", "UP", ..]) => words[1..],
        // "I7XDRIVE", and a typing mistake in DVSA's file.
        (["BMW", ..], [['I', var digit, 'X', 'D', ..], ..]) => [$"I{digit}", .. words[1..]],
        (["BMW", ..], [_, "SEPIES", ..]) => [words[0], "SERIES", .. words[2..]],
        // DVSA's file spells it in two ways.
        (["ALFA", ..], ["GUILIETTA", .. var rest]) => ["GIULIETTA", .. rest],
        _ => words,
    };

    private static string[] WithSport(string[] rest) => rest is ["SPRT" or "SPT", .. var trim] ? ["SPORT", .. trim] : rest;

    private static IEnumerable<string> Wider(string[] makeWords, string[] words, string key)
    {
        // "E-GOLF", "E-NIRO", "E-C4" and "E-TRANSIT".
        if (words[0] == "E" && key.Length > 1) yield return key[1..];
        if (makeWords is ["PEUGEOT", ..] && ElectricPeugeot().Match(key) is { Success: true } peugeot) yield return peugeot.Groups[1].Value;
        if (makeWords is ["AUDI", ..] && FastAudi().Match(key) is { Success: true } audi)
        {
            yield return (audi.Groups[1].Value.EndsWith('Q') ? "Q" : "A") + audi.Groups[2].Value;
        }

        if (makeWords is ["VOLKSWAGEN" or "VW", ..] && key == "CC") yield return "PASSAT";
        if (key == "GOLF" && words.Contains("SV")) yield return "SPORTSVAN";
        if (key == "C4X") yield return "C4";
        if (makeWords is ["MITSUBISHI", ..] && key == "IMIEV") yield return "I";
        if (makeWords is ["FIAT", ..] && key is "500C" or "500E") yield return "500";
        if (makeWords is ["FIAT", ..] && key == "600E") yield return "600";
        if (makeWords is ["KIA", ..] && key is "XCEED" or "PROCEED") yield return "CEED";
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

        return key == "RANGEROVER" ? "RANGE ROVER" : key;
    }

    private static int NameLength(string[] makeWords, string[] words)
    {
        if (words.Length < 2) return 1;
        var (first, second) = (words[0], words[1]);
        var isOneNameInTwo =
            TwoWordNames.Contains(first)
            // "C CLASS", "3 SERIES", "X TRAIL", "I 10"
            || (first.Length == 1 && (SecondHalves.Contains(second) || char.IsDigit(second[0])))
            // "E GOLF" and "E TRON". Honda has a car that is only "E", and the "E:NY1".
            || (first == "E" && (makeWords is not ["HONDA", ..] || second.StartsWith("NY", StringComparison.Ordinal)))
            // "CX 30" is not a "CX 60".
            || (first is "CX" or "MX" or "BT" && second.All(char.IsDigit))
            // The Ioniq 5 and 6 share only a word with the first Ioniq.
            || (first == "IONIQ" && second.Length == 1 && char.IsDigit(second[0]))
            // "CR V", "HR V", "CH R"
            || (first.Length == 2 && second.Length == 1 && first.All(char.IsLetter))
            // "MX 5", "RAV 4", "DS 3"
            || (first.Length <= 3 && first != "ASX" && first.All(char.IsLetter) && second.Length == 1 && char.IsDigit(second[0]));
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

    /// <summary>"MAZDA3", "MGZS" and "MG5".</summary>
    [GeneratedRegex("^(?:MAZDA|MG)(.+)$")]
    private static partial Regex BrandThenName();

    [GeneratedRegex("^(V[0-9]0)CC$")]
    private static partial Regex VolvoCrossCountry();

    [GeneratedRegex("^E([0-9]{3,4})$")]
    private static partial Regex ElectricPeugeot();

    /// <summary>"S3", "RS3", "SQ5" and "RSQ8".</summary>
    [GeneratedRegex("^(R?SQ?)([1-8])$")]
    private static partial Regex FastAudi();

    [GeneratedRegex("^ML[0-9]{2,3}")]
    private static partial Regex MlNumber();

    [GeneratedRegex("^(?:500C?|595C?|695C?)$")]
    private static partial Regex Abarth500();

    /// <summary>"C220", "A 180", "SLK200", and "CT200H" of Lexus.</summary>
    [GeneratedRegex("^([A-Z]{1,3})[0-9]{2,3}[A-Z]?")]
    private static partial Regex LettersThenNumber();
}
