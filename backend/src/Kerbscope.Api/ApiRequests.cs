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

/// <param name="ShortAnswer">
/// Our short answer, from the code of our own web server (buyerAnswer.ts). Only a code from our list is taken, so no
/// words of anybody else can be kept.
/// </param>
public sealed record SaveCarRequest(string RegistrationNumber, ShortAnswer? ShortAnswer = null);

/// <summary>Why a save was refused, in words for the person and a code for the page (<see cref="CaseSaving"/>).</summary>
public sealed record SaveRefusal(string Error, string Code);

/// <summary>What is saved for one car. It has no records from DVLA or DVSA.</summary>
/// <param name="Colour">From the server's own check. Null when it is not known, and so is the shape.</param>
/// <param name="KeptEarlier">True when DVSA did not answer, so an earlier save stayed as it was, with its answer.</param>
public sealed record SaveCarResponse(
    string RegistrationNumber,
    string? Make,
    string? Model,
    DateOnly? MotExpiryDate,
    DateOnly CheckedOn,
    string? Colour,
    string? BodyArchetype,
    ShortAnswer? ShortAnswer,
    bool KeptEarlier);

/// <param name="ConversationId">Made by the browser, once for each conversation. Every call for it sends the same.</param>
/// <param name="Answers">Each as the server sent it, in <c>saveSeal</c>. The page sends more in more calls.</param>
public sealed record SaveConversationRequest(Guid? ConversationId, IReadOnlyList<SealedAnswer> Answers)
{
    /// <summary>Long answers reach the limit on a body (BodyLimits.Conversation) before there are this many.</summary>
    public const int MostAnswers = 10;
}

public sealed record DeleteConversationRequest(Guid? ConversationId);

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
    string? Colour,
    string? BodyArchetype,
    ShortAnswer? ShortAnswer,
    int SavedAnswers);

/// <param name="Cars">The newest first, with every saved car.</param>
/// <param name="HasMore">
/// True when there are more cars with only a conversation than the list holds. They show when a newer one is deleted.
/// </param>
public sealed record SavedCarsResponse(IReadOnlyList<SavedCarItem> Cars, bool HasMore, int AnswersWithNoCar);

/// <param name="ConversationId">For delete-conversation. Null in an answer from before conversations had an id.</param>
/// <param name="Answer">The words that the person saw.</param>
public sealed record SavedAnswerItem(
    Guid? ConversationId,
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
