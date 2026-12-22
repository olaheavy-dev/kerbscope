using Kerbside.Core.Verifiers;

namespace Kerbside.UnitTests;

public sealed class VehicleArchetypeClassifierTests
{
    [Theory]
    [InlineData("FORD", "FIESTA", "hatchback")]
    [InlineData("VOLKSWAGEN", "GOLF", "hatchback")]
    [InlineData("FORD", "KUGA", "suv")]
    [InlineData("NISSAN", "QASHQAI", "suv")]
    [InlineData("VAUXHALL", "INSIGNIA", "saloon")]
    [InlineData("BMW", "3 SERIES", "saloon")]
    [InlineData("BMW", "3 SERIES TOURING", "estate")]
    [InlineData("SKODA", "OCTAVIA ESTATE", "estate")]
    [InlineData("VOLVO", "V60", "estate")]
    [InlineData("AUDI", "TT", "coupe")]
    [InlineData("BMW", "4 SERIES COUPE", "coupe")]
    [InlineData("FORD", "TRANSIT CUSTOM", "van")]
    [InlineData("VOLKSWAGEN", "TRANSPORTER", "van")]
    [InlineData("FORD", "Unknown", "unknown")]
    [InlineData("FORD", "", "unknown")]
    [InlineData("OBSCURE", "PROTOTYPE X99", "unknown")]
    public void Classify_MapsUkMakeAndModelDeterministically(string make, string model, string expected)
    {
        Assert.Equal(expected, VehicleArchetypeClassifier.Classify(make, model));
    }
}
