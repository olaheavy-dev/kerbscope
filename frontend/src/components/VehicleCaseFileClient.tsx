"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AskAboutCar } from "@/components/AskAboutCar";
import { BuyerAnswer, NotChecked } from "@/components/BuyerAnswer";
import { CarNotFound } from "@/components/CarNotFound";
import { CarRecords } from "@/components/CarRecords";
import { CaseFileFrame, CaseFileLoading } from "@/components/CaseFileFrame";
import { CaseFileShowroomStage } from "@/components/CaseFileShowroomStage";
import { CompareForm } from "@/components/CompareForm";
import { MileageOverTime } from "@/components/MileageOverTime";
import { NextMot } from "@/components/NextMot";
import { OtherChecks, sourceNote } from "@/components/OtherChecks";
import { PricePoints } from "@/components/PricePoints";
import { SellerQuestions } from "@/components/SellerQuestions";
import { CAR_ID, FaultCards, faultCardId } from "@/components/FaultCards";
import { CardIcon, CheckIcon, CopyIcon } from "@/components/Icons";
import { sendToChat } from "@/lib/chat/handoff";
import { fetchSamplePlates } from "@/lib/vehicles/auditClient";
import { carName } from "@/lib/vehicles/carName";
import { answerLines, buyerAnswer } from "@/lib/vehicles/buyerAnswer";
import {
  MILEAGE_LABELS,
  ULEZ_SUMMARY_TEXT,
  resolveMileageStatus,
  resolveUlezStatus,
  wasMotHistoryRead,
} from "@/lib/vehicles/checks";
import { isFixedDuringTest, latestFaults } from "@/lib/vehicles/faults";
import { useCarAudit } from "@/lib/vehicles/useCarAudit";

/** More pins than this cover each other on a phone. The list still shows every item. */
const MAX_PINS = 6;

const TOP_ACTION_CLASS =
  "border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary hover:bg-surface-hover inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold";

function normaliseReg(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

interface VehicleCaseFileClientProps {
  registration: string;
}

export function VehicleCaseFileClient({ registration }: VehicleCaseFileClientProps) {
  const router = useRouter();
  const normalised = normaliseReg(registration);

  const { audit, isLoading, errorMessage, canRetry, attempt, tryAgain } = useCarAudit(normalised);
  // Undefined until the person chooses: the page then opens the first item that still needs work.
  const [chosenDefectId, setChosenDefectId] = useState<string | null>();
  const [openedFromCar, setOpenedFromCar] = useState<string | null>(null);
  const [switchPlate, setSwitchPlate] = useState(normalised);
  const [isComparing, setIsComparing] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [samplePlates, setSamplePlates] = useState<string[]>([]);

  // Asked for only beside made-up records: no real service knows these plates.
  const isSample = audit?.provenance.vehicleSource === "mock";
  useEffect(() => {
    if (!isSample) return;
    const controller = new AbortController();
    void fetchSamplePlates(controller.signal).then((plates) => {
      if (plates && !controller.signal.aborted) setSamplePlates(plates);
    });
    return () => controller.abort();
  }, [isSample]);

  const faults = useMemo(() => latestFaults(audit?.motHistory ?? []), [audit]);
  const hasFaults = faults.length > 0;
  const selectedDefectId =
    chosenDefectId === undefined
      ? ((faults.find((fault) => !isFixedDuringTest(fault)) ?? faults[0])?.id ?? null)
      : chosenDefectId;
  const openedItem = faults.find(({ id }) => id === openedFromCar);
  const pinnedFaults = useMemo(() => faults.slice(0, MAX_PINS), [faults]);

  /** A tapped pin opens its card, and brings it into view if it is off the screen. */
  function selectFromCar(faultId: string) {
    setChosenDefectId(faultId);
    setOpenedFromCar(faultId);
    window.requestAnimationFrame(() =>
      document.getElementById(faultCardId(faultId))?.scrollIntoView?.({ block: "nearest" }),
    );
  }

  function handleSwitchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = normaliseReg(switchPlate);
    if (!target) return;
    router.push(`/cases/${encodeURIComponent(target)}`);
  }

  useEffect(() => {
    if (!copiedSummary) return;
    const timer = window.setTimeout(() => setCopiedSummary(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedSummary]);

  async function handleCopySummary() {
    if (!audit || typeof navigator === "undefined" || !navigator.clipboard) return;
    const { vehicle, verification, motHistory } = audit;
    const ulezStatus = resolveUlezStatus(verification);
    const ulezText =
      ulezStatus === "unknown" ? "Unknown (check via TfL)" : ULEZ_SUMMARY_TEXT[ulezStatus];
    const summaryLines = [
      `Kerbscope car check: ${vehicle.registrationNumber}`,
      ...answerLines(audit),
      `Vehicle: ${carName(vehicle)}`,
      `Fuel / Euro: ${vehicle.fuelType} / ${vehicle.euroStatus}`,
      `ULEZ: ${ulezText} (${verification.ulezReason})`,
      `Odometer check: ${MILEAGE_LABELS[resolveMileageStatus(audit)]}${verification.clockingDetected ? ` (${verification.clockingFlags.join("; ")})` : ""}`,
      `MOT tests on file: ${wasMotHistoryRead(audit) ? motHistory.length : "Not checked"}`,
      sourceNote(audit),
      "MOT and vehicle records: Open Government Licence v3.0.",
    ];
    await navigator.clipboard.writeText(summaryLines.join("\n"));
    setCopiedSummary(true);
  }

  return (
    <CaseFileFrame plate={normalised}>
      {/* Stays on the page while it loads, so a screen reader reads the answer when it arrives. */}
      <p role="status" className="sr-only">
        {isLoading && attempt > 0
          ? `Getting the DVLA and MOT records for ${normalised} again`
          : isLoading || !audit
            ? ""
            : openedItem
              ? `Item ${openedItem.number} is open in the list: ${openedItem.text}`
              : buyerAnswer(audit).headline}
      </p>
      {isLoading ? (
        <CaseFileLoading plate={normalised} />
      ) : errorMessage || !audit ? (
        <CarNotFound
          plate={normalised}
          message={errorMessage}
          onRetry={canRetry ? tryAgain : null}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-text-primary text-2xl font-extrabold tracking-tight sm:text-3xl">
                {carName(audit.vehicle)}
              </h1>
              <p className="text-text-secondary mt-1 text-sm">{sourceNote(audit)}</p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href={`/cases/${encodeURIComponent(normalised)}/card`}
                className={TOP_ACTION_CLASS}
              >
                <CardIcon className="h-4 w-4 shrink-0" />
                Report card
              </Link>
              <button
                type="button"
                aria-expanded={isComparing}
                aria-label="Compare with another car"
                onClick={() => setIsComparing((open) => !open)}
                className={TOP_ACTION_CLASS}
              >
                Compare
              </button>
              <button type="button" onClick={handleCopySummary} className={TOP_ACTION_CLASS}>
                {copiedSummary ? (
                  <>
                    <CheckIcon className="text-accent-primary h-4 w-4 shrink-0" />
                    <span>Summary copied</span>
                  </>
                ) : (
                  <>
                    <CopyIcon className="h-4 w-4 shrink-0" />
                    <span>Copy summary</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {isComparing ? (
            <section
              aria-label="Compare with another car"
              className="border-border-primary bg-bg-secondary rounded-lg border p-5"
            >
              <CompareForm
                first={audit}
                samplePlates={samplePlates}
                startsFocused
                onCompared={(pair) => {
                  sendToChat({ pair });
                  router.push("/");
                }}
              />
            </section>
          ) : null}
          <BuyerAnswer audit={audit} />
          <div className="grid gap-6 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] min-[900px]:items-start">
            <div
              id={CAR_ID}
              className="flex min-w-0 scroll-mt-4 flex-col gap-3 min-[900px]:order-2 min-[900px]:[@media(min-height:640px)]:sticky min-[900px]:[@media(min-height:640px)]:top-4"
            >
              <CaseFileShowroomStage
                audit={audit}
                faults={pinnedFaults}
                selectedDefectId={selectedDefectId}
                onSelectDefect={selectFromCar}
              />
              <OtherChecks audit={audit} />
            </div>
            <div className="flex min-w-0 flex-col gap-6">
              <FaultCards
                audit={audit}
                faults={faults}
                pinned={pinnedFaults.length}
                selectedId={selectedDefectId}
                onSelect={(faultId) => {
                  setChosenDefectId(faultId);
                  setOpenedFromCar(null);
                }}
              />
              <SellerQuestions audit={audit} />
              {hasFaults ? null : <NextMot audit={audit} />}
            </div>
          </div>
          {hasFaults ? (
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <PricePoints audit={audit} />
              <NextMot audit={audit} />
            </div>
          ) : null}
          <AskAboutCar audit={audit} />
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <MileageOverTime audit={audit} />
            <NotChecked />
          </div>
          <CarRecords audit={audit} />
          <section
            aria-label="Check another car"
            className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5"
          >
            <h2 className="text-text-primary text-lg font-bold">Check another car</h2>

            <form onSubmit={handleSwitchSubmit} className="flex flex-wrap gap-2">
              <label htmlFor="case-switch-reg" className="sr-only">
                Another number plate
              </label>
              <input
                id="case-switch-reg"
                type="text"
                value={switchPlate}
                onChange={(e) => setSwitchPlate(e.target.value)}
                placeholder="e.g. YP17 KRI"
                className="border-border-primary bg-bg-primary text-text-primary min-h-11 min-w-0 flex-1 rounded-md border px-3 font-mono text-xs font-semibold uppercase"
              />
              <button
                type="submit"
                className="bg-cta-bg text-cta-ink hover:bg-cta-hover min-h-11 cursor-pointer rounded-md px-4 text-xs font-bold"
              >
                Check
              </button>
            </form>

            {isSample && samplePlates.length > 0 ? (
              <div className="flex flex-col gap-2">
                <p className="text-text-secondary text-sm">Made-up cars you can try:</p>
                <div className="flex flex-wrap gap-2">
                  {samplePlates.map((plate) => (
                    <Link
                      key={plate}
                      href={`/cases/${normaliseReg(plate)}`}
                      className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary inline-flex min-h-11 items-center rounded-full border px-3.5 font-mono text-xs font-semibold"
                    >
                      {plate}
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        </>
      )}
    </CaseFileFrame>
  );
}
