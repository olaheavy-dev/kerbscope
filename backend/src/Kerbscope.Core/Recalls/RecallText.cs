namespace Kerbscope.Core.Recalls;

/// <summary>
/// What a recall is about. DVSA puts letters before the number. We found no list of them, so these names are ours, from the
/// makes that stand under each in the file of 1 January 2027.
/// </summary>
public enum RecallKind
{
    Other,

    /// <summary>"R": cars, vans, lorries and buses.</summary>
    Vehicle,

    /// <summary>"RM".</summary>
    Motorcycle,

    /// <summary>"RSPV": motorhomes, quads and tractors.</summary>
    SpecialVehicle,

    /// <summary>"RCOMP".</summary>
    Part,

    /// <summary>"RTW".</summary>
    TyreOrWheel,

    /// <summary>"RCT": trailers of lorries.</summary>
    CommercialTrailer,

    /// <summary>"RPT": trailers and caravans that a car pulls.</summary>
    LightTrailer,

    /// <summary>"RPC": bicycles and their parts.</summary>
    Bicycle
}

public static class RecallKinds
{
    /// <summary>Letters that we do not know are <see cref="RecallKind.Other"/>, so a new kind is never taken for a car.</summary>
    public static RecallKind Of(string number) => number.Split('/') is not [var letters, _, ..] ? RecallKind.Other : letters.ToUpperInvariant() switch
    {
        "R" => RecallKind.Vehicle,
        "RM" => RecallKind.Motorcycle,
        "RSPV" => RecallKind.SpecialVehicle,
        "RCOMP" => RecallKind.Part,
        "RTW" => RecallKind.TyreOrWheel,
        "RCT" => RecallKind.CommercialTrailer,
        "RPT" => RecallKind.LightTrailer,
        "RPC" => RecallKind.Bicycle,
        _ => RecallKind.Other
    };
}

/// <summary>One recall with everything that the search reads, from all of its lines (#670).</summary>
/// <param name="Words">What is wrong and what is done about it, in DVSA's words, tidied.</param>
public sealed record RecallText(
    string Number, RecallKind Kind, string Make, IReadOnlyList<string> Models, DateOnly LaunchedOn, string Words)
{
    /// <summary>In the order of the file. Every kind of recall is in it, also those that the recall card leaves out.</summary>
    /// <exception cref="InvalidDataException">The text is not DVSA's file.</exception>
    public static IReadOnlyList<RecallText> ReadAll(TextReader text)
    {
        var recalls = new Dictionary<string, Parts>(StringComparer.OrdinalIgnoreCase);
        foreach (var line in RecallLine.ReadAll(text))
        {
            // Without these, nobody could find the recall at DVSA.
            if (line.Number.Length == 0 || line.Make.Length == 0 || line.LaunchedOn is not { } launchedOn) continue;

            if (!recalls.TryGetValue(line.Number, out var recall)) recalls[line.Number] = recall = new Parts();
            recall.Numbers.Add(line.Number);
            recall.Makes.Add(line.Make.ToUpperInvariant());
            recall.Days.Add(launchedOn);
            if (line.Model.Length > 0) recall.Models.Add(line.Model.ToUpperInvariant());
            recall.Words.Add([line.Concern, line.Defect, line.Remedy]);
        }

        if (recalls.Count == 0) throw new InvalidDataException("The recall file has no recalls.");
        return [.. recalls.Values.Select(recall => recall.Join())];
    }

    /// <summary>Everything is sorted by its characters, so another order of the lines is not a change.</summary>
    private sealed class Parts
    {
        public SortedSet<string> Numbers { get; } = new(StringComparer.Ordinal);

        public SortedSet<string> Makes { get; } = new(StringComparer.Ordinal);

        public SortedSet<DateOnly> Days { get; } = [];

        public SortedSet<string> Models { get; } = new(StringComparer.Ordinal);

        /// <summary>The same words stand on most lines of a recall, and are kept once.</summary>
        public SortedSet<string[]> Words { get; } = new(Comparer<string[]>.Create((one, other) =>
            one.Zip(other, string.CompareOrdinal).FirstOrDefault(order => order != 0)));

        public RecallText Join() => new(
            Numbers.Min!,
            RecallKinds.Of(Numbers.Min!),
            Makes.Min!,
            [.. Models],
            Days.Min,
            string.Join(' ', Words
                .SelectMany(words => words)
                .Select(RecallWords.Tidy)
                .Where(words => words.Length > 0)
                .Distinct(StringComparer.Ordinal)));
    }
}
