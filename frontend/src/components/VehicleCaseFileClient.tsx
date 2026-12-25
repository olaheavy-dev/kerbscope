"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AgentRunTelemetryRail } from "@/components/AgentRunTelemetryRail";
import { BuyerAnswer, NotChecked } from "@/components/BuyerAnswer";
import { CarFacts, CaseFileShowroomStage } from "@/components/CaseFileShowroomStage";
import { CAR_ID, FaultCards, faultCardId } from "@/components/FaultCards";
import {
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  GaugeIcon,
  ShieldAlertIcon,
  WrenchIcon,
} from "@/components/Icons";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  VehicleAuditError,
  fetchVehicleAudit,
  type MotTestRecord,
  type VehicleAuditResponse,
} from "@/lib/vehicles/auditClient";
import { answerLines, buyerAnswer } from "@/lib/vehicles/buyerAnswer";
import {
  MILEAGE_LABELS,
  MILEAGE_NOT_CHECKED_SENTENCE,
  MOT_NOT_CHECKED_SENTENCE,
  ULEZ_SUMMARY_TEXT,
  resolveMileageStatus,
  resolveUlezStatus,
  wasMotHistoryRead,
} from "@/lib/vehicles/checks";
import { formatDate, formatMonth } from "@/lib/vehicles/dates";
import { isFault, isFixedDuringTest, latestFaults } from "@/lib/vehicles/faults";
import {
  SEVERITY_BADGE_CLASS,
  motResultTone,
  severityTone,
  type MotResultTone,
} from "@/lib/vehicles/severity";

const RESULT_BADGE_CLASS: Record<MotResultTone, string> = {
  pass: "border-accent-primary/40 bg-accent-soft text-accent-primary",
  fail: "border-status-danger/40 bg-bg-secondary text-status-danger",
  unknown: "border-border-primary bg-bg-tertiary text-text-secondary",
};

/** More pins than this cover each other on a phone. The list still shows every item. */
const MAX_PINS = 6;

const SAMPLE_PLATES = ["YP17 KRB", "LD21 VWG", "MK15 CLK"] as const;

function normaliseReg(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

function CaseFileOdometerSparkline({ audit }: { audit: VehicleAuditResponse }) {
  const points = audit.motHistory
    .filter((test) => test.odometerAvailable)
    .map((test) => ({
      date: test.completedDate,
      miles: test.odometerMiles,
      result: test.result,
    }));

  if (!wasMotHistoryRead(audit)) {
    return (
      <p className="text-text-secondary text-sm leading-relaxed">{MILEAGE_NOT_CHECKED_SENTENCE}</p>
    );
  }

  if (points.length < 2) {
    return (
      <p className="text-text-secondary text-sm leading-relaxed">
        {points.length === 1 && points[0]
          ? `1 mileage reading recorded: ${points[0].miles.toLocaleString("en-GB")} miles on ${formatDate(points[0].date)}. At least 2 readings are needed to compare mileage.`
          : "No mileage readings recorded yet. They appear here after 2 MOT tests."}
      </p>
    );
  }

  const width = 460;
  const height = 104;
  const padX = 16;
  const padY = 14;
  const values = points.map((p) => p.miles);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = Math.max(1, maxVal - minVal);

  const coords = points.map((point, index) => {
    const x = padX + (index / (points.length - 1)) * (width - padX * 2);
    const y = height - padY - ((point.miles - minVal) / range) * (height - padY * 2);
    return { x, y, ...point };
  });

  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const strokeColor = audit.verification.clockingDetected
    ? "var(--color-status-danger)"
    : "var(--color-accent-primary)";
  const first = points[0];
  const latest = points[points.length - 1];

  return (
    <div className="flex flex-col gap-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Mileage from ${first?.miles.toLocaleString("en-GB")} to ${latest?.miles.toLocaleString("en-GB")} miles across ${points.length} MOT tests`}
        className="h-24 w-full overflow-visible"
      >
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePoints}
        />
        {coords.map((c) => (
          <circle key={`${c.date}-${c.miles}`} cx={c.x} cy={c.y} r={4.5} fill={strokeColor} />
        ))}
      </svg>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
          <thead>
            <tr className="border-border-primary text-text-tertiary border-b">
              <th className="py-2 pr-3 font-semibold">Test date</th>
              <th className="py-2 pr-3 font-semibold">Odometer</th>
              <th className="py-2 text-right font-semibold">Change</th>
            </tr>
          </thead>
          <tbody>
            {points.map((pt, idx) => {
              const prev = idx > 0 ? points[idx - 1] : null;
              const delta = prev ? pt.miles - prev.miles : null;
              const isDrop = delta !== null && delta < 0;
              return (
                <tr key={`${pt.date}-${pt.miles}`} className="border-border-primary/60 border-b">
                  <td className="text-text-secondary py-2 pr-3">{formatDate(pt.date)}</td>
                  <td className="text-text-primary py-2 pr-3 font-semibold">
                    {pt.miles.toLocaleString("en-GB")} mi
                  </td>
                  <td
                    className={`py-2 text-right font-semibold ${
                      isDrop ? "text-status-danger" : "text-text-secondary"
                    }`}
                  >
                    {delta === null
                      ? "First reading"
                      : `${delta >= 0 ? "+" : ""}${delta.toLocaleString("en-GB")} mi`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MotHistoryAccordion({
  tests,
  historyRead,
}: {
  tests: MotTestRecord[];
  historyRead: boolean;
}) {
  if (tests.length === 0) {
    return (
      <p className="text-text-secondary text-sm leading-relaxed">
        {historyRead ? "There are no MOT tests on record for this car." : MOT_NOT_CHECKED_SENTENCE}
      </p>
    );
  }

  const newestFirst = [...tests].reverse();

  return (
    <div className="flex flex-col gap-2.5">
      {newestFirst.map((test, idx) => {
        return (
          <details
            key={test.testNumber || `${test.completedDate}-${idx}`}
            open={idx === 0}
            className="border-border-primary bg-bg-primary/60 group rounded-lg border"
          >
            <summary className="text-text-primary flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                    RESULT_BADGE_CLASS[motResultTone(test.result)]
                  }`}
                >
                  {test.result}
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums">
                  {formatDate(test.completedDate)}
                </span>
                <span className="text-text-secondary font-mono text-xs tabular-nums">
                  {test.odometerAvailable
                    ? `${test.odometerMiles.toLocaleString("en-GB")} ${test.odometerUnit || "mi"}`
                    : "Odometer not recorded"}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="text-text-tertiary font-mono text-xs">
                  {test.defects.length} {test.defects.length === 1 ? "item" : "items"}
                </span>
                <ChevronDownIcon className="text-text-tertiary h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </div>
            </summary>

            <div className="border-border-primary flex flex-col gap-2 border-t px-3.5 py-3">
              {test.defects.length === 0 ? (
                <p className="text-text-secondary text-xs">
                  No advisories, minors, or failures recorded on this test.
                </p>
              ) : (
                test.defects.map((defect, defectIndex) => {
                  const defectId = `${test.testNumber || test.completedDate}-${defectIndex}`;
                  return (
                    <div
                      key={defectId}
                      className="border-border-primary bg-bg-secondary flex flex-col gap-1.5 rounded-md border p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${SEVERITY_BADGE_CLASS[severityTone(defect.severity)]}`}
                        >
                          {defect.severity}
                        </span>
                        <span className="text-text-tertiary font-mono text-[11px]">
                          {isFault(defect)
                            ? defect.zone.replaceAll("_", " ")
                            : "note from the tester"}
                        </span>
                      </div>
                      <p className="text-text-primary text-xs leading-snug">{defect.text}</p>
                    </div>
                  );
                })
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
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
  const [selectedDefectId, setSelectedDefectId] = useState<string | null>(null);
  const [openedFromCar, setOpenedFromCar] = useState<string | null>(null);
  const [switchPlate, setSwitchPlate] = useState(normalised);
  const [copiedSummary, setCopiedSummary] = useState(false);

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
        if (error instanceof VehicleAuditError) {
          setErrorMessage(error.message);
        } else {
          setErrorMessage("We could not check this car just now. Try again in a few minutes.");
        }
        setIsLoading(false);
      });

    return () => controller.abort();
  }, [normalised]);

  const faults = useMemo(() => latestFaults(audit?.motHistory ?? []), [audit]);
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
    const { vehicle, verification, motHistory, provenance } = audit;
    const ulezStatus = resolveUlezStatus(verification);
    const ulezText =
      ulezStatus === "unknown" ? "Unknown (check via TfL)" : ULEZ_SUMMARY_TEXT[ulezStatus];
    const isLiveProduction =
      provenance.vehicleSource === "live-production" && provenance.motSource === "live";
    const sourceLine = isLiveProduction
      ? `Sources: DVLA=${provenance.vehicleSource}, DVSA=${provenance.motSource} (Open Government Licence v3.0)`
      : `Sources: DVLA=${provenance.vehicleSource}, DVSA=${provenance.motSource} (non-production or incomplete provider data)`;
    const summaryLines = [
      `Kerbside car check: ${vehicle.registrationNumber}`,
      ...answerLines(audit),
      `Vehicle: ${[vehicle.yearOfManufacture, vehicle.make, vehicle.model !== "Unknown" ? vehicle.model : null].filter(Boolean).join(" ")}`,
      `Fuel / Euro: ${vehicle.fuelType} / ${vehicle.euroStatus}`,
      `ULEZ: ${ulezText} (${verification.ulezReason})`,
      `Odometer check: ${MILEAGE_LABELS[resolveMileageStatus(audit)]}${verification.clockingDetected ? ` (${verification.clockingFlags.join("; ")})` : ""}`,
      `MOT tests on file: ${wasMotHistoryRead(audit) ? motHistory.length : "Not checked"}`,
      sourceLine,
    ];
    await navigator.clipboard.writeText(summaryLines.join("\n"));
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 2000);
  }

  return (
    <div className="bg-bg-primary text-text-primary min-h-screen overflow-x-clip">
      {/* Top Header Bar */}
      <header className="border-border-primary bg-bg-secondary border-b">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="text-text-primary inline-flex min-h-11 items-center gap-2 text-base font-extrabold tracking-tight"
            >
              <span className="bg-accent-primary text-text-inverse inline-flex h-7 w-7 items-center justify-center rounded-md font-mono text-xs font-extrabold">
                K
              </span>
              <span>Kerbside</span>
            </Link>

            <span aria-hidden="true" className="text-text-tertiary">
              /
            </span>

            <span className="bg-plate-bg inline-flex shrink-0 items-stretch overflow-hidden rounded-[6px] shadow-xs">
              <span
                aria-hidden="true"
                className="bg-plate-blue flex items-center px-1.5 text-[10px] font-bold text-white"
              >
                UK
              </span>
              <span className="text-plate-ink px-2.5 py-1 font-mono text-xs font-bold tracking-wider">
                {normalised || "CASE"}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary hover:bg-surface-hover inline-flex min-h-11 items-center rounded-full border px-4 text-xs font-semibold"
            >
              Back to chat
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6">
        {/* Stays on the page while it loads, so a screen reader reads the answer when it arrives. */}
        <p role="status" className="sr-only">
          {isLoading || !audit
            ? ""
            : openedItem
              ? `Item ${openedItem.number} is open in the list: ${openedItem.text}`
              : buyerAnswer(audit).headline}
        </p>
        {isLoading ? (
          <section
            aria-label="Loading car check"
            className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-6"
          >
            <div className="bg-bg-tertiary h-6 w-56 animate-pulse rounded-md motion-reduce:animate-none" />
            <div className="bg-bg-tertiary h-64 w-full animate-pulse rounded-lg motion-reduce:animate-none" />
            <p className="text-text-secondary text-sm">
              Getting the DVLA and MOT records for{" "}
              <span className="font-mono font-semibold">{normalised}</span>...
            </p>
          </section>
        ) : errorMessage || !audit ? (
          <section
            role="alert"
            className="border-status-danger/40 bg-bg-secondary flex flex-col gap-4 rounded-lg border p-6"
          >
            <div className="text-status-danger flex items-center gap-2 text-sm font-bold">
              <ShieldAlertIcon className="h-5 w-5 shrink-0" />
              <h1>We could not check {normalised || "this car"}</h1>
            </div>
            <p className="text-text-secondary text-sm">
              {errorMessage ?? "We could not find this number plate."}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {SAMPLE_PLATES.map((plate) => (
                <Link
                  key={plate}
                  href={`/cases/${normaliseReg(plate)}`}
                  className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary inline-flex min-h-11 items-center rounded-full border px-4 font-mono text-xs font-semibold"
                >
                  Check {plate}
                </Link>
              ))}
              <Link
                href="/"
                className="bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex min-h-11 items-center rounded-full px-4 text-xs font-bold"
              >
                Return home
              </Link>
            </div>
          </section>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-text-primary text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {[
                    audit.vehicle.yearOfManufacture
                      ? String(audit.vehicle.yearOfManufacture)
                      : null,
                    audit.vehicle.make,
                    audit.vehicle.model !== "Unknown" ? audit.vehicle.model : null,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </h1>
              </div>
            </div>

            <BuyerAnswer audit={audit} />
            <div className="grid gap-6 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] min-[900px]:items-start">
              <div
                id={CAR_ID}
                className="min-w-0 scroll-mt-4 min-[900px]:order-2 min-[900px]:[@media(min-height:640px)]:sticky min-[900px]:[@media(min-height:640px)]:top-4"
              >
                <CaseFileShowroomStage
                  audit={audit}
                  faults={pinnedFaults}
                  selectedDefectId={selectedDefectId}
                  onSelectDefect={selectFromCar}
                />
              </div>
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
            </div>
            <CarFacts audit={audit} />

            <NotChecked />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="flex flex-col gap-6 lg:col-span-7">
                <section
                  aria-label="Mileage"
                  className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-text-primary flex items-center gap-2 text-sm font-bold tracking-wide uppercase">
                      <GaugeIcon className="text-accent-primary h-4 w-4 shrink-0" />
                      <span>Mileage</span>
                    </h2>
                    <span className="text-text-tertiary font-mono text-xs tabular-nums">
                      {audit.verification.clockingDetected
                        ? "The mileage went down"
                        : resolveMileageStatus(audit) === "no_drop"
                          ? `About ${audit.verification.averageAnnualMiles.toLocaleString("en-GB")} miles a year`
                          : MILEAGE_LABELS[resolveMileageStatus(audit)]}
                    </span>
                  </div>

                  <CaseFileOdometerSparkline audit={audit} />
                </section>

                <section
                  aria-label="MOT history"
                  className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-text-primary flex items-center gap-2 text-sm font-bold tracking-wide uppercase">
                      <WrenchIcon className="text-accent-primary h-4 w-4 shrink-0" />
                      <span>MOT history</span>
                    </h2>
                    <span className="text-text-tertiary font-mono text-xs tabular-nums">
                      {wasMotHistoryRead(audit)
                        ? `${audit.motHistory.length} ${audit.motHistory.length === 1 ? "test" : "tests"}`
                        : "Not checked"}
                    </span>
                  </div>

                  <MotHistoryAccordion
                    tests={audit.motHistory}
                    historyRead={wasMotHistoryRead(audit)}
                  />
                </section>
              </div>
              <div className="flex flex-col gap-6 lg:col-span-5">
                <section
                  aria-label="Car details"
                  className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5"
                >
                  <h2 className="text-text-primary text-sm font-bold tracking-wide uppercase">
                    Car details
                  </h2>

                  <dl className="divide-border-primary/60 divide-y text-sm">
                    {[
                      ["Registration", audit.vehicle.registrationNumber],
                      ["Make", audit.vehicle.make],
                      ["Model", audit.vehicle.model],
                      [
                        "Year of manufacture",
                        audit.vehicle.yearOfManufacture !== null
                          ? String(audit.vehicle.yearOfManufacture)
                          : "Not recorded",
                      ],
                      ["Colour", audit.vehicle.colour],
                      ["Fuel type", audit.vehicle.fuelType],
                      [
                        "Engine capacity",
                        audit.vehicle.engineCapacityCc !== null
                          ? `${audit.vehicle.engineCapacityCc.toLocaleString("en-GB")} cc`
                          : "Not recorded",
                      ],
                      [
                        "CO2 emissions",
                        audit.vehicle.co2Emissions !== null
                          ? `${audit.vehicle.co2Emissions} g/km`
                          : "Not recorded",
                      ],
                      ["Euro status", audit.vehicle.euroStatus],
                      [
                        "Tax status",
                        audit.vehicle.taxDueDate
                          ? `${audit.vehicle.taxStatus} (due ${formatDate(audit.vehicle.taxDueDate)})`
                          : audit.vehicle.taxStatus,
                      ],
                      [
                        "MOT status",
                        audit.vehicle.motExpiryDate
                          ? `${audit.vehicle.motStatus} (expires ${formatDate(audit.vehicle.motExpiryDate)})`
                          : audit.vehicle.motStatus,
                      ],
                      [
                        "Last logbook (V5C)",
                        formatDate(audit.vehicle.dateOfLastV5CIssued ?? "Not recorded"),
                      ],
                      [
                        "First registered",
                        formatMonth(audit.vehicle.monthOfFirstRegistration ?? "Not recorded"),
                      ],
                      [
                        "Marked for export",
                        audit.vehicle.markedForExport === null
                          ? "Not recorded"
                          : audit.vehicle.markedForExport
                            ? "Yes"
                            : "No",
                      ],
                    ].map(([label, value]) => (
                      <div key={label} className="flex items-baseline justify-between gap-4 py-2">
                        <dt className="text-text-tertiary text-xs">{label}</dt>
                        <dd className="text-text-primary text-right font-mono text-xs font-semibold">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  <p className="text-text-tertiary border-border-primary border-t pt-3 text-xs leading-relaxed">
                    Contains public sector information from DVLA and DVSA licensed under the{" "}
                    <a
                      href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-text-link inline-flex min-h-11 items-center underline underline-offset-2"
                    >
                      Open Government Licence v3.0
                    </a>
                    .
                  </p>
                </section>

                <section
                  aria-label="Check another car"
                  className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5"
                >
                  <h2 className="text-text-primary text-sm font-bold tracking-wide uppercase">
                    Check another car
                  </h2>

                  <form onSubmit={handleSwitchSubmit} className="flex flex-wrap gap-2">
                    <label htmlFor="case-switch-reg" className="sr-only">
                      Another number plate
                    </label>
                    <input
                      id="case-switch-reg"
                      type="text"
                      value={switchPlate}
                      onChange={(e) => setSwitchPlate(e.target.value)}
                      placeholder="e.g. YP17 KRB"
                      className="border-border-primary bg-bg-primary text-text-primary min-h-11 min-w-0 flex-1 rounded-md border px-3 font-mono text-xs font-semibold uppercase"
                    />
                    <button
                      type="submit"
                      className="bg-cta-bg text-cta-ink hover:bg-cta-hover min-h-11 cursor-pointer rounded-md px-4 text-xs font-bold"
                    >
                      Check
                    </button>
                  </form>

                  <div className="flex flex-wrap gap-2">
                    {SAMPLE_PLATES.map((plate) => (
                      <Link
                        key={plate}
                        href={`/cases/${normaliseReg(plate)}`}
                        className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary inline-flex min-h-11 items-center rounded-full border px-3.5 font-mono text-xs font-semibold"
                      >
                        {plate}
                      </Link>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary hover:bg-surface-hover inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md border px-4 text-xs font-semibold"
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
                </section>

                <AgentRunTelemetryRail registrationNumber={audit.vehicle.registrationNumber} />
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
