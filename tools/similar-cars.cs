#:project ../backend/src/Kerbscope.Core/Kerbscope.Core.csproj

// Makes backend/data/similar-cars/<year>.csv from DVSA's open MOT results, which are free under the Open Government
// Licence v3.0: https://open.data.dvsa.gov.uk/mot-anonymised/index.html
//
//   dotnet run tools/similar-cars.cs -- <folder with DVSA's files> backend/data/similar-cars/2025.csv
//
// The folder needs dft_test_result_extracts_<year>.zip, dft_test_item_extracts_<year>.zip, dft_item_detail_extract.csv
// and dft_item_group_extract.csv. For 2025 they are 9.2 GB, so they never go into this repository. The zip files are
// read one month at a time and never unpacked. The result has counts only, with no test and no car in it.
//
// How DVSA counts (user guide 5.1): normal tests only, not retests, that passed, failed, or were repaired within the
// hour ("PRS"). PRS counts as failed at first.
using System.Collections.Concurrent;
using System.Globalization;
using System.IO.Compression;
using System.Text;
using Kerbscope.Core.Recalls;
using Kerbscope.Core.SimilarCars;

const string Cars = "4";
const int MostMiles = 400_000;

if (args.Length != 2) return Stop("Give the folder with DVSA's files, and the file to write.");
var files = Directory.GetFiles(args[0], "*", SearchOption.AllDirectories);
string FileOf(string start, string end) =>
    files.Single(f => Path.GetFileName(f).StartsWith(start, StringComparison.Ordinal) && f.EndsWith(end, StringComparison.Ordinal));
var (resultsZip, itemsZip) = (FileOf("dft_test_result_extracts_", ".zip"), FileOf("dft_test_item_extracts_", ".zip"));

// DVSA's top level groups. A group that is not here, such as "Identification of the vehicle", has too few faults to show.
var partOfGroup = new Dictionary<string, string>(StringComparer.Ordinal)
{
    ["Brakes"] = "brakes",
    ["Tyres"] = "tyres",
    ["Suspension"] = "suspension",
    ["Lamps, reflectors and electrical equipment"] = "lights",
    ["Visibility"] = "view",
    ["Noise, emissions and leaks"] = "leaks",
    ["Body, chassis, structure"] = "body",
    ["Steering"] = "steering",
    ["Seat belts and supplementary restraint systems"] = "belts",
    ["Road Wheels"] = "wheels",
};
// DVSA puts these two under "Body, chassis, structure", and people do not: an exhaust that leaks is not rust.
var partOfItem = new Dictionary<string, string>(StringComparer.Ordinal) { ["Exhaust system"] = "leaks", ["Transmission"] = "shafts" };
var items = Rows(File.OpenRead(FileOf("dft_item_group_extract", ".csv")), "test_item_id", "test_class_id", "item_name", "parent_id")
    .Where(row => row[1] == Cars).ToDictionary(row => row[0], row => (Name: row[2], Parent: row[3]));
string? PartOf(string item)
{
    while (items.TryGetValue(item, out var found) && found.Parent != item)
    {
        if (partOfItem.TryGetValue(found.Name, out var part)) return part;
        // Item 0 is the whole vehicle, so what stands right under it is a group.
        if (found.Parent == "0") return partOfGroup.GetValueOrDefault(found.Name);
        item = found.Parent;
    }

    return null;
}

var partOfFault = Rows(File.OpenRead(FileOf("dft_item_detail_extract", ".csv")), "rfr_id", "test_class_id", "test_item_id")
    .Where(row => row[1] == Cars)
    .ToDictionary(row => row[0], row => Array.IndexOf(SimilarCarsTable.Parts, PartOf(row[2])));

var months = Months(resultsZip);
if (months.Count != 12 || !months.Keys.SequenceEqual(Months(itemsZip).Keys)) return Stop("Both files must have the same 12 months.");

var groups = new ConcurrentDictionary<(string Make, string Family, int Age), Total>();
var families = new ConcurrentDictionary<(string, string), (string, string)?>();
long noFamily = 0, noAge = 0, unknownFaults = 0;
Parallel.ForEach(months.Keys, new ParallelOptions { MaxDegreeOfParallelism = 6 }, month =>
{
    // The first group is the car's own. The second is all cars of its age.
    var failed = new Dictionary<string, (Total Own, Total All)>();
    foreach (var row in Entry(resultsZip, months[month], "test_id", "test_class_id", "test_type", "test_result",
        "test_date", "first_use_date", "test_mileage", "make", "model"))
    {
        if (row[1] != Cars || row[2] != "NT" || row[3] is not ("P" or "F" or "PRS")) continue;
        if (!Day(row[5], out var first) || first == SimilarCarsTable.UnknownDay || !Day(row[4], out var tested) || first > tested)
        {
            Interlocked.Increment(ref noAge);
            continue;
        }

        var age = SimilarCarsTable.AgeOn(tested, first);
        var all = groups.GetOrAdd((SimilarCarsTable.AllCars, SimilarCarsTable.AllCars, age), _ => new Total());
        // A car that we cannot name still counts in "all cars".
        var own = all;
        if (families.GetOrAdd((row[7], row[8]), key => SimilarCarsTable.KeyOf(key.Item1, key.Item2)) is var (make, family))
        {
            own = groups.GetOrAdd((make, family, age), _ => new Total());
        }
        else
        {
            Interlocked.Increment(ref noFamily);
        }

        var isFailed = row[3] != "P";
        var miles = int.TryParse(row[6], out var read) && read is > 0 and <= MostMiles ? read / 1000 : -1;
        all.Add(isFailed, miles);
        if (own != all) own.Add(isFailed, miles);
        if (isFailed) failed[row[0]] = (own, all);
    }

    var seen = new HashSet<(string, int)>();
    foreach (var row in Entry(itemsZip, Months(itemsZip)[month], "test_id", "rfr_id", "rfr_type_code"))
    {
        // "F" and "P" (repaired within the hour) are the faults that failed a test.
        if (row[2] is not ("F" or "P") || !failed.TryGetValue(row[0], out var totals)) continue;
        if (!partOfFault.TryGetValue(row[1], out var part)) Interlocked.Increment(ref unknownFaults);
        else if (part >= 0 && seen.Add((row[0], part)))
        {
            Interlocked.Increment(ref totals.All.Parts[part]);
            if (totals.Own != totals.All) Interlocked.Increment(ref totals.Own.Parts[part]);
        }
    }

    Console.WriteLine($"{month} done");
});

var allCars = groups.Where(g => g.Key.Make == SimilarCarsTable.AllCars).Select(g => g.Value).ToList();
var (tests, fails) = (allCars.Sum(t => (long)t.Tests), allCars.Sum(t => (long)t.Failed));
var kept = groups.Where(g => g.Value.Tests >= SimilarCarsTable.FewestTests)
    .OrderBy(g => g.Key.Make, StringComparer.Ordinal).ThenBy(g => g.Key.Family, StringComparer.Ordinal).ThenBy(g => g.Key.Age).ToList();
using (var writer = new StreamWriter(args[1]) { NewLine = "\n" })
{
    writer.WriteLine(string.Join(',', SimilarCarsTable.Columns));
    foreach (var ((make, family, age), total) in kept)
    {
        writer.WriteLine(string.Join(',', [make, family, age, total.Tests, total.Failed, total.MilesAt(0.25), total.MilesAt(0.75), .. total.Parts]));
    }
}

var share = kept.Where(g => g.Key.Make != SimilarCarsTable.AllCars).Sum(g => (long)g.Value.Tests) / (double)tests;
Console.WriteLine(string.Create(CultureInfo.InvariantCulture,
    $"{tests:N0} tests, {(double)fails / tests:P1} failed at first. {kept.Count:N0} groups have {share:P1} of the tests."));
Console.WriteLine(string.Create(CultureInfo.InvariantCulture,
    $"Left out: {noAge:N0} with no age, {noFamily:N0} with no model that we know, {unknownFaults:N0} faults with an unknown code."));
return 0;

static int Stop(string why)
{
    Console.Error.WriteLine(why);
    return 1;
}

static bool Day(string text, out DateOnly day) =>
    DateOnly.TryParseExact(text, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out day);

static SortedDictionary<string, string> Months(string zip)
{
    using var archive = ZipFile.OpenRead(zip);
    return new(archive.Entries.Where(e => e.Name.EndsWith(".csv", StringComparison.Ordinal))
        .ToDictionary(e => e.Name[^10..^4], e => e.FullName), StringComparer.Ordinal);
}

static IEnumerable<string[]> Entry(string zip, string entry, params string[] names)
{
    using var archive = ZipFile.OpenRead(zip);
    foreach (var row in Rows(archive.GetEntry(entry)!.Open(), names)) yield return row;
}

// Only the named columns, in that order. A new layout stops the run, and so does a row that is not whole.
static IEnumerable<string[]> Rows(Stream stream, params string[] names)
{
    using var reader = new StreamReader(stream, Encoding.UTF8, true, 1 << 20);
    var fields = new List<string>();
    var header = Split(reader.ReadLine() ?? "", fields).ToList();
    var at = names.Select(name => header.IndexOf(name)).ToArray();
    if (at.Contains(-1)) throw new InvalidDataException($"DVSA changed the layout. It has: {string.Join(", ", header)}");
    for (var line = 2; reader.ReadLine() is { } text; line++)
    {
        if (Split(text, fields).Count != header.Count)
        {
            throw new InvalidDataException($"Line {line} has {fields.Count} columns, not {header.Count}: {text}");
        }

        yield return Array.ConvertAll(at, place => fields[place]);
    }
}

// The results write a quotation mark as \", as in "SERIES 3 109\"". The code lists write it as "".
static List<string> Split(string text, List<string> fields)
{
    fields.Clear();
    if (!text.Contains('"'))
    {
        fields.AddRange(text.Split(','));
        return fields;
    }

    var (field, isQuoted) = (new StringBuilder(), false);
    for (var i = 0; i < text.Length; i++)
    {
        var next = i + 1 < text.Length ? text[i + 1] : '\0';
        if (isQuoted && next == '"' && text[i] is '\\' or '"') field.Append(text[++i]);
        else if (text[i] == '"') isQuoted = !isQuoted;
        else if (text[i] == ',' && !isQuoted)
        {
            fields.Add(field.ToString());
            field.Clear();
        }
        else field.Append(text[i]);
    }

    fields.Add(field.ToString());
    return fields;
}

internal sealed class Total
{
    private readonly int[] _miles = new int[401];
    private int _tests, _failed;

    public int Tests => _tests;
    public int Failed => _failed;
    public int[] Parts { get; } = new int[SimilarCarsTable.Parts.Length];

    public void Add(bool isFailed, int thousands)
    {
        Interlocked.Increment(ref _tests);
        if (isFailed) Interlocked.Increment(ref _failed);
        if (thousands >= 0) Interlocked.Increment(ref _miles[thousands]);
    }

    /// <summary>The mileage that this share of the cars had, or less. Whole thousands are near enough to show.</summary>
    public int MilesAt(double share)
    {
        var wanted = _miles.Sum() * share;
        double before = 0;
        for (var i = 0; i < _miles.Length; i++)
        {
            if (_miles[i] > 0 && before + _miles[i] >= wanted) return (int)Math.Round((i + ((wanted - before) / _miles[i])) * 10) * 100;
            before += _miles[i];
        }

        return 0;
    }
}
