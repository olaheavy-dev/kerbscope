using System.Globalization;
using CsvHelper;

namespace Kerbscope.Core.Recalls;

/// <summary>One line of DVSA's recall file, as it stands there. A recall has a line for each model and each run of build dates.</summary>
internal sealed record RecallLine(
    string Number,
    DateOnly? LaunchedOn,
    string Make,
    string Model,
    string Concern,
    string Defect,
    string Remedy,
    string VehicleNumbers,
    DateOnly? BuiltFrom,
    DateOnly? BuiltTo)
{
    private static readonly string[] Columns =
        ["Recalls Number", "Launch Date", "Make", "Model", "Concern", "Defect", "Remedy", "Vehicle Numbers", "Build Start", "Build End"];

    // Without a separator, CsvHelper guesses one.
    private static readonly CsvReaderOptions Commas = CsvReaderOptions.Default with { Separator = ',' };

    /// <exception cref="InvalidDataException">The text is not DVSA's file, so it must not replace a good copy.</exception>
    public static IEnumerable<RecallLine> ReadAll(TextReader text)
    {
        using var file = CsvReader.Create(text, Commas, leaveOpen: true);
        file.ReadHeader();
        var at = Columns.Select(name => file.TryGetFieldIndex(name, out var index) ? index : -1).ToArray();
        if (at.Contains(-1)) throw new InvalidDataException("The recall file does not have the columns that we know.");

        while (file.Read())
        {
            // A line that was cut off has fewer fields. CsvHelper does not trim every kind of space, and Trim does.
            string Field(int column) => at[column] < file.FieldCount ? file.GetString(at[column]).Trim() : string.Empty;

            yield return new RecallLine(
                Field(0), ReadDate(Field(1)), Field(2), Field(3), Field(4), Field(5), Field(6), Field(7), ReadDate(Field(8)), ReadDate(Field(9)));
        }
    }

    private static DateOnly? ReadDate(string text) =>
        DateOnly.TryParseExact(text, "dd/MM/yyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date) ? date : null;
}
