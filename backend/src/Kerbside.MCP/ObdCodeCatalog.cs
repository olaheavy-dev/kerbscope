using System.Text.Json.Serialization;

namespace Kerbside.MCP;

public sealed record ObdCodeEntry(
    string Code,
    string Subsystem,
    string Description,
    string StandardSource,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? MotManualSectionRef);

/// <summary>
/// Deterministic catalog of standard SAE J2012 / ISO 15031-6 generic OBD-II diagnostic trouble codes.
/// Contains only standard code definitions and optional links to verified DVSA MOT Inspection Manual
/// sections in the grounded knowledge corpus. Unsourced severity ratings or repair advice are omitted.
/// </summary>
public static class ObdCodeCatalog
{
    public const string StandardAttribution = "SAE J2012 / ISO 15031-6 generic OBD-II DTC";

    private static readonly IReadOnlyDictionary<string, ObdCodeEntry> Entries =
        new Dictionary<string, ObdCodeEntry>(StringComparer.OrdinalIgnoreCase)
        {
            ["P0128"] = new("P0128", "Cooling System", "Coolant Thermostat (Coolant Temperature Below Thermostat Regulating Temperature)", StandardAttribution, null),
            ["P0171"] = new("P0171", "Fuel & Air Metering", "System Too Lean (Bank 1)", StandardAttribution, null),
            ["P0299"] = new("P0299", "Turbocharger / Supercharger", "Turbocharger / Supercharger A Underboost Condition", StandardAttribution, null),
            ["P0300"] = new("P0300", "Ignition System", "Random / Multiple Cylinder Misfire Detected", StandardAttribution, null),
            ["P0301"] = new("P0301", "Ignition System", "Cylinder 1 Misfire Detected", StandardAttribution, null),
            ["P0302"] = new("P0302", "Ignition System", "Cylinder 2 Misfire Detected", StandardAttribution, null),
            ["P0303"] = new("P0303", "Ignition System", "Cylinder 3 Misfire Detected", StandardAttribution, null),
            ["P0304"] = new("P0304", "Ignition System", "Cylinder 4 Misfire Detected", StandardAttribution, null),
            ["P0401"] = new("P0401", "Emissions (EGR)", "Exhaust Gas Recirculation (EGR) Flow Insufficient Detected", StandardAttribution, null),
            ["P0420"] = new("P0420", "Emissions (Catalyst)", "Catalyst System Efficiency Below Threshold (Bank 1)", StandardAttribution, null),
            ["P0442"] = new("P0442", "Evaporative Emissions", "Evaporative Emission System Leak Detected (Small Leak)", StandardAttribution, null),
            ["P0455"] = new("P0455", "Evaporative Emissions", "Evaporative Emission System Leak Detected (Gross Leak / No Flow)", StandardAttribution, null),
            ["P0505"] = new("P0505", "Idle Control", "Idle Air Control System Malfunction", StandardAttribution, null),
            ["P0700"] = new("P0700", "Transmission", "Transmission Control System (MIL Request)", StandardAttribution, null),
            ["P2002"] = new("P2002", "Diesel Particulate Filter", "Diesel Particulate Filter (DPF) Efficiency Below Threshold (Bank 1)", StandardAttribution, "MOT 8.2.2"),
            ["C0035"] = new("C0035", "Chassis / ABS", "Left Front Wheel Speed Sensor Circuit", StandardAttribution, null),
            ["B0100"] = new("B0100", "Body / SRS", "Electronic Frontal Sensor / Airbag Circuit Fault", StandardAttribution, null),
            ["U0100"] = new("U0100", "Network / CAN Bus", "Lost Communication With ECM / PCM A", StandardAttribution, null)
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
