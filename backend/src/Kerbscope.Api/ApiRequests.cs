using System.Text.Json.Serialization;
using Kerbscope.Agents.Harness;
using Kerbscope.Core.Models;

namespace Kerbscope.Api;

public sealed record VehicleAuditRequest(string RegistrationNumber);

public sealed record AuditProvenance(string VehicleSource, string MotSource, DateTimeOffset? FetchedAtUtc);

public sealed record VehicleAuditResponse(
    DvlaVehicleRecord Vehicle,
    IReadOnlyList<MotTestRecord> MotHistory,
    bool MotHistoryRead,
    RecallStatus? Recall,
    ModelRecalls ModelRecalls,
    SimilarCarsResult SimilarCars,
    MileageAndUlezReport Verification,
    AuditProvenance Provenance,
    DateOnly? MotTestDueDate);

/// <summary>What is saved for one car. It has no records from DVLA or DVSA.</summary>
/// <param name="KeptEarlier">True when DVSA did not answer, so an earlier save stayed as it was.</param>
public sealed record SaveCarResponse(
    string RegistrationNumber,
    string? Make,
    string? Model,
    DateOnly? MotExpiryDate,
    DateOnly CheckedOn,
    bool KeptEarlier);

/// <param name="Answers">Each as the server sent it, in <c>saveSeal</c>. The page sends more in more calls.</param>
public sealed record SaveConversationRequest(IReadOnlyList<SealedAnswer> Answers)
{
    /// <summary>Long answers reach the limit on a body (BodyLimits.Conversation) before there are this many.</summary>
    public const int MostAnswers = 10;
}

/// <summary>Our short result of one saved car.</summary>
/// <param name="CheckedOn">
/// The UK day of the check. Null when only a conversation about this car is saved, so there is no result yet.
/// </param>
public sealed record SavedCarItem(
    string RegistrationNumber,
    string? Make,
    string? Model,
    DateOnly? MotExpiryDate,
    DateOnly? CheckedOn,
    int SavedAnswers);

/// <param name="Cars">The newest first.</param>
/// <param name="HasMore">True when older cars are saved too. They show when a newer one is deleted.</param>
public sealed record SavedCarsResponse(IReadOnlyList<SavedCarItem> Cars, bool HasMore, int AnswersWithNoCar);

/// <param name="Answer">The words that the person saw.</param>
public sealed record SavedAnswerItem(
    string Question,
    string Answer,
    string AgentName,
    string ReasonCode,
    string Status,
    bool RequiresHumanApproval,
    string? DraftLetter,
    DateTimeOffset AskedAt);

/// <param name="Answers">The newest 200, the oldest of them first.</param>
/// <param name="HasMore">True when older answers are saved too. <c>Car.SavedAnswers</c> counts them all.</param>
public sealed record OpenCarResponse(SavedCarItem Car, IReadOnlyList<SavedAnswerItem> Answers, bool HasMore);

/// <param name="Answers">The newest 200, the oldest of them first.</param>
/// <param name="SavedAnswers">All that are saved with no car.</param>
public sealed record SavedAnswersResponse(IReadOnlyList<SavedAnswerItem> Answers, int SavedAnswers, bool HasMore);

/// <summary>
/// The body of a call that needs nothing: <c>{}</c>. A call that reads its body refuses a large one, and a form on
/// another site cannot send JSON.
/// </summary>
public sealed record NoFields;

/// <summary>Put on an endpoint whose replies no browser or cache may keep.</summary>
public sealed record NotKept;

public sealed record SampleCarsResponse(IReadOnlyList<string> Plates);

public sealed record CraCheckRequest(
    DateOnly PurchaseDate,
    DateOnly FaultReportedDate,
    [property: JsonRequired] SellerType SellerType,
    [property: JsonRequired] PaymentMethod PaymentMethod,
    decimal? CashPriceGbp = null);
