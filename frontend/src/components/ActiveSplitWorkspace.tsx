"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { VehicleShowroomStage, flattenAuditDefects } from "@/components/VehicleShowroomStage";
import {
  VehicleAuditError,
  searchKnowledgeBase,
  verifyQuoteMath,
  type KnowledgeSearchHit,
  type QuoteDiffItem,
  type QuoteMathReport,
  type VehicleAuditResponse,
} from "@/lib/vehicles/auditClient";

interface ActiveSplitWorkspaceProps {
  audit: VehicleAuditResponse;
  initialPrompt: string;
  isLoading: boolean;
  errorMessage: string | null;
  onBackHome: () => void;
  onNewCheck: () => void;
  onLookupRegistration: (registration: string, prompt: string) => void;
}

interface FollowUpAnswer {
  id: string;
  question: string;
  hits: KnowledgeSearchHit[];
  error?: string;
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
  const [isAnswering, setIsAnswering] = useState(false);
  const [quoteItems, setQuoteItems] = useState<QuoteDiffItem[]>([...DEFAULT_CALCULATOR_ITEMS]);
  const [quoteReport, setQuoteReport] = useState<QuoteMathReport | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const quoteAbortRef = useRef<AbortController | null>(null);
  const answerAbortRef = useRef<AbortController | null>(null);

  const { vehicle, motHistory, verification, provenance } = audit;
  const usableOdometerCount = motHistory.filter((test) => test.odometerAvailable).length;
  const mileageStatus: "flagged" | "verified" | "insufficient" = verification.clockingDetected
    ? "flagged"
    : usableOdometerCount >= 2
      ? "verified"
      : "insufficient";

  const mileageLabel =
    mileageStatus === "flagged"
      ? "Clocking flagged"
      : mileageStatus === "verified"
        ? "Mileage verified"
        : "Insufficient mileage history";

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
    return () => {
      answerAbortRef.current?.abort();
    };
  }, []);

  function toggleQuoteItem(id: string) {
    setQuoteItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, included: !item.included } : item)),
    );
  }

  async function runKnowledgeFollowUp(question: string) {
    answerAbortRef.current?.abort();
    const controller = new AbortController();
    answerAbortRef.current = controller;

    setIsAnswering(true);
    try {
      const response = await searchKnowledgeBase(question, 3, controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      setFollowUpAnswers((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${prev.length}`,
          question,
          hits: response.hits,
        },
      ]);
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }
      setFollowUpAnswers((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${prev.length}`,
          question,
          hits: [],
          error:
            err instanceof VehicleAuditError
              ? err.message
              : "Unable to query the UK automotive knowledge base.",
        },
      ]);
    } finally {
      if (!controller.signal.aborted) {
        setIsAnswering(false);
      }
    }
  }

  function handleFollowUpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextReg = normaliseReg(followUpReg);
    const currentReg = normaliseReg(vehicle.registrationNumber);
    const trimmedPrompt = followUpPrompt.trim();

    if (nextReg && nextReg !== currentReg) {
      onLookupRegistration(nextReg, trimmedPrompt);
      setFollowUpPrompt("");
      return;
    }

    if (trimmedPrompt) {
      setFollowUpPrompt("");
      void runKnowledgeFollowUp(trimmedPrompt);
    }
  }

  async function handleCopySummary() {
    const lines = [
      `Kerbside Vehicle Audit: ${vehicle.registrationNumber} (${vehicleTitle})`,
      `Sources: DVLA=${provenance.vehicleSource}, DVSA=${provenance.motSource}`,
      `Tax: ${vehicle.taxStatus} | MOT: ${vehicle.motStatus}`,
      `Fuel: ${vehicle.fuelType} | Euro: ${vehicle.euroStatus}`,
      `ULEZ: ${verification.ulezCompliant ? "Compliant" : "Not verified/non-compliant"} (${verification.ulezReason})`,
      `Odometer check: ${mileageStatus === "flagged" ? `Clocking flagged (${verification.clockingFlags.join("; ")})` : mileageStatus === "verified" ? "Mileage progression verified across MOT history" : "Insufficient mileage history (fewer than 2 recorded MOT odometer readings)"}`,
      `Recorded MOT tests: ${motHistory.length}`,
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

  return (
    <div className="bg-bg-primary text-text-primary flex min-h-dvh w-full flex-col overflow-x-hidden md:h-dvh md:overflow-hidden">
      <div className="grid flex-1 grid-cols-1 gap-4 p-3 md:min-h-0 md:grid-cols-[minmax(300px,40%)_1fr] md:p-4">
        {/* Left 40% Conversation Column */}
        <section
          aria-label="Vehicle audit conversation"
          className="border-border-primary bg-bg-primary flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border"
        >
          {/* Minimal Top Bar */}
          <header className="border-border-primary flex items-center justify-between gap-2 border-b px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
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
                <h1 className="text-text-primary truncate text-base font-bold tracking-tight">
                  {vehicle.registrationNumber}
                </h1>
                <p className="text-text-secondary truncate text-xs">{vehicleTitle}</p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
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
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
            {/* User Turn */}
            <div className="bg-bg-secondary border-border-primary self-end rounded-2xl border px-4 py-2.5 text-sm">
              <span className="font-mono font-bold">{vehicle.registrationNumber}</span>
              {initialPrompt ? (
                <span className="text-text-secondary"> · {initialPrompt}</span>
              ) : null}
            </div>

            {errorMessage ? (
              <div
                role="alert"
                className="border-status-danger/50 bg-bg-secondary text-status-danger rounded-lg border px-3.5 py-2.5 text-sm"
              >
                {errorMessage}
              </div>
            ) : null}

            {/* Widget 1: Overlapping-Badge Tool Accordion */}
            <details className="border-border-primary bg-bg-secondary rounded-lg border">
              <summary className="text-text-primary flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3.5 py-2 text-sm font-semibold">
                <span className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="flex -space-x-1.5">
                    <span className="border-bg-secondary bg-accent-primary text-text-inverse inline-flex h-5 w-5 items-center justify-center rounded-full border-2 font-mono text-[10px] font-bold">
                      D
                    </span>
                    <span className="border-bg-secondary bg-plate-bg text-plate-ink inline-flex h-5 w-5 items-center justify-center rounded-full border-2 font-mono text-[10px] font-bold">
                      M
                    </span>
                    <span className="border-bg-secondary bg-cta-bg text-cta-ink inline-flex h-5 w-5 items-center justify-center rounded-full border-2 font-mono text-[10px] font-bold">
                      J
                    </span>
                  </span>
                  <span>Used 3 tools</span>
                </span>
                <span className="text-text-tertiary font-mono text-xs">
                  {provenance.vehicleSource}
                </span>
              </summary>

              <ul className="border-border-primary text-text-secondary space-y-1.5 border-t px-3.5 py-3 text-xs">
                <li className="flex items-center justify-between gap-2">
                  <span>DVLA VES v1 Lookup</span>
                  <span className="text-text-primary font-mono">{provenance.vehicleSource}</span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span>DVSA MOT History v6</span>
                  <span className="text-text-primary font-mono">
                    {provenance.motSource} ({motHistory.length} tests)
                  </span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span>JEV Mileage &amp; ULEZ Verifier</span>
                  <span className="text-text-primary font-mono">{mileageLabel}</span>
                </li>
              </ul>
            </details>

            {/* Widget 2: Verdict Widget */}
            <div className="border-border-primary bg-bg-secondary flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-text-primary text-sm font-bold">Verified vehicle verdict</h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold ${
                    mileageStatus === "flagged"
                      ? "border-status-danger/40 bg-bg-tertiary text-status-danger"
                      : mileageStatus === "verified"
                        ? "border-accent-primary/40 bg-accent-soft text-accent-primary"
                        : "border-border-primary bg-bg-tertiary text-text-secondary"
                  }`}
                >
                  {mileageLabel}
                </span>
              </div>

              <p className="text-text-secondary text-sm">{verification.ulezReason}</p>

              {verification.clockingFlags.length > 0 ? (
                <ul className="border-status-danger/40 bg-bg-primary text-status-danger space-y-1 rounded-md border p-2.5 text-xs">
                  {verification.clockingFlags.map((flag) => (
                    <li key={flag}>{flag}</li>
                  ))}
                </ul>
              ) : null}

              <div className="border-border-primary grid grid-cols-2 gap-2 border-t pt-3 text-xs">
                <div>
                  <div className="text-text-tertiary">Tax status</div>
                  <div className="text-text-primary font-semibold">{vehicle.taxStatus}</div>
                </div>
                <div>
                  <div className="text-text-tertiary">MOT status</div>
                  <div className="text-text-primary font-semibold">{vehicle.motStatus}</div>
                </div>
                <div>
                  <div className="text-text-tertiary">Fuel &amp; Euro</div>
                  <div className="text-text-primary font-semibold">
                    {vehicle.fuelType} · {vehicle.euroStatus}
                  </div>
                </div>
                <div>
                  <div className="text-text-tertiary">MOT history</div>
                  <div className="text-text-primary font-mono font-semibold tabular-nums">
                    {motHistory.length} recorded tests
                  </div>
                </div>
              </div>

              {defects.length > 0 ? (
                <div className="border-border-primary flex flex-col gap-1.5 border-t pt-3">
                  <div className="text-text-tertiary mb-0.5 text-xs font-semibold">
                    Recorded MOT items ({defects.length} total, select to inspect on stage)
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
                            ? "border-accent-primary bg-accent-soft text-text-primary"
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
            <div className="border-border-primary bg-bg-secondary flex flex-col gap-2.5 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-text-primary text-sm font-bold">JEV 20% VAT quote verifier</h2>
                <span className="text-text-tertiary font-mono text-xs">Example rows</span>
              </div>

              <div className="divide-border-primary divide-y">
                {quoteItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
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
                      <div className="text-text-tertiary font-mono tabular-nums">
                        {formatGbp(item.exVatGbp)} ex VAT
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleQuoteItem(item.id)}
                      aria-pressed={item.included}
                      className={`min-h-11 shrink-0 cursor-pointer rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                        item.included
                          ? "border-accent-primary/40 bg-accent-soft text-accent-primary"
                          : "border-border-primary bg-bg-tertiary text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      {item.included ? "Keep" : "Removed"}
                    </button>
                  </div>
                ))}
              </div>

              {quoteReport ? (
                <div className="border-border-primary flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 font-mono text-xs tabular-nums">
                  <span className="text-text-secondary">
                    Payable inc 20% VAT:{" "}
                    <strong className="text-text-primary">
                      {formatGbp(quoteReport.totalIncVatGbp)}
                    </strong>
                  </span>
                  <span className="text-accent-primary font-semibold">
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

            {/* Widget 4: Action Draft Card */}
            <div className="border-border-primary bg-bg-secondary flex flex-col gap-3 rounded-lg border p-4">
              <div>
                <h2 className="text-text-primary text-sm font-bold">Buyer action draft</h2>
                <p className="text-text-secondary mt-1 text-xs">
                  Dealer purchases carry UK statutory rights under the Consumer Rights Act 2015 s.22
                  (30-day short-term right to reject) and s.23 (6-month repair or replace).
                </p>
              </div>

              <button
                type="button"
                onClick={handleCopySummary}
                className="bg-cta-bg text-cta-ink hover:bg-cta-hover min-h-11 w-full cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors"
              >
                {copiedSummary ? "Copied verified summary" : "Copy verified audit summary"}
              </button>
            </div>

            {/* Grounded Knowledge Follow-Up Turns */}
            {followUpAnswers.map((turn) => (
              <div key={turn.id} className="flex flex-col gap-2">
                <div className="bg-bg-secondary border-border-primary self-end rounded-2xl border px-4 py-2 text-xs">
                  {turn.question}
                </div>
                <div className="border-border-primary bg-bg-secondary flex flex-col gap-2 rounded-lg border p-3.5 text-xs">
                  <div className="text-text-primary font-semibold">
                    Grounded UK knowledge base answer
                  </div>
                  {turn.error ? (
                    <p role="alert" className="text-status-danger">
                      {turn.error}
                    </p>
                  ) : turn.hits.length === 0 ? (
                    <p className="text-text-secondary">
                      No matching guidance found in the UK automotive corpus for that question.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {turn.hits.map((hit, idx) => (
                        <li
                          key={`${hit.sectionRef}-${idx}`}
                          className="border-border-primary bg-bg-primary rounded-md border p-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-accent-primary font-mono text-[11px] font-semibold">
                              {hit.citation.title} · {hit.citation.sectionRef}
                            </span>
                            {hit.citation.canonicalUrl ? (
                              <a
                                href={hit.citation.canonicalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-text-link inline-flex min-h-11 items-center font-mono text-[11px] underline underline-offset-2"
                              >
                                Source ({hit.citation.licence})
                              </a>
                            ) : null}
                          </div>
                          <p className="text-text-secondary mt-1 leading-relaxed">{hit.content}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ))}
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
                placeholder="YD25 GRV"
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
            onAskAboutDefect={(nextPrompt) => {
              setFollowUpPrompt("");
              void runKnowledgeFollowUp(nextPrompt);
            }}
          />
        </main>
      </div>
    </div>
  );
}
