using System.Text;
using System.Text.RegularExpressions;
using Kerbside.Agents.Llm;
using Kerbside.Agents.SpecialistAgents;
using Kerbside.Core.Models;
using Kerbside.Core.Rag;
using Kerbside.MCP;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;

namespace Kerbside.Agents.Harness;

/// <summary>
/// Shared governed execution harness for all Kerbside specialists (Module 11 pattern).
/// Enforces runtime budgets, conversation limits, HITL policy guards, least-privilege MCP tool
/// intersections, centralized tool-iteration budgets, fail-closed preflight and result checks,
/// and deterministic JEV tool verification.
/// </summary>
public sealed partial class KerbsideAgentHarness(
    AgentHarnessOptions harnessOptions,
    McpOptions mcpOptions,
    UkVehicleDataMcpTools dataTools,
    CarVerifierMcpTools verifierTools,
    IEnumerable<IAgentRunObserver> observers,
    IChatClient? chatClient = null,
    LlmOptions? llmOptions = null,
    ILogger<KerbsideAgentHarness>? logger = null) : IKerbsideAgentHarness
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
        CancellationToken cancellationToken = default,
        Func<AgentRunEvent, CancellationToken, ValueTask>? onEvent = null)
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
            if (onEvent is not null)
            {
                await onEvent(evt, ct);
            }
        }

        bool CanInvokeTool(string toolName, out string? blockReason)
        {
            if (!effectiveSet.Contains(toolName))
            {
                blockReason = $"Required tool '{toolName}' is not enabled in the current MCP allowlist.";
                return false;
            }

            if (receipts.Count >= harnessOptions.MaximumToolIterations)
            {
                blockReason = $"Tool iteration budget ({harnessOptions.MaximumToolIterations}) exhausted before invoking '{toolName}'.";
                return false;
            }

            blockReason = null;
            return true;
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

        var summaryParts = new List<string>();
        var retrievedPassages = new List<(string SectionRef, string Title, string Content, string CanonicalUrl, string Licence)>();
        CraEligibilityReport? verifiedCraReport = null;
        QuoteMathReport? verifiedQuoteReport = null;
        MileageAndUlezReport? verifiedMileageReport = null;
        string? verifiedMileageStatus = null;
        DvsaMotProfile? verifiedMotProfile = null;
        ObdCodeEntry? verifiedObdEntry = null;
        DvlaVehicleRecord? verifiedVehicle = null;

        // 3a. Mechanic Quote Auditor branch (verify_quote_math required; ask for line items if missing without calling AI)
        if (agent.Id == KerbsideAgentCatalog.MechanicQuoteAuditorId)
        {
            if (request.QuoteItems is null || request.QuoteItems.Count == 0)
            {
                return await FailClosedAsync(
                    runId,
                    handoff,
                    effectiveTools,
                    receipts,
                    citations,
                    events,
                    EmitAsync,
                    "To audit a mechanic quote and verify 20% UK VAT deterministically, please provide the quote line items (description and ex-VAT amount for each item).",
                    "missing-quote-items");
            }

            if (!CanInvokeTool("verify_quote_math", out var reason))
            {
                return await FailClosedAsync(runId, handoff, effectiveTools, receipts, citations, events, EmitAsync, reason!);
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

            if (!ok)
            {
                return await FailClosedAsync(runId, handoff, effectiveTools, receipts, citations, events, EmitAsync, summary);
            }

            verifiedQuoteReport = quoteResult.Report;
            summaryParts.Add(summary);
        }

        // A private or unclear seller gets a fixed explanation: no letter, no dealer law passages, and no
        // LLM text that could claim dealer remedies (#53).
        var sellerStatus = agent.Id is KerbsideAgentCatalog.ConsumerRightsSpecialistId or KerbsideAgentCatalog.AdvocateLetterDrafterId
            ? SellerCheck.Check(request.Message, request.CraInput)
            : SellerStatus.NotPrivate;
        var dealerRemediesAllowed = sellerStatus == SellerStatus.NotPrivate;
        if (!dealerRemediesAllowed)
        {
            citations.Add(SellerCheck.TraderScopeCitation);
        }

        if (sellerStatus == SellerStatus.Unclear)
        {
            summaryParts.Add(SellerCheck.UnclearExplanation);
        }

        // 3b. Consumer Rights Specialist & Advocate Letter Drafter CRA check
        // Ask for dates & seller type if missing on Consumer Rights Specialist without calling AI (#52).
        if (agent.Id == KerbsideAgentCatalog.ConsumerRightsSpecialistId &&
            dealerRemediesAllowed &&
            request.CraInput is null)
        {
            return await FailClosedAsync(
                runId,
                handoff,
                effectiveTools,
                receipts,
                citations,
                events,
                EmitAsync,
                "To verify your UK Consumer Rights Act 2015 window deterministically, please provide the purchase date, the date the fault was reported, the seller type (Dealer or Private), and the payment method.",
                "missing-cra-input");
        }
        if ((agent.Id == KerbsideAgentCatalog.ConsumerRightsSpecialistId ||
             agent.Id == KerbsideAgentCatalog.AdvocateLetterDrafterId) &&
            sellerStatus != SellerStatus.Unclear &&
            request.CraInput is not null)
        {
            if (!CanInvokeTool("verify_cra_eligibility", out var reason))
            {
                return await FailClosedAsync(runId, handoff, effectiveTools, receipts, citations, events, EmitAsync, reason!);
            }

            var craResult = await verifierTools.VerifyCraEligibilityAsync(
                request.CraInput.PurchaseDate.ToString("yyyy-MM-dd"),
                request.CraInput.FaultReportedDate.ToString("yyyy-MM-dd"),
                request.CraInput.SellerType,
                request.CraInput.PaymentMethod);

            var ok = craResult.Report is not null && craResult.Error is null;
            var summary = ok
                ? $"{craResult.Report!.StatutoryCitation}: {craResult.Report.Summary}"
                : craResult.Error ?? "CRA eligibility verification failed.";

            receipts.Add(new AgentToolReceipt("verify_cra_eligibility", ok, summary, DateTimeOffset.UtcNow));
            await EmitAsync(AgentRunEventTypes.ToolExecuted, new Dictionary<string, object?>
            {
                ["toolName"] = "verify_cra_eligibility",
                ["succeeded"] = ok
            });

            if (!ok)
            {
                return await FailClosedAsync(runId, handoff, effectiveTools, receipts, citations, events, EmitAsync, summary);
            }

            verifiedCraReport = craResult.Report;
            summaryParts.Add(summary);
        }

        // 3c. Vehicle DVLA lookup + required JEV mileage/ULEZ verification for MOT History Analyst
        if (!string.IsNullOrWhiteSpace(request.RegistrationNumber) &&
            (agent.Id == KerbsideAgentCatalog.MotHistoryAnalystId ||
             agent.Id == KerbsideAgentCatalog.AdvocateLetterDrafterId))
        {
            var dvlaRequired = agent.Id == KerbsideAgentCatalog.MotHistoryAnalystId;
            if (!CanInvokeTool("dvla_ves_lookup", out var dvlaBlockReason))
            {
                if (dvlaRequired)
                {
                    return await FailClosedAsync(runId, handoff, effectiveTools, receipts, citations, events, EmitAsync, dvlaBlockReason!);
                }
            }
            else
            {
                var dvlaResult = await dataTools.DvlaVesLookupAsync(request.RegistrationNumber, ct);
                var motExpirySuffix = dvlaResult.Vehicle?.MotExpiryDate is { } motExp
                    ? $" (expires {motExp:yyyy-MM-dd})"
                    : string.Empty;
                var dvlaSummary = dvlaResult.Found && dvlaResult.Vehicle is not null
                    ? $"DVLA ({dvlaResult.Source}): {dvlaResult.Vehicle.YearOfManufacture} {dvlaResult.Vehicle.Make} {dvlaResult.Vehicle.Model}, {dvlaResult.Vehicle.FuelType}, {dvlaResult.Vehicle.EuroStatus}, Tax {dvlaResult.Vehicle.TaxStatus}, MOT {dvlaResult.Vehicle.MotStatus}{motExpirySuffix}."
                    : dvlaResult.Error ?? "Vehicle not found in DVLA provider.";

                receipts.Add(new AgentToolReceipt("dvla_ves_lookup", dvlaResult.Found, dvlaSummary, DateTimeOffset.UtcNow));
                await EmitAsync(AgentRunEventTypes.ToolExecuted, new Dictionary<string, object?>
                {
                    ["toolName"] = "dvla_ves_lookup",
                    ["succeeded"] = dvlaResult.Found
                });

                if (!dvlaResult.Found)
                {
                    if (dvlaRequired)
                    {
                        return await FailClosedAsync(runId, handoff, effectiveTools, receipts, citations, events, EmitAsync, dvlaSummary);
                    }
                }
                else
                {
                    verifiedVehicle = dvlaResult.Vehicle;
                    summaryParts.Add(dvlaSummary);
                }
            }

            if (agent.Id == KerbsideAgentCatalog.MotHistoryAnalystId)
            {
                if (!CanInvokeTool("verify_mileage_and_ulez", out var verifyBlockReason))
                {
                    return await FailClosedAsync(runId, handoff, effectiveTools, receipts, citations, events, EmitAsync, verifyBlockReason!);
                }

                var verifyResult = await verifierTools.VerifyMileageAndUlezAsync(request.RegistrationNumber, ct);
                string verifySummary;
                if (verifyResult.Found && verifyResult.Report is not null)
                {
                    verifiedMileageReport = verifyResult.Report;
                    verifiedMileageStatus = verifyResult.MileageVerificationStatus;
                    var flagsText = verifyResult.Report.ClockingFlags.Count > 0
                        ? $" Flags: {string.Join(" ", verifyResult.Report.ClockingFlags)}"
                        : string.Empty;
                    verifySummary =
                        $"JEV verification (DVLA={verifyResult.VehicleSource}, DVSA={verifyResult.MotSource}): {verifyResult.MileageVerificationStatus} ({verifyResult.UsableOdometerReadings} readings);{flagsText} ULEZ: {verifyResult.Report.UlezReason}";
                }
                else
                {
                    verifySummary = verifyResult.Error ?? "Mileage and ULEZ verification unavailable.";
                }

                receipts.Add(new AgentToolReceipt("verify_mileage_and_ulez", verifyResult.Found, verifySummary, DateTimeOffset.UtcNow));
                await EmitAsync(AgentRunEventTypes.ToolExecuted, new Dictionary<string, object?>
                {
                    ["toolName"] = "verify_mileage_and_ulez",
                    ["succeeded"] = verifyResult.Found
                });

                if (!verifyResult.Found)
                {
                    return await FailClosedAsync(runId, handoff, effectiveTools, receipts, citations, events, EmitAsync, verifySummary);
                }

                summaryParts.Add(verifySummary);

                // Run optional DVSA MOT history enrichment only after required verification
                // so tight tool budgets (for example MaximumToolIterations = 2) still complete.
                if (CanInvokeTool("dvsa_mot_history", out _))
                {
                    var motResult = await dataTools.DvsaMotHistoryAsync(request.RegistrationNumber, ct);
                    var motSummary = motResult.Found && motResult.Profile is not null
                        ? BuildMotHistorySummary(motResult.Profile, motResult.Source)
                        : motResult.Error ?? "MOT history unavailable for this registration.";

                    receipts.Add(new AgentToolReceipt("dvsa_mot_history", motResult.Found, motSummary, DateTimeOffset.UtcNow));
                    await EmitAsync(AgentRunEventTypes.ToolExecuted, new Dictionary<string, object?>
                    {
                        ["toolName"] = "dvsa_mot_history",
                        ["succeeded"] = motResult.Found
                    });

                    if (motResult.Found && motResult.Profile is not null)
                    {
                        verifiedMotProfile = motResult.Profile;
                        if (verifiedVehicle is not null &&
                            string.Equals(verifiedVehicle.Model, "Unknown", StringComparison.OrdinalIgnoreCase) &&
                            !string.IsNullOrWhiteSpace(motResult.Profile.Model))
                        {
                            verifiedVehicle = verifiedVehicle with { Model = motResult.Profile.Model };
                        }

                        summaryParts.Add(motSummary);
                    }
                }
            }
        }

        // 3d. Optional OBD-II lookup when code appears in message and tool budget permits
        var obdMatch = ObdCodeRegex().Match(request.Message ?? string.Empty);
        if (obdMatch.Success && CanInvokeTool("lookup_obd_code", out _))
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
            if (obdResult.Found)
            {
                verifiedObdEntry = obdResult.Entry;
                summaryParts.Add(obdSummary);
            }
        }

        // 3e. Grounded knowledge retrieval when budget permits and message is non-empty
        var knowledgeSearchedWithoutHits = false;
        if (dealerRemediesAllowed && !string.IsNullOrWhiteSpace(request.Message) && CanInvokeTool("search_uk_knowledge", out _))
        {
            var kbResult = await dataTools.SearchUkKnowledgeAsync(request.Message, topK: 2, ct);
            if (SellerCheck.MentionsPrivateSale(request.Message) && sellerStatus == SellerStatus.NotPrivate && request.CraInput is null)
            {
                // History and quote answers can mention a private sale too: keep buyer rights law out of them.
                kbResult = kbResult with { Hits = [.. kbResult.Hits.Where(h => !SellerCheck.IsBuyerRightsSource(h.SectionRef))] };
            }

            var ok = kbResult.Error is null && kbResult.Hits.Count > 0;
            knowledgeSearchedWithoutHits = kbResult.Error is null && kbResult.Hits.Count == 0;
            var kbSummary = ok
                ? $"Retrieved {kbResult.Hits.Count} grounded knowledge passage(s): {string.Join(", ", kbResult.Hits.Select(h => $"{h.SectionRef} ({h.Citation.Licence})"))}."
                : "No matching source found in the UK automotive knowledge base for this question.";

            receipts.Add(new AgentToolReceipt("search_uk_knowledge", ok, kbSummary, DateTimeOffset.UtcNow));
            await EmitAsync(AgentRunEventTypes.ToolExecuted, new Dictionary<string, object?>
            {
                ["toolName"] = "search_uk_knowledge",
                ["succeeded"] = ok
            });

            foreach (var hit in kbResult.Hits)
            {
                retrievedPassages.Add((hit.SectionRef, hit.Title, hit.Content, hit.Citation.CanonicalUrl, hit.Citation.Licence));
                if (!citations.Any(c => string.Equals(c.SectionRef, hit.Citation.SectionRef, StringComparison.Ordinal)))
                {
                    citations.Add(hit.Citation);
                }
            }

            if (summaryParts.Count == 0 && ok)
            {
                summaryParts.Add($"{kbResult.Hits[0].SectionRef} [{kbResult.Hits[0].Citation.Licence}] ({kbResult.Hits[0].Title}): {kbResult.Hits[0].Content}");
            }
        }

        // 4. Require at least one successful evidence receipt before declaring Completed
        // (asking who the seller was is a fixed reply that needs no evidence)
        if (sellerStatus != SellerStatus.Unclear && !receipts.Any(r => r.Succeeded))
        {
            var unavailableMessage = knowledgeSearchedWithoutHits
                ? "No matching source found in the UK automotive knowledge base for this question. Ask about UK vehicle MOT or DVLA history, mechanic quotes, or UK car buyer rights."
                : "No allowlisted evidence tools succeeded to ground a response for this request.";
            return await FailClosedAsync(
                runId, handoff, effectiveTools, receipts, citations, events, EmitAsync,
                unavailableMessage);
        }

        // 5. Advocate Letter Drafter: synthesize reviewable letter text from verified evidence
        string? draftLetter = null;
        var requiresHumanApproval = false;
        string? approvalNote = null;

        if (agent.Id == KerbsideAgentCatalog.AdvocateLetterDrafterId && dealerRemediesAllowed)
        {
            draftLetter = BuildGroundedDraftLetter(request.CraInput, verifiedCraReport, verifiedVehicle, citations);
            requiresHumanApproval = true;
            approvalNote = BuildApprovalNote(request.CraInput, verifiedCraReport);
            summaryParts.Add(draftLetter);
        }

        var deterministicSummary = string.Join(" ", summaryParts);
        var finalSummary = deterministicSummary;
        var synthesisMode = "deterministic-fallback";
        string? modelId = null;
        var verification = new AnswerVerificationResult(true, "deterministic-tool-summary");

        // 5.5 Optional live LLM synthesis grounded strictly in verified tool receipts and citations.
        // Buffer and verify every claim against tool results and retrieved passages BEFORE emitting any AI text.
        if (chatClient is not null && dealerRemediesAllowed)
        {
            var synthesized = await TrySynthesizeWithLlmAsync(
                runId,
                agent,
                request,
                receipts,
                citations,
                retrievedPassages,
                draftLetter,
                ct);

            if (!string.IsNullOrWhiteSpace(synthesized.Text))
            {
                var evidenceCorpus = BuildVerificationEvidenceCorpus(
                    receipts,
                    retrievedPassages,
                    citations,
                    deterministicSummary,
                    draftLetter,
                    request.CraInput);

                var check = LlmAnswerVerifier.Verify(
                    synthesized.Text,
                    evidenceCorpus,
                    verifiedQuoteReport,
                    verifiedCraReport,
                    verifiedMileageReport,
                    verifiedMotProfile,
                    request.CraInput,
                    verifiedMileageStatus,
                    verifiedObdEntry);
                verification = check;
                if (check.Passed)
                {
                    finalSummary = synthesized.Text;
                    synthesisMode = synthesized.Mode;
                    modelId = synthesized.ModelId;
                }
            }
            else
            {
                verification = new AnswerVerificationResult(
                    false,
                    synthesized.FailureReasonCode ?? "llm-empty-response");
            }
        }

        await EmitAsync(AgentRunEventTypes.VerificationCompleted, new Dictionary<string, object?>
        {
            ["passed"] = verification.Passed,
            ["reasonCode"] = verification.ReasonCode,
            ["toolReceipts"] = receipts.Count,
            ["successfulReceipts"] = receipts.Count(r => r.Succeeded),
            ["citations"] = citations.Count,
            ["synthesisMode"] = synthesisMode,
            ["modelId"] = modelId
        });

        // Only emit AI text to the client after it has passed post-generation verification.
        if (verification.Passed && synthesisMode.StartsWith("llm-", StringComparison.Ordinal))
        {
            await EmitAsync(AgentRunEventTypes.TextDelta, new Dictionary<string, object?>
            {
                ["delta"] = finalSummary
            });
        }

        await EmitAsync(AgentRunEventTypes.Completed, new Dictionary<string, object?>
        {
            ["status"] = AgentRunStatuses.Completed,
            ["synthesisMode"] = synthesisMode,
            ["modelId"] = modelId,
            ["verificationPassed"] = verification.Passed,
            ["verificationReasonCode"] = verification.ReasonCode
        });

        return new AgentRunResult(
            runId,
            handoff,
            AgentRunStatuses.Completed,
            finalSummary,
            effectiveTools,
            receipts,
            citations,
            requiresHumanApproval,
            approvalNote,
            events,
            draftLetter,
            synthesisMode,
            modelId,
            verification.Passed,
            verification.ReasonCode);
    }

    private static string BuildVerificationEvidenceCorpus(
        IReadOnlyList<AgentToolReceipt> receipts,
        IReadOnlyList<(string SectionRef, string Title, string Content, string CanonicalUrl, string Licence)> retrievedPassages,
        IReadOnlyList<RagCitation> citations,
        string deterministicSummary,
        string? draftLetter,
        CraCheckInput? craInput)
    {
        var sb = new StringBuilder();
        foreach (var receipt in receipts.Where(r => r.Succeeded))
        {
            sb.AppendLine(receipt.Summary);
        }

        foreach (var passage in retrievedPassages)
        {
            sb.AppendLine(passage.SectionRef);
            sb.AppendLine(passage.Title);
            sb.AppendLine(passage.Content);
        }

        foreach (var citation in citations)
        {
            sb.AppendLine(citation.SectionRef);
            sb.AppendLine(citation.Title);
        }

        sb.AppendLine(deterministicSummary);
        if (!string.IsNullOrWhiteSpace(draftLetter))
        {
            sb.AppendLine(draftLetter);
        }

        if (craInput is not null)
        {
            sb.AppendLine(craInput.PurchaseDate.ToString("yyyy-MM-dd"));
            sb.AppendLine(craInput.FaultReportedDate.ToString("yyyy-MM-dd"));
        }

        return sb.ToString();
    }

    private async Task<(string? Text, string Mode, string? ModelId, string? FailureReasonCode)> TrySynthesizeWithLlmAsync(
        Guid runId,
        AgentDefinition agent,
        AgentRunRequest request,
        IReadOnlyList<AgentToolReceipt> receipts,
        IReadOnlyList<RagCitation> citations,
        IReadOnlyList<(string SectionRef, string Title, string Content, string CanonicalUrl, string Licence)> retrievedPassages,
        string? draftLetter,
        CancellationToken ct)
    {
        if (chatClient is null)
        {
            return (null, "deterministic-fallback", null, null);
        }

        var systemPrompt = new StringBuilder();
        systemPrompt.AppendLine(agent.Instructions);
        systemPrompt.AppendLine("Grounding rules:");
        systemPrompt.AppendLine("1. Use ONLY the verified tool receipts, deterministic JEV results, and cited knowledge passages supplied below.");
        systemPrompt.AppendLine("2. Never invent MOT dates, mileage numbers, prices, VAT figures, or UK statutory sections.");
        systemPrompt.AppendLine("3. Write clear, concise, plain-English UK car buyer advice without em dashes or en dashes between words.");

        var evidence = new StringBuilder();
        evidence.AppendLine($"User request: {request.Message}");
        if (!string.IsNullOrWhiteSpace(request.RegistrationNumber))
        {
            evidence.AppendLine($"Vehicle registration: {request.RegistrationNumber}");
        }

        evidence.AppendLine("Verified tool receipts:");
        foreach (var receipt in receipts)
        {
            evidence.AppendLine($"- [{receipt.ToolName}] (succeeded={receipt.Succeeded}): {receipt.Summary}");
        }

        if (retrievedPassages.Count > 0)
        {
            evidence.AppendLine("Retrieved knowledge passages:");
            foreach (var passage in retrievedPassages)
            {
                evidence.AppendLine($"- [{passage.SectionRef}] ({passage.Licence}) {passage.Title} ({passage.CanonicalUrl}): {passage.Content}");
            }
        }
        else if (citations.Count > 0)
        {
            evidence.AppendLine("Citations:");
            foreach (var citation in citations)
            {
                evidence.AppendLine($"- {citation.SectionRef} ({citation.Licence}): {citation.Title} ({citation.CanonicalUrl})");
            }
        }

        if (!string.IsNullOrWhiteSpace(draftLetter))
        {
            evidence.AppendLine("Note: A human-reviewable draft letter has already been prepared separately; summarise the next steps concisely.");
        }

        var messages = new List<ChatMessage>
        {
            new(ChatRole.System, systemPrompt.ToString()),
            new(ChatRole.User, evidence.ToString())
        };

        var options = new ChatOptions
        {
            ModelId = llmOptions?.Model,
            MaxOutputTokens = llmOptions?.MaxOutputTokens ?? 1024,
            Temperature = llmOptions?.Temperature ?? 0.2f
        };

        try
        {
            var sb = new StringBuilder();
            string? resolvedModel = options.ModelId;
            await foreach (var update in chatClient.GetStreamingResponseAsync(messages, options, ct))
            {
                if (!string.IsNullOrWhiteSpace(update.ModelId))
                {
                    resolvedModel = update.ModelId;
                }

                if (!string.IsNullOrEmpty(update.Text))
                {
                    sb.Append(update.Text);
                }
            }

            var text = sb.ToString().Trim();
            if (string.IsNullOrEmpty(text))
            {
                return (null, "deterministic-fallback", null, "llm-empty-response");
            }

            var provider = chatClient.GetService<ChatClientMetadata>()?.ProviderName?.ToLowerInvariant() ?? "llm";
            return (text, $"llm-{provider}", resolvedModel, null);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            // Log safe failure telemetry only: never log registration number or user message text.
            logger?.LogWarning(
                "LLM synthesis failed for run {RunId} on specialist {AgentId} ({ExceptionType}); falling back to deterministic summary.",
                runId,
                agent.Id,
                ex.GetType().Name);
            return (null, "deterministic-fallback", null, "llm-provider-error");
        }
    }

    private static string BuildMotHistorySummary(DvsaMotProfile profile, string source)
    {
        var sb = new StringBuilder();
        var modelLabel = !string.IsNullOrWhiteSpace(profile.Model) ? profile.Model : "Unknown model";
        sb.Append($"DVSA ({source}): {profile.Make} {modelLabel}, {profile.Tests.Count} MOT test(s).");

        if (profile.Tests.Count > 0)
        {
            var ordered = profile.Tests.OrderBy(t => t.CompletedAtUtc).ToArray();
            var latest = ordered[^1];
            var latestExpiry = latest.ExpiryDate is { } exp ? $", expires {exp:yyyy-MM-dd}" : string.Empty;
            var latestOdo = latest.OdometerAvailable ? $", {latest.OdometerMiles:N0} mi" : string.Empty;
            sb.Append($" Latest test: {latest.CompletedDate} {latest.Result}{latestOdo}{latestExpiry}.");

            var odometerReadings = ordered.Where(t => t.OdometerAvailable).ToArray();
            if (odometerReadings.Length >= 2)
            {
                var first = odometerReadings[0];
                var last = odometerReadings[^1];
                sb.Append($" Mileage progression: {first.OdometerMiles:N0} mi ({first.CompletedDate}) to {last.OdometerMiles:N0} mi ({last.CompletedDate}).");
            }

            var recentDefects = ordered
                .Reverse()
                .SelectMany(t => t.Defects.Select(d => $"[{t.CompletedDate} {d.Severity}] {d.Text}"))
                .Take(6)
                .ToArray();

            if (recentDefects.Length > 0)
            {
                sb.Append($" Recorded MOT items: {string.Join("; ", recentDefects)}.");
            }
            else
            {
                sb.Append(" No MOT defects or advisories recorded.");
            }
        }

        return sb.ToString();
    }

    /// <summary>
    /// The buyer's request in their own voice. The verifier's summary is advice for the buyer, so it
    /// must not be pasted into a letter the dealer will read.
    /// </summary>
    private static string BuildLetterRequest(CraEligibilityReport report) => report.Tier switch
    {
        CraTier.ShortTermRightToReject =>
            $"I am writing to reject the vehicle and to ask for a full refund under {report.StatutoryCitation}.",
        CraTier.SixMonthRepairOrReplace =>
            $"The fault was reported within six months of purchase, so it is presumed to have been present when the vehicle was delivered unless you can show otherwise. I am asking you to repair or replace the vehicle at no cost to me under {report.StatutoryCitation}.",
        CraTier.BeyondSixMonths =>
            "I believe the fault was present when the vehicle was delivered, and my evidence is: [describe your evidence, for example an independent inspection report]. I am asking you to repair or replace the vehicle at no cost to me under Consumer Rights Act 2015 s.19 & s.23.",
        _ => throw new InvalidOperationException($"No dealer letter exists for tier '{report.Tier}'.")
    };

    private static bool IsHirePurchaseOrPcp(CraCheckInput input) =>
        input.PaymentMethod is PaymentMethod.HpFinance or PaymentMethod.PcpFinance;

    /// <summary>What the buyer needs to know before sending. The letter itself never carries this advice.</summary>
    private static string BuildApprovalNote(CraCheckInput? craInput, CraEligibilityReport? report)
    {
        var note = "Draft letter prepared for human review. Verify dates, recipient details, and vehicle information before sending.";
        if (report is not null)
        {
            note += $" {report.Summary}";
        }

        if (craInput is not null && IsHirePurchaseOrPcp(craInput))
        {
            note += " Check your agreement to see whether the dealer or the finance provider supplied the vehicle.";
        }

        return note;
    }

    private static string BuildGroundedDraftLetter(
        CraCheckInput? craInput,
        CraEligibilityReport? craReport,
        DvlaVehicleRecord? vehicle,
        IReadOnlyList<RagCitation> citations)
    {
        var sb = new StringBuilder();
        sb.AppendLine("DRAFT LETTER FOR HUMAN REVIEW");
        sb.AppendLine("To: [Dealer or Finance Provider Name]");
        sb.AppendLine("Subject: Formal Notice Regarding Vehicle Fault Under UK Consumer Law");
        if (vehicle is not null)
        {
            sb.AppendLine($"Vehicle: {vehicle.RegistrationNumber} ({vehicle.YearOfManufacture} {vehicle.Make} {vehicle.Model})");
        }
        else
        {
            sb.AppendLine("Vehicle: [Registration Number, Make, and Model]");
        }

        sb.AppendLine();
        sb.AppendLine("Dear Sir or Madam,");
        sb.AppendLine();

        if (craInput is not null && craReport is not null)
        {
            var onFinance = IsHirePurchaseOrPcp(craInput);
            var opening = onFinance
                ? $"I took delivery of this vehicle on {craInput.PurchaseDate:yyyy-MM-dd} under a finance agreement"
                : $"I bought this vehicle from you on {craInput.PurchaseDate:yyyy-MM-dd}";
            sb.AppendLine($"{opening} and reported a fault on {craInput.FaultReportedDate:yyyy-MM-dd}.");
            sb.AppendLine(BuildLetterRequest(craReport));
            if (onFinance)
            {
                sb.AppendLine("I am sending this letter to both the dealer and the finance provider.");
            }
            else if (craReport.FinanceCompanyJointLiability)
            {
                sb.AppendLine("Because I paid by credit card, I am copying the lender to note joint statutory liability.");
            }
        }
        else
        {
            sb.AppendLine("I am writing to raise a formal complaint regarding a fault with the vehicle purchased from you and request a written response within 14 days.");
        }

        if (citations.Count > 0)
        {
            sb.AppendLine();
            sb.AppendLine("Grounded statutory references:");
            foreach (var citation in citations)
            {
                sb.AppendLine($"- {citation.SectionRef} ({citation.Licence}): {citation.Title} ({citation.CanonicalUrl})");
            }
        }

        sb.AppendLine();
        sb.AppendLine("Please confirm your response in writing within 14 days.");
        sb.AppendLine("Yours faithfully,");
        sb.Append("[Your Full Name]");
        return sb.ToString();
    }

    private static async Task<AgentRunResult> FailClosedAsync(
        Guid runId,
        AgentHandoff handoff,
        IReadOnlyList<string> effectiveTools,
        IReadOnlyList<AgentToolReceipt> receipts,
        IReadOnlyList<RagCitation> citations,
        IReadOnlyList<AgentRunEvent> events,
        Func<string, IReadOnlyDictionary<string, object?>, Task> emitAsync,
        string reason,
        string reasonCode = "evidence-unavailable")
    {
        await emitAsync(AgentRunEventTypes.EvidenceUnavailable, new Dictionary<string, object?>
        {
            ["reason"] = reason,
            ["reasonCode"] = reasonCode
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
            events,
            VerificationPassed: false,
            VerificationReasonCode: reasonCode);
    }
}
