using System.Data.Common;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.SpecialistAgents;
using Kerbscope.Core.Interfaces;

namespace Kerbscope.Api;

/// <summary>Saves a result for a signed-in person, and never lets a failed save take the result away.</summary>
public static class CaseSaving
{
    /// <summary>The person waits for the save, so a database that does not answer gets only this long.</summary>
    private static readonly TimeSpan LongestWait = TimeSpan.FromSeconds(5);

    /// <summary>The name that the page uses for the recall card.</summary>
    private const string RecallCardNote = "Safety recalls";
    private const string RecallCardReason = "recall-card";

    /// <summary>
    /// Saves what the person saw. The recall card is made in the page, so a short note stands for it, and not
    /// the answer that it replaced (#364).
    /// </summary>
    public static async Task TrySaveAnswerAsync(
        IVehicleCaseMemoryStore store,
        string ownerId,
        AgentRunRequest request,
        AgentRunResult result,
        ILogger logger,
        CancellationToken ct)
    {
        var isCard = result.ShowsRecallCard;
        if (AsksForMore(request, result) || (!isCard && !AgentRunStatuses.IsAnswer(result.Status)))
        {
            return;
        }

        var run = new VehicleCaseRunRecord(
            result.RunId,
            ownerId,
            request.RegistrationNumber ?? string.Empty,
            result.Handoff.ToAgentId,
            result.Handoff.ToAgent,
            result.Handoff.Intent,
            isCard ? RecallCardReason : result.Handoff.ReasonCode,
            isCard ? AgentRunStatuses.Completed : result.Status,
            request.Message.Trim(),
            isCard ? RecallCardNote : result.Summary,
            !isCard && result.RequiresHumanApproval,
            isCard ? null : result.DraftLetter,
            DateTimeOffset.UtcNow);
        await TrySaveAsync(limit => store.AppendAgentRunAsync(run, limit), logger, ct);
    }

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

    /// <summary>Only the kind of error is logged, because its text can hold a number plate or a question.</summary>
    public static async Task TrySaveAsync(Func<CancellationToken, Task> save, ILogger logger, CancellationToken ct)
    {
        try
        {
            // A frozen database can take a minute to react to the token, so the wait has its own limit.
            await SaveAsync(save, ct).WaitAsync(LongestWait, ct);
        }
        catch (Exception error)
        {
            // After a cancel, only the cancel goes on. The save's own error can hold private text.
            ct.ThrowIfCancellationRequested();
            // "May", because the database can finish the write after we stop waiting.
            logger.LogError(
                "A result may not have been saved ({ExceptionType} {SqlState}).",
                error.GetType().Name,
                (error as DbException)?.SqlState);
        }
    }

    /// <summary>Can outlive the wait, so it keeps its own token until it ends.</summary>
    private static async Task SaveAsync(Func<CancellationToken, Task> save, CancellationToken ct)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limit.CancelAfter(LongestWait);
        await save(limit.Token);
    }
}
