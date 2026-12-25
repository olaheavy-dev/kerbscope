"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import {
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  GaugeIcon,
  ReceiptIcon,
  ScaleIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SparklesIcon,
  WrenchIcon,
} from "@/components/Icons";
import { ThemeToggle } from "@/components/ThemeToggle";
import { VehicleShowroomStage, flattenAuditDefects } from "@/components/VehicleShowroomStage";
import {
  VehicleAuditError,
  runAssistantStream,
  verifyQuoteMath,
  type AgentRunResult,
  type QuoteDiffItem,
  type QuoteMathReport,
  type VehicleAuditResponse,
} from "@/lib/vehicles/auditClient";
import {
  MILEAGE_LABELS,
  ULEZ_SUMMARY_TEXT,
  motProblem,
  resolveMileageStatus,
  resolveUlezStatus,
  TFL_CHECKER_URL,
  wasMotHistoryRead,
} from "@/lib/vehicles/checks";
import {
  ANSWER_ICON_CLASS,
  answerLines,
  buyerAnswer,
  NOT_CHECKED_SENTENCE,
} from "@/lib/vehicles/buyerAnswer";
import { formatDate } from "@/lib/vehicles/dates";
import { isFault } from "@/lib/vehicles/faults";

interface ActiveSplitWorkspaceProps {
  audit: VehicleAuditResponse;
  initialPrompt: string;
  isLoading: boolean;
  errorMessage: string | null;
  onBackHome: () => void;
  onNewCheck: () => void;
  onLookupRegistration: (registration: string, prompt: string) => void;
}

const LEFT_PAGE = "left-page";

interface FollowUpAnswer {
  id: string;
  question: string;
  result?: AgentRunResult;
  error?: string;
  /** The question from the home page. Its answer goes at the top, under the question itself. */
  isOpening: boolean;
}

const DEFAULT_CALCULATOR_ITEMS: readonly QuoteDiffItem[] = [
  {
    id: "q-1",
    description: "MOT-matched repair item (example ex-VAT)",
    exVatGbp: 220,
    included: true,
  },
  {
    id: "q-2",
    description: "Optional flush or upsell (example ex-VAT)",
    exVatGbp: 145,
    included: false,
  },
];

function normaliseReg(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

function formatGbp(amount: number): string {
  return `£${amount.toFixed(2)}`;
}

const JEV_VERIFIER_TOOLS = new Set([
  "verify_mileage_and_ulez",
  "verify_quote_math",
  "verify_cra_eligibility",
]);

function resolveTurnBadge(result: AgentRunResult): { label: string; className: string } {
  if (result.status === "PolicyBlocked") {
    return {
      label: "Policy blocked",
      className: "border-status-warning/40 bg-bg-tertiary text-status-warning",
    };
  }
  if (result.status === "EvidenceUnavailable" || result.status !== "Completed") {
    return {
      label: "Evidence unavailable",
      className: "border-status-danger/40 bg-bg-tertiary text-status-danger",
    };
  }
  if (result.synthesisMode === "llm-anthropic" && result.modelId) {
    return {
      label: `Ordered by ${result.modelId}`,
      className: "border-accent-primary/40 bg-accent-soft text-accent-primary",
    };
  }
  const hasSucceededJevVerifier = result.toolReceipts.some(
    (receipt) => receipt.succeeded && JEV_VERIFIER_TOOLS.has(receipt.toolName),
  );
  if (hasSucceededJevVerifier) {
    return {
      label: "Verified JEV",
      className: "border-accent-primary/40 bg-accent-soft text-accent-primary",
    };
  }
  return {
    label: "Grounded reply",
    className: "border-border-primary bg-bg-tertiary text-text-secondary",
  };
}

export function ActiveSplitWorkspace({
  audit,
  initialPrompt,
  isLoading,
  errorMessage,
  onBackHome,
  onNewCheck,
  onLookupRegistration,
}: ActiveSplitWorkspaceProps) {
  const defects = flattenAuditDefects(audit);
  const [selectedDefectId, setSelectedDefectId] = useState<string | null>(defects[0]?.id ?? null);
  const [showAllDefects, setShowAllDefects] = useState(false);
  const [followUpReg, setFollowUpReg] = useState(audit.vehicle.registrationNumber);
  const [followUpPrompt, setFollowUpPrompt] = useState("");
  const [followUpAnswers, setFollowUpAnswers] = useState<FollowUpAnswer[]>([]);
  const [streaming, setStreaming] = useState<Pick<FollowUpAnswer, "question" | "isOpening"> | null>(
    null,
  );
  const [streamedText, setStreamedText] = useState("");
  const [isAnswering, setIsAnswering] = useState(false);
  const [quoteItems, setQuoteItems] = useState<QuoteDiffItem[]>([...DEFAULT_CALCULATOR_ITEMS]);
  const [quoteReport, setQuoteReport] = useState<QuoteMathReport | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const quoteAbortRef = useRef<AbortController | null>(null);
  const answerAbortRef = useRef<AbortController | null>(null);
  const openingAskedRef = useRef(false);
  const conversationRef = useRef<HTMLDivElement>(null);

  const { vehicle, motHistory, verification, provenance } = audit;
  const mileageStatus = resolveMileageStatus(audit);
  const mileageLabel = MILEAGE_LABELS[mileageStatus];
  const motHistoryRead = wasMotHistoryRead(audit);
  const ulezStatus = resolveUlezStatus(verification);
  const notes = (motHistory.at(-1)?.defects ?? [])
    .filter((item) => !isFault(item))
    .map(({ text }) => text.replace(/\.$/, ""));
  const answer = buyerAnswer(audit);

  const vehicleTitle = [
    vehicle.yearOfManufacture ? String(vehicle.yearOfManufacture) : null,
    vehicle.make,
    vehicle.model !== "Unknown" ? vehicle.model : null,
  ]
    .filter(Boolean)
    .join(" ");

  useEffect(() => {
    quoteAbortRef.current?.abort();
    const controller = new AbortController();
    quoteAbortRef.current = controller;

    verifyQuoteMath(quoteItems, controller.signal)
      .then((report) => {
        if (!controller.signal.aborted) {
          setQuoteReport(report);
          setQuoteError(null);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setQuoteReport(null);
          setQuoteError(
            err instanceof VehicleAuditError ? err.message : "Quote verifier endpoint unavailable.",
          );
        }
      });

    return () => {
      controller.abort();
    };
  }, [quoteItems]);

  useEffect(() => {
    // Next.js hides this page on navigation and keeps its state, so this also runs on leaving.
    return () => {
      answerAbortRef.current?.abort(LEFT_PAGE);
    };
  }, []);

  function toggleQuoteItem(id: string) {
    setQuoteItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, included: !item.included } : item)),
    );
  }

  async function runAssistantFollowUp(question: string, isOpening = false) {
    answerAbortRef.current?.abort();
    const controller = new AbortController();
    answerAbortRef.current = controller;
    const addTurn = (outcome: Pick<FollowUpAnswer, "result" | "error">) =>
      setFollowUpAnswers((prev) => [
        ...prev,
        { id: `${Date.now()}-${prev.length}`, question, isOpening, ...outcome },
      ]);

    setIsAnswering(true);
    setStreaming({ question, isOpening });
    setStreamedText("");
    let outcome: Pick<FollowUpAnswer, "result" | "error">;
    try {
      const result = await runAssistantStream(
        {
          message: question,
          registrationNumber: vehicle.registrationNumber,
        },
        {
          onTextDelta: (delta) => {
            if (!controller.signal.aborted) {
              setStreamedText((prev) => prev + delta);
            }
          },
        },
        controller.signal,
      );
      outcome = { result };
    } catch (err) {
      outcome = {
        error:
          err instanceof VehicleAuditError
            ? err.message
            : "Unable to reach the Kerbside specialist assistant right now.",
      };
    }

    if (controller.signal.aborted) {
      // Another question took over, so it owns the page now.
      if (controller.signal.reason !== LEFT_PAGE) return;
      outcome = { error: "This answer stopped when you left this page." };
    }
    addTurn(outcome);
    setIsAnswering(false);
    setStreaming(null);
    setStreamedText("");
  }

  const askOpeningQuestion = useEffectEvent(() => {
    const question = initialPrompt.trim();
    // Once only: coming back to this page runs its effects again, and each run can cost money.
    if (openingAskedRef.current) return;
    openingAskedRef.current = true;
    if (question) void runAssistantFollowUp(question, true);
  });

  useEffect(() => {
    // The timer means React's double mount in development still sends one request, not two.
    const timer = window.setTimeout(() => askOpeningQuestion(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  function retry(turn: FollowUpAnswer) {
    setFollowUpAnswers((prev) => prev.filter(({ id }) => id !== turn.id));
    // The button is about to go, so keyboard users stay in the conversation.
    conversationRef.current?.focus({ preventScroll: true });
    void runAssistantFollowUp(turn.question, turn.isOpening);
  }

  function handleFollowUpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextReg = normaliseReg(followUpReg);
    const currentReg = normaliseReg(vehicle.registrationNumber);
    const trimmedPrompt = followUpPrompt.trim();

    if (nextReg && nextReg !== currentReg) {
      // The question stays in the box until the lookup works, when this page is replaced.
      onLookupRegistration(nextReg, trimmedPrompt);
      return;
    }

    if (trimmedPrompt) {
      setFollowUpPrompt("");
      void runAssistantFollowUp(trimmedPrompt);
    }
  }

  async function handleCopySummary() {
    const lines = [
      `Kerbside Vehicle Audit: ${vehicle.registrationNumber} (${vehicleTitle})`,
      ...answerLines(audit),
      `Sources: DVLA=${provenance.vehicleSource}, DVSA=${provenance.motSource}`,
      `Tax: ${vehicle.taxStatus} | MOT: ${vehicle.motStatus}`,
      `Fuel: ${vehicle.fuelType} | Euro: ${vehicle.euroStatus}`,
      `ULEZ: ${ULEZ_SUMMARY_TEXT[ulezStatus]} (${verification.ulezReason})`,
      `Odometer check: ${mileageLabel}${mileageStatus === "flagged" ? ` (${verification.clockingFlags.join("; ")})` : ""}`,
      `Recorded MOT tests: ${motHistoryRead ? motHistory.length : "Not checked"}`,
    ];

    try {
      await navigator.clipboard?.writeText(lines.join("\n"));
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      setCopiedSummary(false);
    }
  }

  const visibleDefects = showAllDefects ? defects : defects.slice(0, 4);

  const renderTurn = (turn: FollowUpAnswer) => {
    const badge = turn.result ? resolveTurnBadge(turn.result) : null;
    return (
      <div key={turn.id} className="flex flex-col gap-2">
        {turn.isOpening ? null : (
          <div className="bg-bg-secondary border-border-primary self-end rounded-2xl border px-4 py-2 text-xs">
            {turn.question}
          </div>
        )}
        <div
          data-testid="page1-assistant-turn"
          className="border-border-primary bg-bg-secondary flex flex-col gap-2.5 rounded-lg border p-3.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-text-primary flex items-center gap-1.5 font-semibold">
              <SparklesIcon className="text-accent-primary h-3.5 w-3.5 shrink-0" />
              <span>{turn.result?.handoff.toAgent ?? "Kerbside specialist"}</span>
            </div>
            {badge ? (
              <span
                className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${badge.className}`}
              >
                {badge.label}
              </span>
            ) : null}
          </div>
          {turn.error ? (
            <p role="alert" className="text-status-danger">
              {turn.error}
            </p>
          ) : turn.result ? (
            <>
              {turn.result.requiresHumanApproval ? (
                <div
                  role="status"
                  className="border-status-warning/40 bg-bg-primary text-status-warning rounded-md border p-2.5"
                >
                  <div className="font-semibold">Human review required before external action</div>
                  {turn.result.approvalNote ? (
                    <p className="text-text-secondary mt-1">{turn.result.approvalNote}</p>
                  ) : null}
                </div>
              ) : null}
              <p className="text-text-secondary leading-relaxed whitespace-pre-line">
                {turn.result.summary}
              </p>
              {turn.result.draftLetter ? (
                <div className="border-border-primary bg-bg-primary rounded-md border p-3">
                  <div className="text-text-primary mb-1.5 font-mono text-[11px] font-semibold">
                    Draft letter for human review
                  </div>
                  <pre className="text-text-secondary font-sans text-xs leading-relaxed whitespace-pre-wrap">
                    {turn.result.draftLetter}
                  </pre>
                </div>
              ) : null}
              {turn.result.toolReceipts.length > 0 ? (
                <div className="text-text-tertiary font-mono text-[11px]">
                  Tools:{" "}
                  {turn.result.toolReceipts
                    .map((r) => `${r.toolName}${r.succeeded ? "" : " (unavailable)"}`)
                    .join(" · ")}
                </div>
              ) : null}
              {turn.result.citations.length > 0 ? (
                <ul className="space-y-1.5 pt-1">
                  {turn.result.citations.map((citation, idx) => (
                    <li
                      key={`${citation.sectionRef}-${idx}`}
                      className="border-border-primary bg-bg-primary flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-1.5"
                    >
                      <span className="text-accent-primary font-mono text-[11px] font-semibold">
                        {citation.title} · {citation.sectionRef}
                      </span>
                      {citation.canonicalUrl ? (
                        <a
                          href={citation.canonicalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-text-link inline-flex min-h-11 items-center font-mono text-[11px] underline underline-offset-2"
                        >
                          Source ({citation.licence})
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : null}
          {turn.error || turn.result?.status === "EvidenceUnavailable" ? (
            <button
              type="button"
              onClick={() => retry(turn)}
              disabled={isLoading || isAnswering}
              className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary min-h-11 cursor-pointer self-start rounded-full border px-4 text-xs font-semibold disabled:opacity-60"
            >
              Try again
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  const lastTurn = followUpAnswers.at(-1);
  // Errors are alerts already, so only the wait and the answer are announced here.
  const announcement = isAnswering
    ? "Working on your answer."
    : lastTurn?.result
      ? `Answer: ${lastTurn.result.summary}`
      : "";

  const streamingTurn = streaming ? (
    <div className="flex flex-col gap-2">
      {streaming.isOpening ? null : (
        <div className="bg-bg-secondary border-border-primary self-end rounded-2xl border px-4 py-2 text-xs">
          {streaming.question}
        </div>
      )}
      <div
        data-testid="page1-assistant-streaming"
        className="border-accent-primary/40 bg-bg-secondary flex flex-col gap-1.5 rounded-lg border p-3.5 text-xs"
      >
        <div className="text-accent-primary flex items-center gap-1.5 font-mono text-[11px] font-semibold">
          <SparklesIcon className="h-3.5 w-3.5 shrink-0" />
          <span>
            {streamedText ? "Answer ready" : "Running verified DVLA, DVSA, and JEV tools..."}
          </span>
        </div>
        {streamedText ? (
          <p className="text-text-secondary leading-relaxed whitespace-pre-line">{streamedText}</p>
        ) : null}
      </div>
    </div>
  ) : null;

  return (
    <div className="bg-bg-primary text-text-primary flex min-h-dvh w-full flex-col overflow-x-hidden md:h-dvh md:overflow-hidden">
      <div className="grid flex-1 grid-cols-1 gap-4 p-3 md:min-h-0 md:grid-cols-[minmax(300px,40%)_1fr] md:p-4">
        {/* Left 40% Advocate Conversation Column */}
        <section
          aria-label="Vehicle audit conversation"
          className="border-border-primary bg-bg-primary flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border"
        >
          {/* Minimal Top Bar */}
          <header className="border-border-primary flex items-center justify-between gap-2 border-b px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={onBackHome}
                aria-label="Back to home"
                className="border-border-primary bg-bg-secondary text-text-primary hover:border-border-secondary hover:bg-surface-hover inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-[18px] w-[18px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>

              <div className="min-w-0">
                <h1 className="text-text-primary truncate font-mono text-base font-bold tracking-tight">
                  {vehicle.registrationNumber}
                </h1>
                <p className="text-text-secondary truncate text-xs">{vehicleTitle}</p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <Link
                href={`/cases/${encodeURIComponent(normaliseReg(vehicle.registrationNumber))}`}
                className="border-border-primary bg-bg-secondary text-text-primary hover:border-border-secondary hover:bg-surface-hover inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-semibold transition-colors"
              >
                Case file
              </Link>
              <ThemeToggle />
              <button
                type="button"
                onClick={onNewCheck}
                aria-label="Start new check"
                className="border-border-primary bg-bg-secondary text-text-primary hover:border-border-secondary hover:bg-surface-hover inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border font-mono text-lg font-semibold transition-colors"
              >
                +
              </button>
            </div>
          </header>

          {/* Structured Chat Stream */}
          <div
            ref={conversationRef}
            tabIndex={-1}
            className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 focus:outline-none"
          >
            <p role="status" className="sr-only">
              {announcement}
            </p>

            {/* User Turn */}
            <div className="bg-bg-secondary border-border-primary self-end rounded-2xl border px-4 py-2 text-sm shadow-xs">
              <span className="font-mono font-bold tracking-wide">
                {vehicle.registrationNumber}
              </span>
              {initialPrompt ? (
                <span className="text-text-secondary"> · {initialPrompt}</span>
              ) : null}
            </div>

            {followUpAnswers.filter((turn) => turn.isOpening).map(renderTurn)}
            {streaming?.isOpening ? streamingTurn : null}

            {errorMessage ? (
              <div
                role="alert"
                className="border-status-danger/50 bg-bg-secondary text-status-danger rounded-lg border px-3.5 py-2.5 text-sm"
              >
                {errorMessage}
              </div>
            ) : null}

            {/* Widget 1: Overlapping-Badge Tool Trace Accordion */}
            <details className="border-border-primary bg-bg-secondary group rounded-lg border">
              <summary className="text-text-primary flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2 text-sm font-semibold">
                <span className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="flex -space-x-1.5">
                    <span className="border-bg-secondary bg-accent-primary text-text-inverse inline-flex h-5 w-5 items-center justify-center rounded-full border-2 font-mono text-[10px] font-bold">
                      D
                    </span>
                    {motHistoryRead ? (
                      <span className="border-bg-secondary bg-plate-bg text-plate-ink inline-flex h-5 w-5 items-center justify-center rounded-full border-2 font-mono text-[10px] font-bold">
                        M
                      </span>
                    ) : null}
                    <span className="border-bg-secondary bg-cta-bg text-cta-ink inline-flex h-5 w-5 items-center justify-center rounded-full border-2 font-mono text-[10px] font-bold">
                      J
                    </span>
                  </span>
                  <span>Used {motHistoryRead ? 3 : 2} tools</span>
                </span>
                <span className="text-text-tertiary flex items-center gap-1.5 font-mono text-xs">
                  <span>{provenance.vehicleSource}</span>
                  <ChevronDownIcon className="h-4 w-4 transition-transform group-open:rotate-180" />
                </span>
              </summary>

              <ul className="border-border-primary text-text-secondary space-y-2 border-t px-3.5 py-3 text-xs">
                <li className="flex items-center justify-between gap-2">
                  <span>DVLA VES v1 Lookup</span>
                  <span className="text-text-primary font-mono">{provenance.vehicleSource}</span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span>DVSA MOT History v6</span>
                  <span className="text-text-primary font-mono">
                    {provenance.motSource} (
                    {motHistoryRead ? `${motHistory.length} tests` : "not checked"})
                  </span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span>JEV Mileage &amp; ULEZ Verifier</span>
                  <span className="text-text-primary font-mono">{mileageLabel}</span>
                </li>
              </ul>
            </details>

            {/* Widget 2: Executive Verdict Card (zero duplication with right Spec Strip) */}
            <div className="border-border-primary bg-bg-secondary flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span data-testid="verdict-icon" data-tone={answer.tone} className="inline-flex">
                    {answer.tone === "clear" ? (
                      <ShieldCheckIcon className="text-accent-primary h-5 w-5 shrink-0" />
                    ) : (
                      <ShieldAlertIcon
                        className={`h-5 w-5 shrink-0 ${ANSWER_ICON_CLASS[answer.tone]}`}
                      />
                    )}
                  </span>
                  <h2 className="text-text-primary text-sm font-bold tracking-tight">
                    Vehicle check summary
                  </h2>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold ${
                    mileageStatus === "flagged"
                      ? "border-status-danger/40 bg-bg-tertiary text-status-danger"
                      : mileageStatus === "no_drop"
                        ? "border-accent-primary/40 bg-accent-soft text-accent-primary"
                        : "border-border-primary bg-bg-tertiary text-text-secondary"
                  }`}
                >
                  <GaugeIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{mileageLabel}</span>
                </span>
              </div>

              <p className="text-text-primary text-sm font-semibold">{answer.headline}</p>

              {answer.reasons.length > 0 ? (
                <ul
                  aria-label="Why"
                  className="text-text-primary list-disc space-y-1 pl-5 text-sm leading-relaxed"
                >
                  {answer.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              ) : null}

              {ulezStatus !== "non_compliant" &&
              ulezStatus !== "unknown" &&
              !answer.reasons.includes(verification.ulezReason) ? (
                <p className="text-text-secondary text-sm leading-relaxed">
                  {verification.ulezReason}
                </p>
              ) : null}
              {ulezStatus === "probably_compliant" || ulezStatus === "probably_non_compliant" ? (
                <a
                  href={TFL_CHECKER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-text-link inline-flex min-h-11 items-center self-start text-sm underline underline-offset-2"
                >
                  Check this car on TfL&apos;s website
                </a>
              ) : null}
              {notes.length > 0 ? (
                <p className="text-text-secondary text-sm leading-relaxed">
                  Notes from the tester, not faults: {notes.join("; ")}.
                </p>
              ) : null}

              <p className="text-text-secondary text-sm leading-relaxed">{NOT_CHECKED_SENTENCE}</p>

              <div className="border-border-primary grid grid-cols-2 gap-3 border-t pt-2.5 text-xs">
                <div>
                  <div className="text-text-tertiary font-mono text-[10px] font-semibold uppercase">
                    MOT status
                  </div>
                  <div
                    className={`mt-0.5 font-semibold ${
                      motProblem(audit) ? "text-status-danger" : "text-text-primary"
                    }`}
                  >
                    {vehicle.motStatus}
                    {vehicle.motExpiryDate ? ` · ${formatDate(vehicle.motExpiryDate)}` : ""}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-text-tertiary font-mono text-[10px] font-semibold uppercase">
                    Recorded MOT tests
                  </div>
                  <div className="text-text-primary mt-0.5 font-mono font-semibold tabular-nums">
                    {motHistoryRead ? motHistory.length : "Not checked"}
                  </div>
                </div>
              </div>

              {defects.length > 0 ? (
                <div className="border-border-primary flex flex-col gap-1.5 border-t pt-3">
                  <div className="text-text-tertiary mb-0.5 flex items-center gap-1.5 text-xs font-semibold">
                    <WrenchIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>Recorded MOT items ({defects.length} total, select to inspect)</span>
                  </div>
                  {visibleDefects.map((defect, index) => {
                    const isSelected = selectedDefectId === defect.id;
                    return (
                      <button
                        key={defect.id}
                        type="button"
                        onClick={() => setSelectedDefectId(defect.id)}
                        aria-pressed={isSelected}
                        className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                          isSelected
                            ? "border-text-primary bg-surface-hover text-text-primary"
                            : "border-border-primary bg-bg-primary text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                        }`}
                      >
                        <span className="truncate">
                          <span className="mr-1.5 font-mono font-bold">#{index + 1}</span>
                          {defect.text}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] font-semibold">
                          {defect.severity}
                        </span>
                      </button>
                    );
                  })}

                  {defects.length > 4 ? (
                    <button
                      type="button"
                      onClick={() => setShowAllDefects((prev) => !prev)}
                      className="border-border-primary bg-bg-primary text-text-primary hover:bg-surface-hover mt-1 min-h-11 w-full cursor-pointer rounded-md border px-3 text-xs font-semibold transition-colors"
                    >
                      {showAllDefects
                        ? "Show fewer MOT items"
                        : `Show all ${defects.length} MOT items`}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Widget 3: Canonical JEV 20% VAT Quote Verifier */}
            <div className="border-border-primary bg-bg-secondary flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ReceiptIcon className="text-accent-primary h-4 w-4 shrink-0" />
                  <h2 className="text-text-primary text-sm font-bold tracking-tight">
                    JEV 20% VAT quote verifier
                  </h2>
                </div>
                <span className="border-border-primary bg-bg-primary text-text-tertiary rounded-full border px-2 py-0.5 font-mono text-[11px]">
                  Example rows
                </span>
              </div>

              <div className="divide-border-primary divide-y">
                {quoteItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div
                        className={
                          item.included
                            ? "text-text-primary font-medium"
                            : "text-text-tertiary line-through"
                        }
                      >
                        {item.description}
                      </div>
                      <div className="text-text-tertiary mt-0.5 font-mono tabular-nums">
                        {formatGbp(item.exVatGbp)} ex VAT
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleQuoteItem(item.id)}
                      aria-pressed={item.included}
                      className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                        item.included
                          ? "border-accent-primary/40 bg-accent-soft text-accent-primary"
                          : "border-border-primary bg-bg-tertiary text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      {item.included ? <CheckIcon className="h-3.5 w-3.5 shrink-0" /> : null}
                      <span>{item.included ? "Keep" : "Removed"}</span>
                    </button>
                  </div>
                ))}
              </div>

              {quoteReport ? (
                <div className="border-border-primary bg-bg-primary/70 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2.5 font-mono tabular-nums">
                  <div className="flex flex-col">
                    <span className="text-text-tertiary text-[10px] font-semibold uppercase">
                      Payable inc 20% VAT
                    </span>
                    <strong className="text-text-primary text-base font-bold">
                      {formatGbp(quoteReport.totalIncVatGbp)}
                    </strong>
                  </div>
                  <span className="border-accent-primary/40 bg-accent-soft text-accent-primary rounded-full border px-2.5 py-1 text-xs font-semibold">
                    Removed savings: {formatGbp(quoteReport.potentialSavingsIncVatGbp)}
                  </span>
                </div>
              ) : quoteError ? (
                <p
                  role="status"
                  className="text-text-tertiary border-border-primary border-t pt-2 text-xs"
                >
                  {quoteError}
                </p>
              ) : (
                <p
                  role="status"
                  className="text-text-tertiary border-border-primary border-t pt-2 text-xs"
                >
                  Verifying 20% VAT via JEV backend...
                </p>
              )}
            </div>

            {/* Widget 4: Statutory Buyer Action Draft Card */}
            <div className="border-border-primary bg-bg-secondary flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex items-start gap-2.5">
                <ScaleIcon className="text-accent-primary mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <h2 className="text-text-primary text-sm font-bold tracking-tight">
                    Buyer action draft
                  </h2>
                  <p className="text-text-secondary mt-1 text-xs leading-relaxed">
                    Dealer purchases carry UK statutory rights under the Consumer Rights Act 2015
                    s.22 (30-day short-term right to reject) and s.23 (6-month repair or replace).
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopySummary}
                className="bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors"
              >
                {copiedSummary ? (
                  <CheckIcon className="h-4 w-4 shrink-0" />
                ) : (
                  <CopyIcon className="h-4 w-4 shrink-0" />
                )}
                <span>{copiedSummary ? "Copied summary" : "Copy audit summary"}</span>
              </button>
            </div>

            {/* Grounded Live Specialist Follow-Up Turns */}
            {followUpAnswers.filter((turn) => !turn.isOpening).map(renderTurn)}
            {streaming && !streaming.isOpening ? streamingTurn : null}
          </div>

          {/* Bottom Full-Pill Follow-Up Composer */}
          <form
            onSubmit={handleFollowUpSubmit}
            className="border-border-primary bg-bg-primary border-t p-3"
          >
            <div className="border-border-secondary bg-bg-secondary focus-within:border-accent-primary flex items-center gap-2 rounded-full border py-1 pr-1.5 pl-2">
              <input
                type="text"
                value={followUpReg}
                onChange={(e) => setFollowUpReg(e.target.value)}
                aria-label="Check another UK registration"
                placeholder="Plate"
                maxLength={10}
                className="bg-plate-bg text-plate-ink placeholder:text-plate-placeholder min-h-11 w-24 shrink-0 rounded-full px-2.5 font-mono text-xs font-bold tracking-wider uppercase focus:outline-none"
              />
              <input
                type="text"
                value={followUpPrompt}
                onChange={(e) => setFollowUpPrompt(e.target.value)}
                aria-label="Ask a follow-up question"
                placeholder="Ask about MOT defects, CRA 2015 rights, or enter a new plate..."
                className="text-text-primary placeholder:text-text-tertiary min-h-11 min-w-0 flex-1 bg-transparent px-1.5 text-sm focus:outline-none"
              />
              <button
                type="submit"
                disabled={isLoading || isAnswering}
                aria-label="Submit follow-up or check new plate"
                className="bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors disabled:opacity-60"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-[18px] w-[18px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 19V5" />
                  <path d="m5 12 7-7 7 7" />
                </svg>
              </button>
            </div>
          </form>
        </section>

        {/* Right 60% Full-Height 3D Showroom Stage (shown first on mobile < 768 px) */}
        <main className="order-first min-h-0 min-w-0 md:order-none">
          <VehicleShowroomStage
            audit={audit}
            selectedDefectId={selectedDefectId}
            onSelectDefect={setSelectedDefectId}
            isBusy={isLoading || isAnswering}
            onAskAboutDefect={(nextPrompt) => {
              setFollowUpPrompt("");
              void runAssistantFollowUp(nextPrompt);
            }}
          />
        </main>
      </div>
    </div>
  );
}
