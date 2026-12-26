using System.Text.Json.Serialization;

namespace Kerbscope.Core.Models;

/// <summary>
/// What DVSA says about a safety recall that nobody has fixed yet. "Unknown" also covers "Unavailable" and any
/// value that we do not know: it is never a clean result.
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter<RecallStatus>))]
public enum RecallStatus
{
    Unknown,
    Outstanding,
    NoneOutstanding,
}

/// <summary>One recall from DVSA's file, in DVSA's own words with only the capitals and spaces tidied.</summary>
/// <param name="ListedFor">The models as DVSA writes them, so a person can see whether theirs is meant.</param>
/// <param name="VehicleCount">Null when the file gives none, or gives more than one number.</param>
public sealed record ModelRecall(
    string Number,
    DateOnly LaunchedOn,
    IReadOnlyList<string> ListedFor,
    string Defect,
    string Remedy,
    int? VehicleCount,
    bool SaysDoNotDrive,
    bool HasBuildDates);

[JsonConverter(typeof(JsonStringEnumConverter<ModelRecallsStatus>))]
public enum ModelRecallsStatus
{
    /// <summary>We have no copy of DVSA's file.</summary>
    Unavailable,

    /// <summary>The file has no model that we can match, or the car's age is not known. Not a clean result.</summary>
    ModelNotFound,

    Ready,
}

/// <summary>The recalls that may apply to a car of this model and age. The file cannot tell for one car.</summary>
public sealed record ModelRecalls(
    ModelRecallsStatus Status,
    string? Model = null,
    DateOnly? ReadOn = null,
    IReadOnlyList<ModelRecall>? Items = null);
