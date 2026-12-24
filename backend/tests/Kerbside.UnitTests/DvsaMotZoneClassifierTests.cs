using Kerbside.Infrastructure.GovUk;

namespace Kerbside.UnitTests;

public sealed class DvsaMotZoneClassifierTests
{
    [Theory]
    [InlineData("Nearside Front Nail in tyre", "front_left_tyre")]
    [InlineData("Offside Rear Tyre worn close to legal limit", "rear_right_tyre")]
    [InlineData("Front Tyre worn close to legal limit/worn on edge both (5.2.3 (e))", "front_tyres")]
    [InlineData("Rear Tyre worn close to legal limit/worn on edge both (5.2.3 (e))", "rear_tyres")]
    [InlineData("Nearside Headlamp not working on dipped beam (4.1.1 (a) (ii))", "front_lights")]
    [InlineData("Offside Rear Position lamp not working (4.2.1 (a) (ii))", "rear_lights")]
    [InlineData("Nearside Stop lamp not working", "rear_lights")]
    [InlineData("Front Windscreen damaged but not adversely affecting driver's view", "windscreen")]
    [InlineData("Rear wiper blade defective", "rear_glass")]
    [InlineData("Nearside Front Brake pad(s) wearing thin", "front_left_brake")]
    [InlineData("Front Brake pad(s) wearing thin both (1.1.13 (a) (ii))", "front_brakes")]
    [InlineData("Offside Front Lower Suspension arm ball joint dust cover damaged", "front_right_suspension")]
    [InlineData("Exhaust has a major leak of exhaust gases (6.1.2 (a))", "exhaust_emissions")]
    [InlineData("Nearside outer sill corroded within prescribed area", "chassis_underbody")]
    [InlineData("Oil leak, but not excessive", "engine_bay")]
    [InlineData("Nearside wing mirror glass cracked", "mirrors")]
    [InlineData("Nearside Rear Road spring corroded", "rear_left_suspension")]
    [InlineData("Offside Front Wheel bearing has slight play", "front_right_suspension")]
    [InlineData("Nearside Front driveshaft joint gaiter split", "front_left_suspension")]
    [InlineData("Rear Sub-frame corroded but not seriously weakened", "chassis_underbody")]
    [InlineData("Exhaust corrosion", "exhaust_emissions")]
    [InlineData("Nearside Rear Brake pipe corroded", "rear_left_brake")]
    [InlineData("Offside Rear reflector missing", "rear_lights")]
    [InlineData("Steering wheel has slight play", "general")]
    [InlineData("Nearside Front seat belt frayed", "general")]
    [InlineData("Offside Rear Door discoloured", "general")]
    public void ClassifyZone_MapsMotDefectTextToSpecificAnatomicalZone(string defectText, string expectedZone)
    {
        Assert.Equal(expectedZone, DvsaMotVehicleDto.ClassifyZone(defectText));
    }
}
