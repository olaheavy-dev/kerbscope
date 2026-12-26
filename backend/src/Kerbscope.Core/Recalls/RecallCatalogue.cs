using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using Kerbscope.Core.Models;

namespace Kerbscope.Core.Recalls;

/// <summary>
/// DVSA's file of vehicle recalls, kept in memory. It has makes, models and build dates, but no number plates,
/// so it can only say that a recall may apply to a car.
/// </summary>
public sealed partial class RecallCatalogue
{
    private const char Unreadable = '\uFFFD';

    /// <summary>A car can wait this long between the factory and its first number plate.</summary>
    private const int MonthsBeforeFirstPlate = 6;

    private static readonly string[] Columns =
        ["Launch Date", "Recalls Number", "Make", "Concern", "Defect", "Remedy", "Vehicle Numbers", "Model", "Build Start", "Build End"];

    /// <summary>Other names that the file uses for a make, by first word. "SMART FORTWO" is under Mercedes.</summary>
    private static readonly Dictionary<string, string[]> OtherMakes = new(StringComparer.Ordinal)
    {
        ["VOLKSWAGEN"] = ["VW"],
        ["CUPRA"] = ["SEAT"],
        ["DS"] = ["CITROEN"],
        ["SMART"] = ["MERCEDES"],
        ["ALPINE"] = ["RENAULT"],
        ["LEXUS"] = ["TOYOTA"],
        ["ABARTH"] = ["FIAT"],
        ["MINI"] = ["BMW"],
        ["JEEP"] = ["CHRYSLER"],
        ["DODGE"] = ["CHRYSLER"],
    };

    /// <summary>Makes in the file with no car or van. The trucks stay, because the file has vans such as the Master there.</summary>
    private static readonly string[] NotCars = ["MOTORCYCLE", "MOTORRAD"];

    private readonly Dictionary<string, List<Row>> _byMake;

    private RecallCatalogue(Dictionary<string, List<Row>> byMake, DateOnly readOn, int count)
    {
        _byMake = byMake;
        ReadOn = readOn;
        Count = count;
    }

    public DateOnly ReadOn { get; }

    public int Count { get; }

    /// <summary>One line of the file. A recall has a line for each model and each run of build dates.</summary>
    private sealed record Row(
        string Number,
        DateOnly LaunchedOn,
        string Model,
        string Concern,
        string Defect,
        string Remedy,
        int? VehicleCount,
        DateOnly? BuiltFrom,
        DateOnly? BuiltTo);

    /// <exception cref="InvalidDataException">The text is not DVSA's file, so it must not replace a good copy.</exception>
    public static RecallCatalogue Read(TextReader text, DateOnly readOn)
    {
        using var records = ReadCsv(text).GetEnumerator();
        if (!records.MoveNext()) throw new InvalidDataException("The recall file is empty.");
        var header = records.Current.Select(name => name.Trim()).ToList();
        var at = Columns.Select(name => header.FindIndex(h => h.Equals(name, StringComparison.OrdinalIgnoreCase))).ToArray();
        if (at.Contains(-1)) throw new InvalidDataException("The recall file does not have the columns that we know.");

        // The same long text stands on many lines, so each is kept once.
        var texts = new Dictionary<string, string>(StringComparer.Ordinal);
        string Once(string value) => texts.TryGetValue(value, out var kept) ? kept : texts[value] = value;

        var byMake = new Dictionary<string, List<Row>>(StringComparer.Ordinal);
        var count = 0;
        while (records.MoveNext())
        {
            var fields = records.Current;
            string Field(int column) => at[column] < fields.Count ? fields[at[column]].Trim() : string.Empty;

            var number = Field(1);
            var make = Field(2).ToUpperInvariant();
            // "R/" is for vehicles. Tyres, parts, caravans and others have their own letters.
            if (!number.StartsWith("R/", StringComparison.OrdinalIgnoreCase)
                || ReadDate(Field(0)) is not { } launchedOn
                || FirstWord(make) is not { Length: > 0 } makeKey
                || NotCars.Any(kind => make.Contains(kind, StringComparison.Ordinal)))
            {
                continue;
            }

            var from = ReadDate(Field(8));
            var to = ReadDate(Field(9));
            // Some lines end before they start, so their dates say nothing.
            if (from is null || to is null || to < from) (from, to) = (null, null);

            if (!byMake.TryGetValue(makeKey, out var rows)) byMake[makeKey] = rows = [];
            rows.Add(new Row(
                Once(number),
                launchedOn,
                Once(Field(7)),
                Once(Field(3)),
                Once(Field(4)),
                Once(Field(5)),
                int.TryParse(Field(6), NumberStyles.AllowThousands, CultureInfo.InvariantCulture, out var vehicles) && vehicles > 0 ? vehicles : null,
                from,
                to));
            count++;
        }

        if (count == 0) throw new InvalidDataException("The recall file has no vehicle recalls.");
        return new RecallCatalogue(byMake, readOn, count);
    }

    /// <summary>The worst first: "do not drive", then the newest.</summary>
    public ModelRecalls Find(DvlaVehicleRecord vehicle)
    {
        var makeKey = FirstWord(vehicle.Make.ToUpperInvariant());
        var family = CarModelFamily.Of(vehicle.Make, vehicle.Model);
        if (family is null || BuiltBetween(vehicle) is not var (earliest, latest))
        {
            return new ModelRecalls(ModelRecallsStatus.ModelNotFound, ReadOn: ReadOn);
        }

        var sameFamily = new List<Row>();
        foreach (var key in (string[])[makeKey, .. OtherMakes.GetValueOrDefault(makeKey, [])])
        {
            if (!_byMake.TryGetValue(key, out var rows)) continue;
            sameFamily.AddRange(rows.Where(row =>
                // Under another make, the line must name this one: a BMW 3 Series is not a Mini.
                (key == makeKey || key is "VW" or "SEAT" or "CITROEN" || row.Model.Contains(makeKey, StringComparison.OrdinalIgnoreCase))
                && NamesOf(row, vehicle.Make).Any(name => CarModelFamily.Of(vehicle.Make, name) is { } line
                    && (line.Key == family.Key || family.AlsoUnder.Contains(line.Key)))));
        }

        if (sameFamily.Count == 0)
        {
            return new ModelRecalls(ModelRecallsStatus.ModelNotFound, ReadOn: ReadOn);
        }

        var items = sameFamily
            .Where(row => row.BuiltFrom is { } from && row.BuiltTo is { } to
                ? from <= latest && to >= earliest
                // Without build dates, only a recall from before the car was built can be left out.
                : row.LaunchedOn >= earliest)
            .GroupBy(row => row.Number, StringComparer.OrdinalIgnoreCase)
            .Select(ToRecall)
            .OrderByDescending(recall => recall.SaysDoNotDrive)
            .ThenByDescending(recall => recall.LaunchedOn)
            .ThenBy(recall => recall.Number, StringComparer.Ordinal)
            .ToArray();
        return new ModelRecalls(ModelRecallsStatus.Ready, family.Name, ReadOn, items);
    }

    /// <summary>
    /// "FIESTA/FOCUS" is two cars, and "X82 (NV300)" has its name in brackets. A few lines name the car only in
    /// their text: "Citroen C3 C3 Aircross Risk of Brake Bar Welding Breakage".
    /// </summary>
    private static IEnumerable<string> NamesOf(Row row, string make)
    {
        if (row.Model.Length > 0) return row.Model.Split('/', '(', ')').Where(name => name.Any(char.IsLetterOrDigit));
        var words = Version().Replace(row.Concern, string.Empty).Split(' ', 8, StringSplitOptions.RemoveEmptyEntries);
        return words.Length > 2 && FirstWord(make).Equals(words[0], StringComparison.OrdinalIgnoreCase)
            ? words[1..^1].Concat(words[1..^1].Zip(words[2..], (first, second) => $"{first} {second}"))
            : [];
    }

    private static ModelRecall ToRecall(IGrouping<string, Row> lines)
    {
        var first = lines.OrderBy(row => row.BuiltFrom is null).First();
        var counts = lines.Select(row => row.VehicleCount).Distinct().ToArray();
        return new ModelRecall(
            first.Number,
            lines.Min(row => row.LaunchedOn),
            [.. lines.Select(row => row.Model.ToUpperInvariant()).Where(model => model.Length > 0).Distinct().Order(StringComparer.Ordinal)],
            Tidy(first.Defect.Length > 0 ? first.Defect : first.Concern),
            Tidy(first.Remedy),
            counts.Length == 1 ? counts[0] : null,
            lines.Any(row => DoNotDrive().IsMatch(row.Concern) || DoNotDrive().IsMatch(row.Defect) || DoNotDrive().IsMatch(row.Remedy)),
            lines.Any(row => row.BuiltFrom is not null));
    }

    /// <summary>When this car can have been built. Null when DVLA gives no year.</summary>
    private static (DateOnly Earliest, DateOnly Latest)? BuiltBetween(DvlaVehicleRecord vehicle)
    {
        DateOnly? firstPlate = DateOnly.TryParseExact(vehicle.MonthOfFirstRegistration, "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out var month)
            ? month
            : null;
        if (vehicle.YearOfManufacture is not { } year || year is < 1900 or > 9998)
        {
            return firstPlate is { } only ? (only.AddMonths(-MonthsBeforeFirstPlate), only.AddMonths(1).AddDays(-1)) : null;
        }

        var yearStart = new DateOnly(year, 1, 1);
        var yearEnd = new DateOnly(year, 12, 31);
        // An older car that came from another country has its UK plate years after it was built.
        if (firstPlate is { } plate && plate.Year > year) return (yearStart, yearEnd);
        // DVLA often gives the year of the first plate, so the car can be from the end of the year before.
        return firstPlate is { } inYear && inYear.Year == year
            ? (inYear.AddMonths(-MonthsBeforeFirstPlate), inYear.AddMonths(1).AddDays(-1))
            : (yearStart.AddMonths(-MonthsBeforeFirstPlate), yearEnd);
    }

    /// <summary>DVSA's words, with the spaces, unreadable characters and capitals tidied.</summary>
    private static string Tidy(string text)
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

    private static string FirstWord(string text)
    {
        var end = 0;
        while (end < text.Length && char.IsLetterOrDigit(text[end])) end++;
        return text[..end];
    }

    private static DateOnly? ReadDate(string text) =>
        DateOnly.TryParseExact(text, "dd/MM/yyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date) ? date : null;

    /// <summary>CSV as in RFC 4180: a quoted field can hold commas, line breaks and doubled quotes.</summary>
    private static IEnumerable<IReadOnlyList<string>> ReadCsv(TextReader text)
    {
        var fields = new List<string>();
        var field = new StringBuilder();
        var isQuoted = false;
        int next;
        while ((next = text.Read()) != -1)
        {
            var character = (char)next;
            if (isQuoted)
            {
                if (character != '"') field.Append(character);
                else if (text.Peek() == '"') field.Append((char)text.Read());
                else isQuoted = false;
            }
            else if (character == '"')
            {
                isQuoted = true;
            }
            else if (character == ',')
            {
                fields.Add(field.ToString());
                field.Clear();
            }
            else if (character == '\n')
            {
                fields.Add(field.ToString());
                field.Clear();
                if (fields is not [""]) yield return fields;
                fields = [];
            }
            else if (character != '\r')
            {
                field.Append(character);
            }
        }

        if (field.Length > 0 || fields.Count > 0) yield return [.. fields, field.ToString()];
    }

    /// <summary>The ways in which the file tells people to leave the car. "Not used in production" is not one.</summary>
    [GeneratedRegex(
        @"\b(?:do|to|must|should)\s+not\s+drive\b|\bnot\s+(?:to\s+)?be\s+driven\b|\bnot\s+driven\s+until\b|\bstop\s*-?\s*driv(?:e|ing)\b|\bnot\s+to\s+drive\b|\b(?:(?:stop|cease)\s+using|(?:do|to|must|should)\s+not\s+(?:use|operate)|not\s+to\s+use)\s+(?:the|their|your)\s+(?:vehicle|car)s?\b(?!\s+with\b)",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex DoNotDrive();

    /// <summary>The "v2" of "2008v2".</summary>
    [GeneratedRegex(@"(?<=[0-9])v[0-9]\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Version();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();

    [GeneratedRegex(@"[\p{L}\p{N}]+")]
    private static partial Regex Words();

    [GeneratedRegex(@"(?<=[.!?]) ")]
    private static partial Regex SentenceBreak();
}
