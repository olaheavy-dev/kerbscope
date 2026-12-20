"use client";

import { useState, type FormEvent } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { VehicleShowroomStage, flattenAuditDefects } from "@/components/VehicleShowroomStage";
import {
  calculateQuoteVat,
  type QuoteDiffItem,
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

const DEFAULT_CALCULATOR_ITEMS: readonly QuoteDiffItem[] = [
  {
    id: "q-1",
    description: "MOT-matched repair item (example ex-VAT)",
    exVatGbp: 220,
    matchesMotDefect: true,
    included: true,
  },
  {
    id: "q-2",
    description: "Optional flush or upsell (example ex-VAT)",
    exVatGbp: 145,
    matchesMotDefect: false,
    included: false,
  },
];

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
  const [followUpReg, setFollowUpReg] = useState(audit.vehicle.registrationNumber);
  const [followUpPrompt, setFollowUpPrompt] = useState("");
  const [quoteItems, setQuoteItems] = useState<QuoteDiffItem[]>([...DEFAULT_CALCULATOR_ITEMS]);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const { vehicle, motHistory, verification, provenance } = audit;
  const vehicleTitle = [
    vehicle.yearOfManufacture ? String(vehicle.yearOfManufacture) : null,
    vehicle.make,
    vehicle.model !== "Unknown" ? vehicle.model : null,
  ]
    .filter(Boolean)
    .join(" ");

  const vatSummary = calculateQuoteVat(quoteItems);

  function toggleQuoteItem(id: string) {
    setQuoteItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, included: !item.included } : item)),
    );
  }

  function handleFollowUpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedReg = followUpReg.trim();
    if (!trimmedReg) {
      return;
    }
    onLookupRegistration(trimmedReg, followUpPrompt.trim());
    setFollowUpPrompt("");
  }

  async function handleCopySummary() {
    const lines = [
      `Kerbside Vehicle Audit: ${vehicle.registrationNumber} (${vehicleTitle})`,
      `Sources: DVLA=${provenance.vehicleSource}, DVSA=${provenance.motSource}`,
      `Tax: ${vehicle.taxStatus} | MOT: ${vehicle.motStatus}`,
      `Fuel: ${vehicle.fuelType} | Euro: ${vehicle.euroStatus}`,
      `ULEZ: ${verification.ulezCompliant ? "Compliant" : "Not verified/non-compliant"} (${verification.ulezReason})`,
      `Odometer check: ${verification.clockingDetected ? `Clocking flagged (${verification.clockingFlags.join("; ")})` : "No odometer drop detected"}`,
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

  return (
    <div className="bg-bg-primary text-text-primary flex min-h-dvh w-full flex-col overflow-x-hidden lg:h-dvh lg:overflow-hidden">
      <div className="grid flex-1 grid-cols-1 gap-4 p-3 lg:min-h-0 lg:grid-cols-[minmax(360px,40%)_1fr] lg:p-4">
        {/* Left 40% Conversation Column */}
        <section
          aria-label="Vehicle audit conversation"
          className="border-border-primary bg-bg-primary flex min-h-0 flex-col overflow-hidden rounded-lg border"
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
                  <span className="text-text-primary font-mono">
                    {verification.clockingDetected ? "Flagged" : "Verified"}
                  </span>
                </li>
              </ul>
            </details>

            {/* Widget 2: Verdict Widget */}
            <div className="border-border-primary bg-bg-secondary flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-text-primary text-sm font-bold">Verified vehicle verdict</h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold ${
                    verification.clockingDetected
                      ? "border-status-danger/40 bg-bg-tertiary text-status-danger"
                      : "border-accent-primary/40 bg-accent-soft text-accent-primary"
                  }`}
                >
                  {verification.clockingDetected ? "Clocking flagged" : "Mileage verified"}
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
                <div className="border-border-primary flex flex-col gap-1 border-t pt-3">
                  <div className="text-text-tertiary mb-1 text-xs font-semibold">
                    Recorded MOT items (select to inspect on stage)
                  </div>
                  {defects.slice(0, 4).map((defect, index) => {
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
                </div>
              ) : null}
            </div>

            {/* Widget 3: Interactive Keep / Removed 20% VAT Quote Calculator */}
            <div className="border-border-primary bg-bg-secondary flex flex-col gap-2.5 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-text-primary text-sm font-bold">
                  Interactive 20% VAT quote check
                </h2>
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

              <div className="border-border-primary flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 font-mono text-xs tabular-nums">
                <span className="text-text-secondary">
                  Total inc 20% VAT:{" "}
                  <strong className="text-text-primary">
                    {formatGbp(vatSummary.totalIncVatGbp)}
                  </strong>
                </span>
                <span className="text-accent-primary font-semibold">
                  Saved: {formatGbp(vatSummary.savingsIncVatGbp)}
                </span>
              </div>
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
                placeholder="Check another plate or ask a follow-up..."
                className="text-text-primary placeholder:text-text-tertiary min-h-11 min-w-0 flex-1 bg-transparent px-1.5 text-sm focus:outline-none"
              />
              <button
                type="submit"
                disabled={isLoading}
                aria-label="Run vehicle audit"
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

        {/* Right 60% Full-Height 3D Showroom Stage */}
        <main className="min-h-0">
          <VehicleShowroomStage
            audit={audit}
            selectedDefectId={selectedDefectId}
            onSelectDefect={setSelectedDefectId}
            onAskAboutDefect={(nextPrompt) => setFollowUpPrompt(nextPrompt)}
          />
        </main>
      </div>
    </div>
  );
}
