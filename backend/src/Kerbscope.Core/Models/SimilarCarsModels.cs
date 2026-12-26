using System.Text.Json.Serialization;

namespace Kerbscope.Core.Models;

[JsonConverter(typeof(JsonStringEnumConverter<SimilarCarsStatus>))]
public enum SimilarCarsStatus
{
    /// <summary>We could not read this car's MOT history, so its age at a test is not known.</summary>
    NotRead,

    /// <summary>The car has had no MOT, so there is nothing to compare.</summary>
    NoMot,

    /// <summary>The records do not give the day of its first use.</summary>
    AgeNotKnown,

    /// <summary>The records do not name its model.</summary>
    ModelNotKnown,

    /// <summary>There are too few tests of cars like it.</summary>
    TooFewTests,

    Ready,
}

/// <summary>How many of the tests failed on this part. One test can fail on more than one part.</summary>
/// <param name="Part">One of <see cref="Kerbscope.Core.SimilarCars.SimilarCarsTable.Parts"/>.</param>
public sealed record FailedPart(string Part, int Failed);

/// <summary>The same count at one age, for cars like this one and for all cars.</summary>
public sealed record FailedAtAge(int Age, int Tests, int Failed, int AllTests, int AllFailed);

/// <summary>
/// What DVSA's open MOT results say about cars of the same make, model and age. It is never about this car.
/// The counts are whole numbers, so that every percentage on the page comes from one place.
/// </summary>
/// <param name="Age">The car's whole years at its last MOT, which is the age of the cars that it is compared with.</param>
/// <param name="Year">The year of the tests.</param>
/// <param name="MilesLow">A quarter of these cars had fewer miles.</param>
/// <param name="MilesHigh">A quarter of these cars had more miles.</param>
/// <param name="Parts">Most failures first.</param>
public sealed record SimilarCarsResult(
    SimilarCarsStatus Status,
    string? Model = null,
    int? Age = null,
    int? Year = null,
    int? Tests = null,
    int? Failed = null,
    int? AllTests = null,
    int? AllFailed = null,
    int? MilesLow = null,
    int? MilesHigh = null,
    IReadOnlyList<FailedPart>? Parts = null,
    IReadOnlyList<FailedAtAge>? ByAge = null);
