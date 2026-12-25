import type { ReactNode } from "react";
import { ChevronDownIcon } from "@/components/Icons";
import type { MotTestRecord, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { plainName, sentenceCase } from "@/lib/vehicles/carName";
import {
  MILEAGE_LABELS,
  MILEAGE_NOT_CHECKED_SENTENCE,
  MOT_NOT_CHECKED_SENTENCE,
  resolveMileageStatus,
  wasMotHistoryRead,
} from "@/lib/vehicles/checks";
import { formatDate, formatMonth } from "@/lib/vehicles/dates";
import { isFault, severityLabel } from "@/lib/vehicles/faults";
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
        <table className="w-full border-collapse text-left text-xs tabular-nums">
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
            className="border-border-primary bg-bg-primary/60 group rounded-lg border"
          >
            <summary className="text-text-primary flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                    RESULT_BADGE_CLASS[motResultTone(test.result)]
                  }`}
                >
                  {sentenceCase(test.result)}
                </span>
                <span className="text-xs font-semibold tabular-nums">
                  {formatDate(test.completedDate)}
                </span>
                <span className="text-text-secondary text-xs tabular-nums">
                  {test.odometerAvailable
                    ? `${test.odometerMiles.toLocaleString("en-GB")} ${test.odometerUnit || "mi"}`
                    : "Odometer not recorded"}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="text-text-tertiary text-xs">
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
                          className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${SEVERITY_BADGE_CLASS[severityTone(defect.severity)]}`}
                        >
                          {severityLabel(defect.severity)}
                        </span>
                        <span className="text-text-tertiary text-xs">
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

/** Closed until someone opens it, so the page stays short. */
function Drawer({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="border-border-primary bg-bg-secondary rounded-lg border">
      <details className="group/drawer">
        <summary className="hover:bg-surface-hover flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-3">
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4">
            <h3 className="text-text-primary text-base font-bold">{title}</h3>
            <span className="text-text-secondary text-sm tabular-nums">{summary}</span>
          </span>
          <ChevronDownIcon className="text-text-tertiary h-5 w-5 shrink-0 transition-transform group-open/drawer:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="px-4 pt-1 pb-4">{children}</div>
      </details>
    </section>
  );
}

function CarDetails({ vehicle }: { vehicle: VehicleAuditResponse["vehicle"] }) {
  return (
    <dl className="divide-border-primary/60 divide-y text-sm">
      {[
        ["Registration", vehicle.registrationNumber],
        ["Make", plainName(vehicle.make)],
        ["Model", plainName(vehicle.model)],
        [
          "Year of manufacture",
          vehicle.yearOfManufacture !== null ? String(vehicle.yearOfManufacture) : "Not recorded",
        ],
        ["Colour", sentenceCase(vehicle.colour)],
        ["Fuel type", sentenceCase(vehicle.fuelType)],
        [
          "Engine capacity",
          vehicle.engineCapacityCc !== null
            ? `${vehicle.engineCapacityCc.toLocaleString("en-GB")} cc`
            : "Not recorded",
        ],
        [
          "CO2 emissions",
          vehicle.co2Emissions !== null ? `${vehicle.co2Emissions} g/km` : "Not recorded",
        ],
        ["Euro status", vehicle.euroStatus],
        [
          "Tax status",
          vehicle.taxDueDate
            ? `${vehicle.taxStatus} (due ${formatDate(vehicle.taxDueDate)})`
            : vehicle.taxStatus,
        ],
        [
          "MOT status",
          vehicle.motExpiryDate
            ? `${vehicle.motStatus} (expires ${formatDate(vehicle.motExpiryDate)})`
            : vehicle.motStatus,
        ],
        ["Last logbook (V5C)", formatDate(vehicle.dateOfLastV5CIssued ?? "Not recorded")],
        ["First registered", formatMonth(vehicle.monthOfFirstRegistration ?? "Not recorded")],
        [
          "Marked for export",
          vehicle.markedForExport === null
            ? "Not recorded"
            : vehicle.markedForExport
              ? "Yes"
              : "No",
        ],
      ].map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-4 py-2">
          <dt className="text-text-secondary text-sm">{label}</dt>
          <dd className="text-text-primary text-right text-sm font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The full records, for anyone who wants to check the answer. */
export function CarRecords({ audit }: { audit: VehicleAuditResponse }) {
  const mileage = resolveMileageStatus(audit);
  const tests = audit.motHistory.length;
  return (
    <section aria-labelledby="records" className="flex flex-col gap-2.5">
      <h2 id="records" className="text-text-primary text-xl font-bold">
        The records behind this
      </h2>
      <Drawer
        title="MOT history"
        summary={
          wasMotHistoryRead(audit) ? `${tests} ${tests === 1 ? "test" : "tests"}` : "Not checked"
        }
      >
        <MotHistoryAccordion tests={audit.motHistory} historyRead={wasMotHistoryRead(audit)} />
      </Drawer>
      <Drawer
        title="Mileage"
        summary={
          mileage === "no_drop"
            ? `About ${audit.verification.averageAnnualMiles.toLocaleString("en-GB")} miles a year`
            : MILEAGE_LABELS[mileage]
        }
      >
        <CaseFileOdometerSparkline audit={audit} />
      </Drawer>
      <Drawer title="Car details" summary="From DVLA">
        <CarDetails vehicle={audit.vehicle} />
      </Drawer>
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
  );
}
