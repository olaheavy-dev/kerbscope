"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SparklesIcon,
  WrenchIcon,
} from "@/components/Icons";
import { needsCompleteRightsDetails } from "@/lib/assistant/consumerRightsIntent";
import {
  VehicleAuditError,
  runAssistantStream,
  type AgentCraCheckInput,
  type AgentRunResult,
} from "@/lib/vehicles/auditClient";

const QUICK_PROMPTS = [
  {
    label: "Run MOT & mileage audit",
    prompt: "Check MOT, mileage progression, and ULEZ compliance for this vehicle",
    dealerLetter: false,
  },
  {
    label: "Check OBD P2002",
    prompt: "Explain OBD code P2002 and any DVSA MOT implications",
    dealerLetter: false,
  },
  {
    label: "Draft complaint letter",
    prompt: "Draft a Consumer Rights Act 2015 complaint or rejection letter for this vehicle",
    dealerLetter: true,
  },
] as const;

function statusBadgeClass(status: string): string {
  if (status === "Completed") {
    return "border-accent-primary/40 bg-accent-soft text-accent-primary";
  }
  if (status === "PolicyBlocked") {
    return "border-status-warning/40 bg-bg-tertiary text-status-warning";
  }
  return "border-status-danger/40 bg-bg-tertiary text-status-danger";
}

function formatEventLabel(type: string): string {
  switch (type) {
    case "run-started":
      return "Run started";
    case "handoff-published":
      return "Specialist handoff";
    case "context-created":
      return "Harness policy loaded";
    case "tool-executed":
      return "MCP tool executed";
    case "text-delta":
      return "Answer ready";
    case "policy-blocked":
      return "HITL policy block";
    case "evidence-unavailable":
      return "Fail-closed: evidence unavailable";
    case "verification-completed":
      return "JEV verification completed";
    case "run-completed":
      return "Run completed";
    default:
      return type;
  }
}

const CASH_PRICE_PROBLEM = "Enter the car's full price in pounds, such as 8500, or leave it blank.";

/** Pounds typed as "8500", "£8,500" or "8500.50". Null when it is not a price above zero. */
function parsePounds(text: string): number | null {
  const plain = text.replace(/^£\s*/, "").replace(/,(?=\d{3}(\D|$))/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(plain)) return null;
  const pounds = Number(plain);
  return pounds > 0 ? pounds : null;
}

interface AgentRunTelemetryRailProps {
  registrationNumber: string;
}

export function AgentRunTelemetryRail({ registrationNumber }: AgentRunTelemetryRailProps) {
  const [prompt, setPrompt] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [faultReportedDate, setFaultReportedDate] = useState("");
  const [sellerType, setSellerType] = useState<AgentCraCheckInput["sellerType"] | "">("");
  const [paymentMethod, setPaymentMethod] = useState<AgentCraCheckInput["paymentMethod"] | "">("");
  const [cashPrice, setCashPrice] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [streamedText, setStreamedText] = useState("");
  const [run, setRun] = useState<AgentRunResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [timelineExpanded, setTimelineExpanded] = useState(true);
  const [copiedDraft, setCopiedDraft] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const detailsRef = useRef<HTMLDetailsElement | null>(null);

  const rightsDetailsStarted = Boolean(
    purchaseDate || faultReportedDate || sellerType || paymentMethod,
  );
  // The rights check gives no Section 75 result for a private sale, so the price is only for a dealer.
  const asksForPrice = paymentMethod === "CreditCard" && sellerType !== "Private";
  const typedCashPrice = asksForPrice ? cashPrice.trim() : "";
  const cashPriceGbp = typedCashPrice ? parsePounds(typedCashPrice) : undefined;

  /** Rights details are sent only when complete, so a missing choice is never guessed. */
  function rightsDetailsProblem(): string | null {
    if (!rightsDetailsStarted) return null;
    const missing = [
      sellerType ? null : "the seller type",
      purchaseDate ? null : "the purchase date",
      faultReportedDate ? null : "the fault reported date",
      paymentMethod ? null : "how you paid",
    ].filter((detail) => detail !== null);
    if (missing.length > 0) {
      return `To check your rights, Kerbside still needs ${new Intl.ListFormat("en-GB").format(missing)}.`;
    }
    return cashPriceGbp === null ? CASH_PRICE_PROBLEM : null;
  }

  async function executePrompt(message: string, sendRightsDetails: boolean, dealerLetter: boolean) {
    const trimmed = message.trim();
    if (!trimmed) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsRunning(true);
    setStreamedText("");
    setErrorMessage(null);

    const craInput: AgentCraCheckInput | undefined =
      sendRightsDetails &&
      purchaseDate &&
      faultReportedDate &&
      sellerType &&
      paymentMethod &&
      cashPriceGbp !== null
        ? {
            purchaseDate,
            faultReportedDate,
            sellerType,
            paymentMethod,
            ...(cashPriceGbp ? { cashPriceGbp } : {}),
          }
        : undefined;

    try {
      const result = await runAssistantStream(
        {
          message: trimmed,
          registrationNumber,
          ...(craInput ? { craInput } : {}),
          ...(dealerLetter ? { dealerLetter } : {}),
        },
        {
          onTextDelta: (delta) => setStreamedText((prev) => prev + delta),
        },
        controller.signal,
      );
      setRun(result);
      setStreamedText("");
      setTimelineExpanded(true);
    } catch (error: unknown) {
      if (controller.signal.aborted) {
        return;
      }
      if (error instanceof VehicleAuditError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Could not reach the Kerbside multi-agent orchestrator right now.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsRunning(false);
      }
    }
  }

  /** Returns false, and says why, when the rights details are half filled in. */
  function startPrompt(
    message: string,
    needsRightsDetails: boolean,
    sendRightsDetails: boolean,
    dealerLetter = false,
  ): boolean {
    const problem = needsRightsDetails ? rightsDetailsProblem() : null;
    if (problem) {
      setErrorMessage(problem);
      // The message names fields in this section, so it must not stay closed.
      if (detailsRef.current) detailsRef.current.open = true;
      return false;
    }
    void executePrompt(message, sendRightsDetails, dealerLetter);
    return true;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prompt.trim() || isRunning) return;
    if (startPrompt(prompt, needsCompleteRightsDetails(prompt), true)) setPrompt("");
  }

  async function handleCopyDraft() {
    if (!run?.draftLetter || typeof navigator === "undefined" || !navigator.clipboard) return;
    await navigator.clipboard.writeText(run.draftLetter);
    setCopiedDraft(true);
    window.setTimeout(() => setCopiedDraft(false), 2000);
  }

  return (
    <section
      aria-label="AG-UI specialist telemetry rail"
      data-testid="ag-ui-telemetry-rail"
      className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-text-primary flex items-center gap-2 text-sm font-bold tracking-wide uppercase">
          <SparklesIcon className="text-accent-primary h-4 w-4 shrink-0" />
          <span>AG-UI specialist rail</span>
        </h2>
        <span className="text-text-tertiary font-mono text-[11px]">
          4 specialists · max 1 handoff
        </span>
      </div>

      {/* Quick Specialist Triggers */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((item) => (
          <button
            key={item.label}
            type="button"
            disabled={isRunning}
            onClick={() =>
              startPrompt(item.prompt, item.dealerLetter, item.dealerLetter, item.dealerLetter)
            }
            className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary hover:bg-surface-hover min-h-11 cursor-pointer rounded-full border px-3.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Custom Prompt Form */}
      <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
        <label htmlFor="ag-ui-prompt" className="sr-only">
          Ask Kerbside specialists about {registrationNumber}
        </label>
        <input
          id="ag-ui-prompt"
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask MOT history, OBD code, or UK consumer law..."
          className="border-border-primary bg-bg-primary text-text-primary min-h-11 min-w-0 flex-1 rounded-md border px-3 text-xs"
        />
        <button
          type="submit"
          disabled={isRunning || !prompt.trim()}
          className="bg-cta-bg text-cta-ink hover:bg-cta-hover min-h-11 cursor-pointer rounded-md px-4 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isRunning ? "Running..." : "Run agent"}
        </button>
      </form>

      {/* Optional Structured CRA 2015 Inputs for deterministic eligibility & rejection letters */}
      <details
        ref={detailsRef}
        className="border-border-primary bg-bg-primary/60 group rounded-md border"
      >
        <summary className="text-text-secondary flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-semibold">
          <span>Optional purchase details (for your rights and letters)</span>
          <ChevronDownIcon className="text-text-tertiary h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="border-border-primary grid grid-cols-1 gap-2.5 border-t p-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-[11px]">
            <span className="text-text-tertiary font-mono">Purchase date</span>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => {
                setPurchaseDate(e.target.value);
                setErrorMessage(null);
              }}
              className="border-border-primary bg-bg-secondary text-text-primary min-h-11 rounded-md border px-2.5 font-mono text-xs"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px]">
            <span className="text-text-tertiary font-mono">Fault reported date</span>
            <input
              type="date"
              value={faultReportedDate}
              onChange={(e) => {
                setFaultReportedDate(e.target.value);
                setErrorMessage(null);
              }}
              className="border-border-primary bg-bg-secondary text-text-primary min-h-11 rounded-md border px-2.5 font-mono text-xs"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px]">
            <span className="text-text-tertiary font-mono">Seller type</span>
            <select
              value={sellerType}
              onChange={(e) => {
                setSellerType(e.target.value as AgentCraCheckInput["sellerType"] | "");
                setErrorMessage(null);
              }}
              className="border-border-primary bg-bg-secondary text-text-primary min-h-11 rounded-md border px-2.5 text-xs"
            >
              <option value="">Choose seller type</option>
              <option value="Dealer">Dealer</option>
              <option value="Private">Private</option>
            </select>
          </label>
          <div className="flex flex-col gap-1 text-[11px]">
            <label htmlFor="payment-method" className="text-text-tertiary font-mono">
              Payment method
            </label>
            <select
              id="payment-method"
              aria-describedby="payment-method-hint"
              value={paymentMethod}
              onChange={(e) => {
                setPaymentMethod(e.target.value as AgentCraCheckInput["paymentMethod"] | "");
                setErrorMessage(null);
              }}
              className="border-border-primary bg-bg-secondary text-text-primary min-h-11 rounded-md border px-2.5 text-xs"
            >
              <option value="">Choose how you paid</option>
              <option value="Cash">Cash, debit card or bank transfer</option>
              <option value="CreditCard">Credit card (even a deposit)</option>
              <option value="PcpFinance">PCP finance</option>
              <option value="HpFinance">Hire purchase (HP)</option>
            </select>
            <span id="payment-method-hint" className="text-text-tertiary">
              If any of it was on PCP or HP, choose that, even if a card paid the deposit.
            </span>
          </div>
          {asksForPrice ? (
            <div className="flex flex-col gap-1 text-[11px]">
              <label htmlFor="cash-price" className="text-text-tertiary font-mono">
                Full price of the car in £ (optional)
              </label>
              <input
                id="cash-price"
                type="text"
                inputMode="decimal"
                value={cashPrice}
                onChange={(e) => {
                  setCashPrice(e.target.value);
                  setErrorMessage(null);
                }}
                aria-invalid={errorMessage === CASH_PRICE_PROBLEM}
                aria-describedby={
                  errorMessage === CASH_PRICE_PROBLEM
                    ? "cash-price-hint rights-problem"
                    : "cash-price-hint"
                }
                className="border-border-primary bg-bg-secondary text-text-primary min-h-11 rounded-md border px-2.5 font-mono text-xs"
              />
              <span id="cash-price-hint" className="text-text-tertiary">
                The whole price, not just the amount on the card. Section 75 needs a price over £100
                and not more than £30,000.
              </span>
              <a
                href="https://www.legislation.gov.uk/ukpga/1974/39/section/75"
                target="_blank"
                rel="noopener noreferrer"
                className="text-text-link inline-flex min-h-11 items-center underline underline-offset-2"
              >
                Consumer Credit Act 1974, section 75(3)(b)
              </a>
            </div>
          ) : null}
        </div>
      </details>

      {errorMessage ? (
        <div
          id="rights-problem"
          role="alert"
          className="border-status-danger/40 bg-bg-primary text-status-danger rounded-md border p-3 text-xs"
        >
          {errorMessage}
        </div>
      ) : null}

      {isRunning ? (
        <div
          aria-live="polite"
          data-testid="agent-stream-preview"
          className="border-accent-primary/40 bg-bg-primary/80 text-text-primary rounded-lg border p-3.5 text-xs leading-relaxed"
        >
          <div className="text-accent-primary mb-1 font-mono text-[10px] font-semibold uppercase">
            {streamedText ? "Answer ready" : "Checking records..."}
          </div>
          {streamedText ? <p className="whitespace-pre-line">{streamedText}</p> : null}
        </div>
      ) : null}

      {run ? (
        <div
          data-testid="agent-run-timeline"
          className="border-border-primary bg-bg-primary/70 flex flex-col gap-3 rounded-lg border p-3.5"
        >
          {/* Handoff & Status Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-text-tertiary font-mono text-[11px]">
                {run.handoff.fromAgent} →{" "}
                <strong className="text-text-primary">{run.handoff.toAgent}</strong>
              </div>
              <div className="text-text-tertiary font-mono text-[11px]">
                {run.synthesisMode === "llm-anthropic" && run.modelId
                  ? `Ordered by ${run.modelId} · `
                  : ""}
                run {run.runId.slice(0, 8)} · {run.handoff.reasonCode}
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${statusBadgeClass(run.status)}`}
            >
              {run.status === "Completed" ? (
                <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ShieldAlertIcon className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{run.status}</span>
            </span>
          </div>

          {/* Grounded Summary */}
          <p className="text-text-primary text-xs leading-relaxed whitespace-pre-line">
            {run.summary}
          </p>

          {/* HITL Approval Banner & Draft Letter */}
          {run.requiresHumanApproval ? (
            <div className="border-status-warning/50 bg-bg-secondary flex flex-col gap-2 rounded-md border p-3">
              <div className="text-status-warning flex items-center gap-1.5 text-xs font-bold">
                <ShieldAlertIcon className="h-4 w-4 shrink-0" />
                <span>Human review required before external action</span>
              </div>
              {run.approvalNote ? (
                <p className="text-text-secondary text-xs">{run.approvalNote}</p>
              ) : null}
              {run.draftLetter ? (
                <>
                  <pre className="border-border-primary bg-bg-primary text-text-primary max-h-56 overflow-auto rounded-md border p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
                    {run.draftLetter}
                  </pre>
                  <button
                    type="button"
                    onClick={handleCopyDraft}
                    className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-3 text-xs font-semibold"
                  >
                    {copiedDraft ? (
                      <>
                        <CheckIcon className="text-accent-primary h-4 w-4 shrink-0" />
                        <span>Draft letter copied</span>
                      </>
                    ) : (
                      <>
                        <CopyIcon className="h-4 w-4 shrink-0" />
                        <span>Copy draft letter</span>
                      </>
                    )}
                  </button>
                </>
              ) : null}
            </div>
          ) : null}

          {/* Collapsible Tool-Call Receipts */}
          {run.toolReceipts.length > 0 ? (
            <details className="border-border-primary bg-bg-secondary group rounded-md border">
              <summary className="text-text-primary flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <WrenchIcon className="text-accent-primary h-3.5 w-3.5 shrink-0" />
                  <span>Tool-call receipts ({run.toolReceipts.length})</span>
                </span>
                <ChevronDownIcon className="text-text-tertiary h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <ul className="border-border-primary divide-border-primary/60 divide-y border-t px-3 py-2">
                {run.toolReceipts.map((receipt, idx) => (
                  <li key={`${receipt.toolName}-${idx}`} className="flex flex-col gap-1 py-2">
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="text-text-primary font-semibold">{receipt.toolName}</span>
                      <span
                        className={receipt.succeeded ? "text-accent-primary" : "text-status-danger"}
                      >
                        {receipt.succeeded ? "Succeeded" : "Failed"}
                      </span>
                    </div>
                    <p className="text-text-secondary text-xs leading-snug">{receipt.summary}</p>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          {/* Collapsible Lifecycle Event Timeline */}
          <div className="border-border-primary bg-bg-secondary rounded-md border">
            <button
              type="button"
              onClick={() => setTimelineExpanded((open) => !open)}
              aria-expanded={timelineExpanded}
              className="text-text-primary flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold"
            >
              <span>AG-UI lifecycle events ({run.events.length})</span>
              <ChevronDownIcon
                className={`text-text-tertiary h-4 w-4 transition-transform motion-reduce:transition-none ${
                  timelineExpanded ? "rotate-180" : ""
                }`}
              />
            </button>
            {timelineExpanded ? (
              <ol className="border-border-primary space-y-1.5 border-t px-3 py-2.5">
                {run.events.map((evt, idx) => (
                  <li
                    key={`${evt.type}-${idx}`}
                    className="flex items-center justify-between gap-2 font-mono text-[11px]"
                  >
                    <span className="text-text-primary">{formatEventLabel(evt.type)}</span>
                    <span className="text-text-tertiary">{evt.type}</span>
                  </li>
                ))}
              </ol>
            ) : null}
          </div>

          {/* Grounded Citations */}
          {run.citations.length > 0 ? (
            <div className="flex flex-col gap-1">
              <div className="text-text-tertiary font-mono text-[10px] font-semibold uppercase">
                Grounded citations
              </div>
              <ul className="space-y-1">
                {run.citations.map((citation) => (
                  <li key={citation.sectionRef}>
                    <a
                      href={citation.canonicalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-text-link inline-flex min-h-11 items-center font-mono text-xs underline underline-offset-2"
                    >
                      {citation.sectionRef}: {citation.title} ({citation.licence})
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-text-secondary text-xs leading-relaxed">
          Run a specialist audit to see which specialist answers, MCP tool receipts, JEV
          verification events, and OGL 3.0 citations in real time.
        </p>
      )}
    </section>
  );
}
