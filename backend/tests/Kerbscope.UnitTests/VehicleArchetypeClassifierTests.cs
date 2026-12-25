using Kerbscope.Core.Verifiers;

namespace Kerbscope.UnitTests;

public sealed class VehicleArchetypeClassifierTests
{
    [Theory]
    [InlineData("FORD", "FIESTA", "hatchback")]
    [InlineData("FORD", "FIESTA EDGE", "hatchback")]
    [InlineData("FORD", "EDGE TITANIUM", "suv")]
    [InlineData("VOLKSWAGEN", "GOLF", "hatchback")]
    [InlineData("VOLKSWAGEN", "GOLF ESTATE", "estate")]
    [InlineData("VOLKSWAGEN", "POLO", "hatchback")]
    [InlineData("VAUXHALL", "ASTRA", "hatchback")]
    [InlineData("VAUXHALL", "ASTRA ESTATE", "estate")]
    [InlineData("VAUXHALL", "ASTRA SPORTS TOURER", "estate")]
    [InlineData("VAUXHALL", "ASTRAVAN", "van")]
    [InlineData("FORD", "KUGA", "suv")]
    [InlineData("TOYOTA", "YARIS CROSS", "suv")]
    [InlineData("FORD", "MUSTANG MACH-E", "suv")]
    [InlineData("NISSAN", "QASHQAI", "suv")]
    [InlineData("VAUXHALL", "INSIGNIA", "saloon")]
    [InlineData("MERCEDES-BENZ", "E-CLASS AVANTGARDE", "saloon")]
    [InlineData("AUDI", "A4 AVANT", "estate")]
    [InlineData("MINI", "COOPER S COUNTRYMAN ALL4", "suv")]
    [InlineData("MINI", "COOPER CLUBMAN", "estate")]
    [InlineData("MINI", "COOPER", "hatchback")]
    [InlineData("MINI", "COOPER S", "hatchback")]
    [InlineData("MINI", "MINI ONE", "hatchback")]
    [InlineData("BMW", "3 SERIES", "saloon")]
    [InlineData("BMW", "320D", "saloon")]
    [InlineData("BMW", "320D M SPORT", "saloon")]
    [InlineData("BMW", "330E", "saloon")]
    [InlineData("BMW", "3 SERIES TOURING", "estate")]
    [InlineData("BMW", "320D TOURING", "estate")]
    [InlineData("BMW", "320D COUPE", "coupe")]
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
