namespace Kerbside.MCP;

public sealed record ObdCodeEntry(
    string Code,
    string Subsystem,
    string Description,
    string Severity,
    string MotImpact);

/// <summary>
/// Deterministic seeded catalog of standard SAE J2012 OBD-II diagnostic trouble codes
/// commonly encountered during UK used-car pre-buy inspections and MOT diagnostics.
/// </summary>
public static class ObdCodeCatalog
{
    private static readonly IReadOnlyDictionary<string, ObdCodeEntry> Entries =
        new Dictionary<string, ObdCodeEntry>(StringComparer.OrdinalIgnoreCase)
        {
            ["P0128"] = new("P0128", "Cooling System", "Coolant Thermostat (Coolant Temperature Below Thermostat Regulating Temperature)", "Moderate", "Not a direct MOT failure unless emissions readiness or MIL illumination is triggered."),
            ["P0171"] = new("P0171", "Fuel & Air Metering", "System Too Lean (Bank 1)", "Moderate", "Illuminated engine MIL is a Major MOT defect under DVSA MOT Inspection Manual s.8.2.1.2."),
            ["P0299"] = new("P0299", "Turbocharger / Supercharger", "Turbocharger / Supercharger A Underboost Condition", "High", "Illuminated MIL or excessive smoke causes an MOT failure."),
            ["P0300"] = new("P0300", "Ignition System", "Random / Multiple Cylinder Misfire Detected", "High", "Active MIL and unburnt fuel risking catalytic converter damage; Major MOT defect."),
            ["P0301"] = new("P0301", "Ignition System", "Cylinder 1 Misfire Detected", "High", "Active MIL causes an MOT failure; inspect spark plug, coil pack, and injector."),
            ["P0302"] = new("P0302", "Ignition System", "Cylinder 2 Misfire Detected", "High", "Active MIL causes an MOT failure; inspect spark plug, coil pack, and injector."),
            ["P0303"] = new("P0303", "Ignition System", "Cylinder 3 Misfire Detected", "High", "Active MIL causes an MOT failure; inspect spark plug, coil pack, and injector."),
            ["P0304"] = new("P0304", "Ignition System", "Cylinder 4 Misfire Detected", "High", "Active MIL causes an MOT failure; inspect spark plug, coil pack, and injector."),
            ["P0401"] = new("P0401", "Emissions (EGR)", "Exhaust Gas Recirculation (EGR) Flow Insufficient Detected", "Moderate", "Illuminated MIL is a Major MOT defect on petrol and diesel vehicles."),
            ["P0420"] = new("P0420", "Emissions (Catalyst)", "Catalyst System Efficiency Below Threshold (Bank 1)", "High", "Causes MOT emissions failure and active MIL; verify oxygen sensors before replacing catalyst."),
            ["P0442"] = new("P0442", "Evaporative Emissions", "Evaporative Emission System Leak Detected (Small Leak)", "Low", "Illuminated MIL causes an MOT failure; often a loose or worn fuel filler cap seal."),
            ["P0455"] = new("P0455", "Evaporative Emissions", "Evaporative Emission System Leak Detected (Gross Leak / No Flow)", "Moderate", "Illuminated MIL causes an MOT failure."),
            ["P0505"] = new("P0505", "Idle Control", "Idle Air Control System Malfunction", "Moderate", "May prevent stable idle required during MOT exhaust emissions testing."),
            ["P0700"] = new("P0700", "Transmission", "Transmission Control System (MIL Request)", "High", "Indicates a stored fault in the transmission control module; scan TCM for specific code."),
            ["P2002"] = new("P2002", "Diesel Particulate Filter", "Diesel Particulate Filter (DPF) Efficiency Below Threshold (Bank 1)", "High", "Major MOT defect; tampered or removed DPF is an automatic MOT failure in the UK."),
            ["C0035"] = new("C0035", "Chassis / ABS", "Left Front Wheel Speed Sensor Circuit", "High", "Illuminated ABS warning lamp is a Major MOT defect under DVSA MOT Inspection Manual s.1.6."),
            ["B0100"] = new("B0100", "Body / SRS", "Electronic Frontal Sensor / Airbag Circuit Fault", "High", "Illuminated SRS airbag warning lamp is a Major MOT defect under DVSA MOT Inspection Manual s.7.1.6."),
            ["U0100"] = new("U0100", "Network / CAN Bus", "Lost Communication With ECM / PCM A", "High", "Critical CAN bus communication loss; requires electrical and module diagnostics.")
        };

    public static string NormaliseCode(string rawCode) =>
        new(rawCode.Where(char.IsLetterOrDigit).Select(char.ToUpperInvariant).ToArray());

    public static ObdCodeEntry? Lookup(string rawCode)
    {
        var normalised = NormaliseCode(rawCode);
        if (string.IsNullOrWhiteSpace(normalised))
        {
            return null;
        }

        return Entries.TryGetValue(normalised, out var entry) ? entry : null;
    }

    public static int Count => Entries.Count;
}
