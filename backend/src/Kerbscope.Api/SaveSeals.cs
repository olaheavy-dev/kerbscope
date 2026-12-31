using System.Security.Cryptography;
using System.Text.Json;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.Api;

/// <summary>
/// Seals what a save of an answer would keep, and later proves that it is unchanged (#563). The key is made when
/// the server starts and is only ever in its memory, so a restart ends every seal.
/// </summary>
public sealed class SaveSeals(TimeProvider clock)
{
    /// <summary>Change it when the meaning of a sealed field changes.</summary>
    private const int Version = 1;

    /// <summary>The name that the page uses for the recall card.</summary>
    private const string RecallCardNote = "Safety recalls";
    private const string RecallCardReason = "recall-card";

    /// <summary>As many as the plate box takes (maxLength in PlateInput.tsx), which no plate needs.</summary>
    public const int LongestPlate = 10;

    private static readonly TimeSpan LongestGood = TimeSpan.FromHours(24);

    private readonly byte[] _key = RandomNumberGenerator.GetBytes(32);

    /// <summary>
    /// The result with its seal, when it may be saved. The recall card is made in the page, so a short note stands
    /// for it, and not the answer that it replaced (#364).
    /// </summary>
    public AgentRunResult Seal(AgentRunRequest request, AgentRunResult result)
    {
        var isCard = result.ShowsRecallCard;
        if (AsksForMore(request, result) || (!isCard && !AgentRunStatuses.IsAnswer(result.Status)))
        {
            return result;
        }

        var answer = new SealedAnswer(
            clock.GetUtcNow(),
            result.RunId,
            JevVerifiers.NormaliseRegistration(request.RegistrationNumber ?? string.Empty),
            request.Message.Trim(),
            result.Handoff.ToAgentId,
            result.Handoff.ToAgent,
            result.Handoff.Intent,
            isCard ? RecallCardReason : result.Handoff.ReasonCode,
            isCard ? AgentRunStatuses.Completed : result.Status,
            isCard ? RecallCardNote : WordsSeen(result),
            !isCard && result.RequiresHumanApproval,
            isCard ? null : result.DraftLetter,
            Seal: string.Empty);
        // PostgreSQL cannot keep the null letter, and one such answer would stop a whole save. It could not keep a very
        // long plate either. A plate has only letters and figures here.
        if (answer.Question.Contains('\0') || answer.RegistrationNumber.Length > LongestPlate)
        {
            return result;
        }

        return result with { SaveSeal = answer with { Seal = Convert.ToBase64String(Mac(answer)) } };
    }

    /// <summary>The earlier fact under an answer is not in its summary (#590). The person's own words are not here either.</summary>
    private static string WordsSeen(AgentRunResult result) =>
        result.Earlier is { ComesFirst: false } earlier ? $"{result.Summary}\n{earlier.Words}" : result.Summary;

    /// <summary>True when this server made the seal over exactly these fields, at most 24 hours ago.</summary>
    public bool IsGood(SealedAnswer answer)
    {
        ArgumentNullException.ThrowIfNull(answer);
        Span<byte> sent = stackalloc byte[HMACSHA256.HashSizeInBytes];
        return answer.Seal is not null
            && Convert.TryFromBase64String(answer.Seal, sent, out var length)
            && length == sent.Length
            && CryptographicOperations.FixedTimeEquals(sent, Mac(answer))
            && clock.GetUtcNow() - answer.MadeAt <= LongestGood;
    }

    /// <summary>Over JSON, which keeps the fields apart and takes in every one of them.</summary>
    private byte[] Mac(SealedAnswer answer) => HMACSHA256.HashData(
        _key, JsonSerializer.SerializeToUtf8Bytes(new { Version, Answer = answer with { Seal = string.Empty } }));

    /// <summary>
    /// True when the page shows a form, or asks which car it is, and not an answer. Keep this the same as replyFor in
    /// frontend/src/components/chat/ChatPage.tsx.
    /// </summary>
    private static bool AsksForMore(AgentRunRequest request, AgentRunResult result) =>
        result.VerificationReasonCode is "missing-quote-items" or "missing-cra-input"
        || (string.IsNullOrWhiteSpace(request.RegistrationNumber)
            && (result.ShowsRecallCard
                || (result.Status == AgentRunStatuses.EvidenceUnavailable
                    && result.Handoff.ToAgentId == KerbscopeAgentCatalog.MotHistoryAnalystId)));
}
