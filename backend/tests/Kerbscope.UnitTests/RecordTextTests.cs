using Kerbscope.Infrastructure.GovUk;

namespace Kerbscope.UnitTests;

/// <summary>Words from DVLA and DVSA are cleaned once, where they come in (#282).</summary>
public sealed class RecordTextTests
{
    /// <summary>A line break, a vertical tab, a tab, a null, then a zero width space and a change of direction.</summary>
    private const string Dirty = " Tyre\r\nworn\vclose\tto\0the\u200B li\u202Emit\uFEFF ";

    private const string Clean = "Tyre worn close to the limit";

    [Fact]
    public void EveryTextFromDvsaIsCleaned()
    {
        var dto = new DvsaMotVehicleDto(
            Dirty, Dirty, Dirty, null, null, null,
            [new("2025-04-05", Dirty, null, "100", "mi", "READ", Dirty, [new(Dirty, Dirty, false), new("\u200B\u2028", "ADVISORY", false)], null)]);

        var profile = dto.ToDomain();

        var test = Assert.Single(profile.Tests);
        var defect = Assert.Single(test.Defects);
        Assert.All(
            [profile.RegistrationNumber, profile.Make, profile.Model, test.TestNumber, defect.Text],
            text => Assert.Equal(Clean, text));
        Assert.Equal(Clean.ToUpperInvariant(), test.Result);
        Assert.Equal(Clean.ToUpperInvariant(), defect.Severity);
    }

    [Fact]
    public void EveryTextFromDvlaIsCleaned()
    {
        var car = new DvlaVesResponseDto(
            Dirty, Dirty, null, Dirty, null, Dirty, 2017, null, null, Dirty, null, Dirty, Dirty, Dirty, null, Dirty).ToDomain();

        Assert.All(
            [car.RegistrationNumber, car.TaxStatus, car.MotStatus, car.Make, car.FuelType, car.Colour, car.TypeApproval, car.EuroStatus, car.MonthOfFirstRegistration],
            text => Assert.Equal(Clean, text));
    }

    /// <summary>Normal words stay exactly as they are, so parts and shortened model names match as before.</summary>
    [Theory]
    [InlineData("CITROËN C3 AIRCROSS")]
    [InlineData("ŠKODA")]
    [InlineData("ID.3 PRO-S (58 kWh) / GTX+")]
    [InlineData("Nearside front brake disc worn, pitted or scored, but not seriously weakened (1.1.14 (a) (ii))")]
    [InlineData("Repair cost £120.50; tyre tread 1.6mm  at the edge: driver\u2019s side & 'rear'")]
    [InlineData("Under tray fitted obscuring some under side components")]
    public void NormalTextIsNotChanged(string text)
    {
        var dto = new DvsaMotVehicleDto(
            "AA00AAI", text, text, null, null, null,
            [new("2025-04-05", "PASSED", null, "100", "mi", "READ", "1", [new(text, "ADVISORY", false)], null)]);

        var profile = dto.ToDomain();

        var defect = Assert.Single(profile.Tests[0].Defects);
        Assert.Equal(text, profile.Make);
        Assert.Equal(text, profile.Model);
        Assert.Equal(text, defect.Text);
        Assert.Equal(DvsaMotVehicleDto.ReadNote(text, "ADVISORY"), defect.Note);
        Assert.Equal(defect.Note is null ? DvsaMotVehicleDto.ClassifyZone(text) : "general", defect.Zone);
    }
}
