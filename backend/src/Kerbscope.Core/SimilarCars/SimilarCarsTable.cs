using System.Globalization;
using Kerbscope.Core.Models;
using Kerbscope.Core.Recalls;

namespace Kerbscope.Core.SimilarCars;

/// <summary>
/// DVSA's open MOT results of one year, counted by make, model family and age. tools/similar-cars.cs makes the file,
/// with the same keys and the same way to work out an age, so a car is always compared with its own kind.
/// </summary>
public sealed class SimilarCarsTable
{
    /// <summary>
    /// The owner's choice (#132): with 500 tests, a failure rate is off by up to about 4 points either way. The file
    /// has no smaller group.
    /// </summary>
    public const int FewestTests = 500;

    /// <summary>The make and the family of the rows for all cars of one age.</summary>
    public const string AllCars = "*";

    /// <summary>
    /// The youngest age in the chart by age. The first MOT is due at three, and many people have it done in the weeks
    /// before, when the car is still two.
    /// </summary>
    private const int YoungestInChart = 2;

    private const int OldestInChart = 20;

    /// <summary>DVLA gives this day to a car whose first use it does not know.</summary>
    public static readonly DateOnly UnknownDay = new(1971, 1, 1);

    /// <summary>
    /// The parts, in short words. The page has the words for people. They are DVSA's groups of faults, but the exhaust
    /// system and the drive shafts are apart from "body", where DVSA puts them.
    /// </summary>
    public static readonly string[] Parts =
        ["brakes", "tyres", "suspension", "lights", "view", "leaks", "shafts", "body", "steering", "belts", "wheels"];

    public static readonly string[] Columns = ["make", "family", "age", "tests", "failed", "milesLow", "milesHigh", .. Parts];

    private readonly Dictionary<(string Make, string Family, int Age), Row> _rows;

    private SimilarCarsTable(Dictionary<(string, string, int), Row> rows, int year) => (_rows, Year) = (rows, year);

    public int Year { get; }

    public int Count => _rows.Count;

    private sealed record Row(int Tests, int Failed, int MilesLow, int MilesHigh, int[] ByPart);

    /// <exception cref="InvalidDataException">The file is not whole.</exception>
    public static SimilarCarsTable Read(TextReader text, int year)
    {
        if (text.ReadLine() != string.Join(',', Columns)) throw new InvalidDataException("The similar cars file has other columns.");
        var rows = new Dictionary<(string, string, int), Row>();
        // The same few hundred makes and families stand on thousands of lines.
        var names = new Dictionary<string, string>(StringComparer.Ordinal);
        string Once(string value) => names.TryGetValue(value, out var kept) ? kept : names[value] = value;
        while (text.ReadLine() is { Length: > 0 } line)
        {
            var fields = line.Split(',');
            if (fields.Length != Columns.Length) throw new InvalidDataException($"A line of the similar cars file is not whole: {line}");
            var numbers = Array.ConvertAll(fields[2..], field => int.Parse(field, NumberStyles.None, CultureInfo.InvariantCulture));
            rows.Add((Once(fields[0]), Once(fields[1]), numbers[0]), new Row(numbers[1], numbers[2], numbers[3], numbers[4], numbers[5..]));
        }

        return rows.Count > 0 ? new SimilarCarsTable(rows, year) : throw new InvalidDataException("The similar cars file is empty.");
    }

    /// <summary>Null when the record names no model.</summary>
    public static (string Make, string Family)? KeyOf(string make, string model)
    {
        var words = make.ToUpperInvariant();
        var end = 0;
        while (end < words.Length && char.IsLetterOrDigit(words[end])) end++;
        // "UNCLASSIFIED" is DVSA's word for a car that is not in its list of models.
        return end > 0 && !model.Trim().Equals("UNCLASSIFIED", StringComparison.OrdinalIgnoreCase)
            && CarModelFamily.Of(make, model) is { Key: var family }
            ? (words[..end], family)
            : null;
    }

    /// <summary>Whole years. A car first used on 29 February has its birthday on 1 March of a common year.</summary>
    public static int AgeOn(DateOnly day, DateOnly firstUsed) =>
        day.Year - firstUsed.Year - ((day.Month, day.Day).CompareTo((firstUsed.Month, firstUsed.Day)) < 0 ? 1 : 0);

    public SimilarCarsResult Find(DvlaVehicleRecord vehicle, DvsaMotProfile? profile)
    {
        if (profile is null) return new SimilarCarsResult(SimilarCarsStatus.NotRead);
        if (profile.Tests is not [.., var latest]) return new SimilarCarsResult(SimilarCarsStatus.NoMot);
        if (profile.FirstUsed is not { } firstUsed || firstUsed == UnknownDay || firstUsed > latest.CompletedDate)
        {
            return new SimilarCarsResult(SimilarCarsStatus.AgeNotKnown);
        }

        var age = AgeOn(latest.CompletedDate, firstUsed);
        // The figures use DVSA's names, so DVSA's own record of this car fits them best.
        var (makeName, modelName) = profile is { Make.Length: > 0, Model.Length: > 0 }
            ? (profile.Make, profile.Model)
            : (vehicle.Make, vehicle.Model);
        if (KeyOf(makeName, modelName) is not var (make, family))
        {
            return new SimilarCarsResult(SimilarCarsStatus.ModelNotKnown, Age: age, Year: Year);
        }

        if (!_rows.TryGetValue((make, family, age), out var own)
            || !_rows.TryGetValue((AllCars, AllCars, age), out var all))
        {
            return new SimilarCarsResult(SimilarCarsStatus.TooFewTests, Age: age, Year: Year);
        }

        var byAge = new List<FailedAtAge>();
        for (var one = Math.Min(YoungestInChart, age); one <= Math.Max(OldestInChart, age); one++)
        {
            if (_rows.TryGetValue((make, family, one), out var like) && _rows.TryGetValue((AllCars, AllCars, one), out var every))
            {
                byAge.Add(new FailedAtAge(one, like.Tests, like.Failed, every.Tests, every.Failed));
            }
        }

        return new SimilarCarsResult(
            SimilarCarsStatus.Ready,
            // The records write some names in small letters, and the page expects capitals.
            CarModelFamily.Of(makeName, modelName)!.Name.ToUpperInvariant(),
            age,
            Year,
            own.Tests,
            own.Failed,
            all.Tests,
            all.Failed,
            own.MilesLow,
            own.MilesHigh,
            [.. Parts.Select((part, at) => new FailedPart(part, own.ByPart[at])).Where(part => part.Failed > 0).OrderByDescending(part => part.Failed)],
            byAge);
    }
}
