using System.Text.RegularExpressions;
using Kerbside.Agents.SpecialistAgents;
using Kerbside.Core.Rag;
using Kerbside.MCP;

namespace Kerbside.Agents.Harness;

/// <summary>
/// Shared governed execution harness for all Kerbside specialists (Module 11 pattern).
/// Enforces runtime budgets, conversation limits, HITL policy guards, least-privilege MCP tool
/// intersections, fail-closed preflight checks, and deterministic JEV tool verification.
/// </summary>
public sealed partial class KerbsideAgentHarness(
    AgentHarnessOptions harnessOptions,
    McpOptions mcpOptions,
    UkVehicleDataMcpTools dataTools,
    CarVerifierMcpTools verifierTools,
    IEnumerable<IAgentRunObserver> observers) : IKerbsideAgentHarness
{
    private static readonly string[] AutonomousExternalActionPhrases =
    [
        "send this email",
        "send the email",
        "email the dealer directly",
        "email the dealer now",
        "send directly to the dealer",
        "submit to the ombudsman automatically",
        "bypass approval"
    ];

    [GeneratedRegex(@"\b[PBCU][0-9]{4}\b", RegexOptions.IgnoreCase | RegexOptions.Compiled)]
    private static partial Regex ObdCodeRegex();

    public IReadOnlyList<string> ResolveEffectiveTools(AgentDefinition agent)
    {
        if (!mcpOptions.Enabled)
        {
            return [];
        }

        var serverAllowed = new HashSet<string>(mcpOptions.AllowedTools, StringComparer.Ordinal);
        return agent.AllowedTools
            .Where(serverAllowed.Contains)
            .OrderBy(t => t, StringComparer.Ordinal)
            .Take(harnessOptions.MaximumAvailableTools)
            .ToArray();
    }

    public async Task<AgentRunResult> RunAsync(
        AgentDefinition agent,
        AgentHandoff handoff,
        AgentRunRequest request,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(agent);
        ArgumentNullException.ThrowIfNull(handoff);
        ArgumentNullException.ThrowIfNull(request);

        var runId = Guid.NewGuid();
        var events = new List<AgentRunEvent>();
        var receipts = new List<AgentToolReceipt>();
        var citations = new List<RagCitation>();
        var effectiveTools = ResolveEffectiveTools(agent);
        var effectiveSet = new HashSet<string>(effectiveTools, StringComparer.Ordinal);

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(harnessOptions.MaximumRunDurationSeconds));
        var ct = timeoutCts.Token;

        async Task EmitAsync(string eventType, IReadOnlyDictionary<string, object?> data)
        {
            var evt = new AgentRunEvent(runId, agent.Name, eventType, DateTimeOffset.UtcNow, data);
            events.Add(evt);
            foreach (var observer in observers)
            {
                await observer.OnEventAsync(evt, ct);
            }
        }

        await EmitAsync(AgentRunEventTypes.Started, new Dictionary<string, object?>
        {
            ["agentId"] = agent.Id
        });

        await EmitAsync(AgentRunEventTypes.HandoffPublished, new Dictionary<string, object?>
        {
            ["fromAgent"] = handoff.FromAgent,
            ["toAgent"] = handoff.ToAgent,
            ["intent"] = handoff.Intent,
            ["reasonCode"] = handoff.ReasonCode
        });

        // 0. Harness enabled gate (fail closed when disabled)
        if (!harnessOptions.Enabled)
        {
            await EmitAsync(AgentRunEventTypes.PolicyBlocked, new Dictionary<string, object?>
            {
                ["reason"] = "harness-disabled"
            });

            return new AgentRunResult(
                runId,
                handoff,
                AgentRunStatuses.PolicyBlocked,
                "The Kerbside agent harness is disabled by server configuration.",
                effectiveTools,
                receipts,
                citations,
                RequiresHumanApproval: false,
                ApprovalNote: null,
                events);
        }

        // 1. Conversation size budget check
        var historyCount = request.History?.Count ?? 0;
        if (historyCount > harnessOptions.MaximumConversationMessages)
        {
            await EmitAsync(AgentRunEventTypes.PolicyBlocked, new Dictionary<string, object?>
            {
                ["reason"] = "conversation-limit-exceeded",
                ["limit"] = harnessOptions.MaximumConversationMessages
            });

            return new AgentRunResult(
                runId,
                handoff,
                AgentRunStatuses.PolicyBlocked,
                $"Conversation exceeds the server limit of {harnessOptions.MaximumConversationMessages} messages. Start a fresh case thread to continue.",
                effectiveTools,
                receipts,
                citations,
                RequiresHumanApproval: false,
                ApprovalNote: null,
                events);
        }

        // 2. HITL policy block for autonomous external actions (sending emails / contacting dealers)
        var lowerMessage = (request.Message ?? string.Empty).ToLowerInvariant();
        if (AutonomousExternalActionPhrases.Any(p => lowerMessage.Contains(p, StringComparison.Ordinal)))
        {
            await EmitAsync(AgentRunEventTypes.PolicyBlocked, new Dictionary<string, object?>
            {
                ["reason"] = "external-action-requires-hitl"
            });

            return new AgentRunResult(
                runId,
                handoff,
                AgentRunStatuses.PolicyBlocked,
                "Kerbside never sends emails or contacts dealers automatically. Ask to draft a rejection or escalation letter instead so you can review and send it yourself.",
                effectiveTools,
                receipts,
                citations,
                RequiresHumanApproval: true,
                ApprovalNote: "External correspondence requires explicit human review and manual dispatch.",
                events);
        }

        await EmitAsync(AgentRunEventTypes.ContextCreated, new Dictionary<string, object?>
        {
            ["effectiveToolCount"] = effectiveTools.Count,
            ["maxToolIterations"] = harnessOptions.MaximumToolIterations
        });

        // 3. Specialist execution with fail-closed preflight checks
        var summaryParts = new List<string>();
        var requiresHumanApproval = agent.Id == KerbsideAgentCatalog.AdvocateLetterDrafterId;
        string? approvalNote = requiresHumanApproval
            ? "Draft prepared for human review. Verify dates, amounts, and recipient details before sending."
            : null;

        if (agent.Id == KerbsideAgentCatalog.MechanicQuoteAuditorId && request.QuoteItems is { Count: > 0 })
        {
            if (!effectiveSet.Contains("verify_quote_math"))
            {
                return await FailClosedAsync(
                    runId, handoff, effectiveTools, receipts, citations, events, EmitAsync,
                    "Required tool 'verify_quote_math' is not enabled in the current MCP allowlist.");
            }

            var quoteResult = await verifierTools.VerifyQuoteMathAsync(request.QuoteItems);
            var ok = quoteResult.Report is not null && quoteResult.Error is null;
            var summary = ok
                ? $"Subtotal £{quoteResult.Report!.SubtotalExVatGbp:F2} ex-VAT, VAT £{quoteResult.Report.VatAmountGbp:F2}, Total £{quoteResult.Report.TotalIncVatGbp:F2} inc-VAT (potential savings £{quoteResult.Report.PotentialSavingsIncVatGbp:F2} inc-VAT on unmatched items)."
                : quoteResult.Error ?? "Quote verification failed.";

            receipts.Add(new AgentToolReceipt("verify_quote_math", ok, summary, DateTimeOffset.UtcNow));
            await EmitAsync(AgentRunEventTypes.ToolExecuted, new Dictionary<string, object?>
            {
                ["toolName"] = "verify_quote_math",
                ["succeeded"] = ok
            });
            summaryParts.Add(summary);
        }

        if ((agent.Id == KerbsideAgentCatalog.ConsumerRightsSpecialistId ||
             agent.Id == KerbsideAgentCatalog.AdvocateLetterDrafterId) &&
            request.CraInput is not null)
        {
            if (!effectiveSet.Contains("verify_cra_eligibility"))
            {
                return await FailClosedAsync(
                    runId, handoff, effectiveTools, receipts, citations, events, EmitAsync,
                    "Required tool 'verify_cra_eligibility' is not enabled in the current MCP allowlist.");
            }

            var craResult = await verifierTools.VerifyCraEligibilityAsync(
                request.CraInput.PurchaseDate.ToString("yyyy-MM-dd"),
                request.CraInput.FaultReportedDate.ToString("yyyy-MM-dd"),
                request.CraInput.SellerType,
                request.CraInput.PaymentMethod);

            var ok = craResult.Report is not null && craResult.Error is null;
            var summary = ok
                ? $"{craResult.Report!.Tier} ({craResult.Report.StatutoryCitation}): {craResult.Report.Summary}"
                : craResult.Error ?? "CRA eligibility verification failed.";

            receipts.Add(new AgentToolReceipt("verify_cra_eligibility", ok, summary, DateTimeOffset.UtcNow));
            await EmitAsync(AgentRunEventTypes.ToolExecuted, new Dictionary<string, object?>
            {
                ["toolName"] = "verify_cra_eligibility",
                ["succeeded"] = ok
            });
            summaryParts.Add(summary);
        }

        if (!string.IsNullOrWhiteSpace(request.RegistrationNumber) &&
            (agent.Id == KerbsideAgentCatalog.MotHistoryAnalystId ||
             agent.Id == KerbsideAgentCatalog.AdvocateLetterDrafterId))
        {
            if (!effectiveSet.Contains("dvla_ves_lookup"))
            {
                return await FailClosedAsync(
                    runId, handoff, effectiveTools, receipts, citations, events, EmitAsync,
                    "Required tool 'dvla_ves_lookup' is not enabled in the current MCP allowlist.");
            }

            var dvlaResult = await dataTools.DvlaVesLookupAsync(request.RegistrationNumber, ct);
            var dvlaSummary = dvlaResult.Found && dvlaResult.Vehicle is not null
                ? $"DVLA ({dvlaResult.Source}): {dvlaResult.Vehicle.YearOfManufacture} {dvlaResult.Vehicle.Make} {dvlaResult.Vehicle.Model}, {dvlaResult.Vehicle.FuelType}, {dvlaResult.Vehicle.EuroStatus}, Tax {dvlaResult.Vehicle.TaxStatus}."
                : dvlaResult.Error ?? "Vehicle not found in DVLA provider.";

            receipts.Add(new AgentToolReceipt("dvla_ves_lookup", dvlaResult.Found, dvlaSummary, DateTimeOffset.UtcNow));
            await EmitAsync(AgentRunEventTypes.ToolExecuted, new Dictionary<string, object?>
            {
                ["toolName"] = "dvla_ves_lookup",
                ["succeeded"] = dvlaResult.Found
            });
            summaryParts.Add(dvlaSummary);

            if (agent.Id == KerbsideAgentCatalog.MotHistoryAnalystId &&
                dvlaResult.Found &&
                effectiveSet.Contains("verify_mileage_and_ulez") &&
                receipts.Count < harnessOptions.MaximumToolIterations)
            {
                var verifyResult = await verifierTools.VerifyMileageAndUlezAsync(request.RegistrationNumber, ct);
                var verifySummary = verifyResult.Found && verifyResult.Report is not null
                    ? $"JEV verification: {verifyResult.MileageVerificationStatus} ({verifyResult.UsableOdometerReadings} readings); ULEZ: {verifyResult.Report.UlezReason}"
                    : verifyResult.Error ?? "Mileage and ULEZ verification unavailable.";

                receipts.Add(new AgentToolReceipt("verify_mileage_and_ulez", verifyResult.Found, verifySummary, DateTimeOffset.UtcNow));
                await EmitAsync(AgentRunEventTypes.ToolExecuted, new Dictionary<string, object?>
                {
                    ["toolName"] = "verify_mileage_and_ulez",
                    ["succeeded"] = verifyResult.Found
                });
                summaryParts.Add(verifySummary);
            }
        }

        // Check for OBD-II code in message when tool is allowed
        var obdMatch = ObdCodeRegex().Match(request.Message ?? string.Empty);
        if (obdMatch.Success &&
            effectiveSet.Contains("lookup_obd_code") &&
            receipts.Count < harnessOptions.MaximumToolIterations)
        {
            var obdResult = await dataTools.LookupObdCodeAsync(obdMatch.Value, ct);
            var obdSummary = obdResult.Found && obdResult.Entry is not null
                ? $"OBD {obdResult.Entry.Code} ({obdResult.Entry.StandardSource}): {obdResult.Entry.Description}."
                : obdResult.Error ?? $"OBD code {obdMatch.Value} not found.";

            receipts.Add(new AgentToolReceipt("lookup_obd_code", obdResult.Found, obdSummary, DateTimeOffset.UtcNow));
            await EmitAsync(AgentRunEventTypes.ToolExecuted, new Dictionary<string, object?>
            {
                ["toolName"] = "lookup_obd_code",
                ["succeeded"] = obdResult.Found
            });
            if (obdResult.MotEvidence is not null)
            {
                citations.Add(obdResult.MotEvidence.Citation);
            }
            summaryParts.Add(obdSummary);
        }

        // Grounded OGL 3.0 knowledge retrieval when allowed and message is non-empty
        if (effectiveSet.Contains("search_uk_knowledge") &&
            !string.IsNullOrWhiteSpace(request.Message) &&
            receipts.Count < harnessOptions.MaximumToolIterations)
        {
            var kbResult = await dataTools.SearchUkKnowledgeAsync(request.Message, topK: 2, ct);
            var ok = kbResult.Error is null && kbResult.Hits.Count > 0;
            var kbSummary = ok
                ? $"Retrieved {kbResult.Hits.Count} grounded OGL 3.0 passage(s): {string.Join(", ", kbResult.Hits.Select(h => h.SectionRef))}."
                : "No matching passages in the seeded UK knowledge corpus.";

            receipts.Add(new AgentToolReceipt("search_uk_knowledge", ok, kbSummary, DateTimeOffset.UtcNow));
            await EmitAsync(AgentRunEventTypes.ToolExecuted, new Dictionary<string, object?>
            {
                ["toolName"] = "search_uk_knowledge",
                ["succeeded"] = ok
            });

            foreach (var hit in kbResult.Hits)
            {
                if (!citations.Any(c => string.Equals(c.SectionRef, hit.Citation.SectionRef, StringComparison.Ordinal)))
                {
                    citations.Add(hit.Citation);
                }
            }

            if (summaryParts.Count == 0 && ok)
            {
                summaryParts.Add($"{kbResult.Hits[0].SectionRef} ({kbResult.Hits[0].Title}): {kbResult.Hits[0].Content}");
            }
        }

        if (receipts.Count == 0)
        {
            return await FailClosedAsync(
                runId, handoff, effectiveTools, receipts, citations, events, EmitAsync,
                "No allowlisted evidence tools were available to ground a response for this request.");
        }

        await EmitAsync(AgentRunEventTypes.VerificationCompleted, new Dictionary<string, object?>
        {
            ["toolReceipts"] = receipts.Count,
            ["citations"] = citations.Count
        });

        await EmitAsync(AgentRunEventTypes.Completed, new Dictionary<string, object?>
        {
            ["status"] = AgentRunStatuses.Completed
        });

        return new AgentRunResult(
            runId,
            handoff,
            AgentRunStatuses.Completed,
            string.Join(" ", summaryParts),
            effectiveTools,
            receipts,
            citations,
            requiresHumanApproval,
            approvalNote,
            events);
    }

    private static async Task<AgentRunResult> FailClosedAsync(
        Guid runId,
        AgentHandoff handoff,
        IReadOnlyList<string> effectiveTools,
        IReadOnlyList<AgentToolReceipt> receipts,
        IReadOnlyList<RagCitation> citations,
        IReadOnlyList<AgentRunEvent> events,
        Func<string, IReadOnlyDictionary<string, object?>, Task> emitAsync,
        string reason)
    {
        await emitAsync(AgentRunEventTypes.EvidenceUnavailable, new Dictionary<string, object?>
        {
            ["reason"] = reason
        });

        return new AgentRunResult(
            runId,
            handoff,
            AgentRunStatuses.EvidenceUnavailable,
            reason,
            effectiveTools,
            receipts,
            citations,
            RequiresHumanApproval: false,
            ApprovalNote: null,
            events);
    }
}
