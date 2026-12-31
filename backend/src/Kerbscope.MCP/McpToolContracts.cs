using System.Text.Json.Serialization;
using Kerbscope.Core.Models;
using Kerbscope.Core.Rag;

namespace Kerbscope.MCP;

/// <summary>
/// Structured MCP tool result contracts. Every record explicitly serializes nullable Error
/// properties so MCP output schemas remain consistent whether a call succeeds or fails.
/// </summary>
public sealed record DvlaLookupToolResult(
    bool Found,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] DvlaVehicleRecord? Vehicle,
    string Source,
    string Licence,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? Error);

public sealed record DvsaMotHistoryToolResult(
    bool Found,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] DvsaMotProfile? Profile,
    int TestCount,
    string Source,
    string Licence,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? Error);

public sealed record ObdMotEvidenceDto(
    string SectionRef,
    string Title,
    string Content,
    RagCitation Citation);

public sealed record ObdLookupToolResult(
    bool Found,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] ObdCodeEntry? Entry,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] ObdMotEvidenceDto? MotEvidence,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? Error);

/// <param name="ShortWords">
/// The part of the passage that the question is about, in short words that a person approved. Null when it has none.
/// </param>
/// <param name="Where">Where in the UK the passage applies, when that is not all of it.</param>
/// <param name="Links">Official pages to open next, such as a checker.</param>
/// <param name="FreeAdvice">Words that stand before the free advice service of each nation.</param>
public sealed record KnowledgeHitDto(
    string SectionRef,
    string Collection,
    string Title,
    string Content,
    double Score,
    RagCitation Citation,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? ShortWords,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? Where = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] IReadOnlyList<PassageLink>? Links = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? FreeAdvice = null);

public sealed record KnowledgeSearchToolResult(
    string Query,
    IReadOnlyList<KnowledgeHitDto> Hits,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? Error);

public sealed record MileageUlezToolResult(
    bool Found,
    string RegistrationNumber,
    string MileageVerificationStatus,
    int UsableOdometerReadings,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] MileageAndUlezReport? Report,
    string VehicleSource,
    string MotSource,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? Error,
    bool MotHistoryRead = false,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? MileageGap = null);

public sealed record QuoteMathToolResult(
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] QuoteMathReport? Report,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? Error);

public sealed record CraEligibilityToolResult(
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] CraEligibilityReport? Report,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? Error);

public sealed record FinanceToolResult(
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] FinanceCheckReport? Report,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? Error);
