using System.Globalization;
using Kerbscope.Core.Models;
using Kerbscope.Core.SimilarCars;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;

namespace Kerbscope.UnitTests;

public class SimilarCarsTableTests
{
    private static readonly string Header = string.Join(',', SimilarCarsTable.Columns);

    private const string FiestaAtNine = "FORD,FIESTA,9,1000,340,44000,79900,33,96,114,162,36,37,19,34,3,0";
    private const string AllAtNine = "*,*,9,50000,13500,51000,94000,1,2,3,4,5,6,7,8,9,10";

    private static readonly SimilarCarsTable Table = Read(
        "*,*,8,40000,9600,46000,84000,1,2,3,4,5,6,7,8,9,10",
        AllAtNine,
        "*,*,25,900,300,46000,84000,1,2,3,4,5,6,7,8,9,10",
        "FORD,FIESTA,8,2000,600,39000,71900,1,2,3,4,5,6,7,8,9,10",
        FiestaAtNine,
        "FORD,FIESTA,25,600,200,39000,71900,1,2,3,4,5,6,7,8,9,10");

    private static SimilarCarsTable Read(params string[] lines) =>
        SimilarCarsTable.Read(new StringReader(string.Join('\n', [Header, .. lines])), 2025);

    private static DvlaVehicleRecord Car(string make = "FORD", string model = "FIESTA ZETEC") =>
        new("AB17 CDE", make, model, 2017, "RED", "PETROL", 998, 99, "EURO 6", "Taxed", "Valid", "hatchback");

    private static DateOnly Day(string text) => DateOnly.ParseExact(text, "yyyy-MM-dd", CultureInfo.InvariantCulture);

    private static DvsaMotProfile Tested(string? firstUsed, params string[] days) =>
        new("AB17CDE", "FORD", "FIESTA", [.. days.Select(day => new MotTestRecord("1", Day(day), "PASSED", 50_000, []))],
            FirstUsed: firstUsed is null ? null : Day(firstUsed));

    [Fact]
    public void Compares_a_car_with_cars_of_its_model_and_its_age_at_the_last_mot()
    {
        var found = Table.Find(Car(), Tested("2017-03-09", "2025-03-08", "2026-03-14"));

        Assert.Equal(SimilarCarsStatus.Ready, found.Status);
        Assert.Equal(("FIESTA", 9, 2025), (found.Model, found.Age, found.Year));
        Assert.Equal((1000, 340, 50000, 13500), (found.Tests, found.Failed, found.AllTests, found.AllFailed));
        Assert.Equal((44000, 79900), (found.MilesLow, found.MilesHigh));
        Assert.Equal(["lights", "suspension", "tyres"], found.Parts!.Take(3).Select(part => part.Part));
        // No test failed on the wheels, so the list does not have them.
        Assert.DoesNotContain(found.Parts!, part => part.Part == "wheels");
        Assert.Equal([new FailedAtAge(8, 2000, 600, 40000, 9600), new FailedAtAge(9, 1000, 340, 50000, 13500)], found.ByAge);
    }

    [Theory]
    [InlineData("2026-03-08", 8)]
    [InlineData("2026-03-09", 9)]
    public void Counts_whole_years_to_the_day_of_the_test(string tested, int age) =>
        Assert.Equal(age, Table.Find(Car(), Tested("2017-03-09", tested)).Age);

    [Fact]
    public void Shows_the_age_of_an_old_car_in_the_chart_too() =>
        Assert.Equal([8, 9, 25], Table.Find(Car(), Tested("2000-01-01", "2025-06-01")).ByAge!.Select(point => point.Age));

    [Fact]
    public void Says_why_there_is_nothing_to_compare()
    {
        Assert.Equal(SimilarCarsStatus.NotRead, Table.Find(Car(), null).Status);
        Assert.Equal(SimilarCarsStatus.NoMot, Table.Find(Car(), Tested("2017-03-09")).Status);
        Assert.Equal(SimilarCarsStatus.AgeNotKnown, Table.Find(Car(), Tested(null, "2026-03-14")).Status);
        // A record with its days the wrong way round gives no age.
        Assert.Equal(SimilarCarsStatus.AgeNotKnown, Table.Find(Car(), Tested("2027-03-09", "2026-03-14")).Status);
        Assert.Equal(SimilarCarsStatus.TooFewTests, Table.Find(Car(), Tested("2016-03-09", "2026-03-14")).Status);
        Assert.Equal(SimilarCarsStatus.TooFewTests, Table.Find(Car("LADA", "NIVA"), Tested("2017-03-09", "2026-03-14")).Status);
        Assert.Equal(SimilarCarsStatus.TooFewTests, Table.Find(Car("FORD", "Unknown"), Tested("2017-03-09", "2026-03-14")).Status);
        // No make may reach the rows for all cars.
        Assert.Equal(SimilarCarsStatus.TooFewTests, Table.Find(Car("*", "*"), Tested("2017-03-09", "2026-03-14")).Status);
    }

    [Fact]
    public void Refuses_a_file_that_is_not_whole()
    {
        Assert.Throws<InvalidDataException>(() => Read());
        Assert.Throws<InvalidDataException>(() => Read("FORD,FIESTA,9,1000"));
        Assert.Throws<InvalidDataException>(() => SimilarCarsTable.Read(new StringReader("make,family\nFORD,FIESTA"), 2025));
    }

    [Theory]
    [InlineData("\"2017-03-09\"", "2017-03-09")]
    [InlineData("\"2017.03.09\"", "2017-03-09")]
    [InlineData("\"unknown\"", null)]
    [InlineData("null", null)]
    public void Reads_the_day_of_first_use_from_dvsa(string json, string? day)
    {
        var dto = System.Text.Json.JsonSerializer.Deserialize<DvsaMotVehicleDto>($$"""{"registration":"AB17CDE","firstUsedDate":{{json}}}""")!;
        Assert.Equal(day is null ? null : Day(day), dto.ToDomain().FirstUsed);
    }

    /// <summary>The file that ships with the API. The figures are DVSA's, counted by tools/similar-cars.cs.</summary>
    [Fact]
    public async Task The_real_table_is_whole_and_makes_sense()
    {
        var path = Path.Combine(AppContext.BaseDirectory, "data", "similar-cars", "2025.csv");
        var lines = (await File.ReadAllLinesAsync(path)).Skip(1).Select(line => line.Split(',')).ToList();
        var numbers = lines.ConvertAll(line => Array.ConvertAll(line[2..], field => int.Parse(field, CultureInfo.InvariantCulture)));

        Assert.True(lines.Count > 4000);
        Assert.All(numbers, row =>
        {
            Assert.True(row[1] >= SimilarCarsTable.FewestTests);
            Assert.InRange(row[2], 0, row[1]);
            Assert.True(row[3] < row[4]);
            Assert.All(row[5..], part => Assert.InRange(part, 0, row[2]));
        });
        // DVSA's own first failure rate for cars and small vans is a little under 3 in 10.
        var all = numbers.Where((_, at) => lines[at][0] == SimilarCarsTable.AllCars).ToList();
        Assert.InRange(all.Sum(row => (double)row[2]) / all.Sum(row => (double)row[1]), 0.25, 0.30);

        using var text = File.OpenText(path);
        var table = SimilarCarsTable.Read(text, 2025);
        Assert.Equal(lines.Count, table.Count);
        // One letter in the MOT records, and "C-CLASS" at DVLA.
        Assert.Equal(32663, table.Find(Car("MERCEDES-BENZ", "C"), Tested("2017-03-09", "2026-03-14")).Tests);
        Assert.Equal(32663, table.Find(Car("MERCEDES-BENZ", "C 220 D"), Tested("2017-03-09", "2026-03-14")).Tests);

        var sample = new MockVehicleDataProvider();
        foreach (var plate in MockVehicleDataProvider.SamplePlates)
        {
            var found = table.Find((await sample.LookupVehicleAsync(plate))!, await sample.GetVehicleMotProfileAsync(plate));
            Assert.True(found.Status is SimilarCarsStatus.Ready or SimilarCarsStatus.NoMot or SimilarCarsStatus.TooFewTests, plate);
        }
    }
}
