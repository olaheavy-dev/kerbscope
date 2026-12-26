"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AskAboutCar } from "@/components/AskAboutCar";
import { BuyerAnswer, NotChecked } from "@/components/BuyerAnswer";
import { CarRecords } from "@/components/CarRecords";
import { CASE_MAIN_ID, CaseFileFrame, CaseFileLoading } from "@/components/CaseFileFrame";
import { CaseFileShowroomStage } from "@/components/CaseFileShowroomStage";
import { MileageOverTime } from "@/components/MileageOverTime";
import { NextMot } from "@/components/NextMot";
import { OtherChecks, sourceNote } from "@/components/OtherChecks";
import { PricePoints } from "@/components/PricePoints";
import { SellerQuestions } from "@/components/SellerQuestions";
import { CAR_ID, FaultCards, faultCardId } from "@/components/FaultCards";
import { CheckIcon, CopyIcon } from "@/components/Icons";
import { MAIN_ACTION_CLASS, OTHER_ACTION_CLASS, Recovery } from "@/components/Recovery";
import {
  VehicleAuditError,
  fetchSamplePlates,
  fetchVehicleAudit,
  type VehicleAuditResponse,
} from "@/lib/vehicles/auditClient";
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

/** More pins than this cover each other on a phone. The list still shows every item. */
const MAX_PINS = 6;

function normaliseReg(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

interface VehicleCaseFileClientProps {
  registration: string;
}

export function VehicleCaseFileClient({ registration }: VehicleCaseFileClientProps) {
  const router = useRouter();
  const normalised = normaliseReg(registration);

  const [audit, setAudit] = useState<VehicleAuditResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selectedDefectId, setSelectedDefectId] = useState<string | null>(null);
  const [openedFromCar, setOpenedFromCar] = useState<string | null>(null);
  const [switchPlate, setSwitchPlate] = useState(normalised);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [samplePlates, setSamplePlates] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();

    fetchVehicleAudit(normalised, controller.signal)
      .then((result) => {
        setAudit(result);
        setErrorMessage(null);
        const found = latestFaults(result.motHistory);
        setSelectedDefectId((found.find((f) => !isFixedDuringTest(f)) ?? found[0])?.id ?? null);
        setOpenedFromCar(null);
        setIsLoading(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setAudit(null);
        // The same wrong plate gives the same answer, so only other problems get "Try again".
        const isPlateWrong =
          error instanceof VehicleAuditError && [400, 404].includes(error.status);
        setCanRetry(!isPlateWrong);
        if (error instanceof VehicleAuditError) {
          setErrorMessage(error.message);
        } else {
          setErrorMessage("We could not check this car just now. Try again in a few minutes.");
        }
        setIsLoading(false);
      });

    return () => controller.abort();
  }, [normalised, attempt]);

  function tryAgain() {
    // The button goes away, so the focus needs a place that stays.
    document.getElementById(CASE_MAIN_ID)?.focus();
    setIsLoading(true);
    setAttempt((count) => count + 1);
  }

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
  const openedItem = faults.find(({ id }) => id === openedFromCar);
  const pinnedFaults = useMemo(() => faults.slice(0, MAX_PINS), [faults]);

  /** A tapped pin opens its card, and brings it into view if it is off the screen. */
  function selectFromCar(faultId: string) {
    setSelectedDefectId(faultId);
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
    window.setTimeout(() => setCopiedSummary(false), 2000);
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
        <Recovery
          title={`We could not check ${normalised || "this car"}`}
          isAlert
          actions={
            canRetry ? (
              <>
                <button type="button" onClick={tryAgain} className={MAIN_ACTION_CLASS}>
                  Try again
                </button>
                <Link href="/" className={OTHER_ACTION_CLASS}>
                  Check another car
                </Link>
              </>
            ) : (
              <Link href="/" className={MAIN_ACTION_CLASS}>
                Check another car
              </Link>
            )
          }
        >
          <p>{errorMessage ?? "We could not find this number plate."}</p>
        </Recovery>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-text-primary text-2xl font-extrabold tracking-tight sm:text-3xl">
                {carName(audit.vehicle)}
              </h1>
              <p className="text-text-secondary mt-1 text-sm">{sourceNote(audit)}</p>
            </div>
            <button
              type="button"
              onClick={handleCopySummary}
              className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary hover:bg-surface-hover inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold"
            >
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
                  setSelectedDefectId(faultId);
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
