import type { ReactNode } from "react";
import { ChevronDownIcon } from "@/components/Icons";
import type { MotTestRecord, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { plainName, sentenceCase } from "@/lib/vehicles/carName";
import { MOT_NOT_CHECKED_SENTENCE, wasMotHistoryRead } from "@/lib/vehicles/checks";
import { formatDate, formatMonth } from "@/lib/vehicles/dates";
import { isFault, severityLabel } from "@/lib/vehicles/faults";
import {
  SEVERITY_BADGE_CLASS,
  motResultTone,
  severityTone,
  type MotResultTone,
} from "@/lib/vehicles/severity";

const RESULT_BADGE_CLASS: Record<MotResultTone, string> = {
  pass: "border-status-success/40 bg-status-success-soft text-status-success",
  fail: "border-status-danger/40 bg-bg-secondary text-status-danger",
  unknown: "border-border-primary bg-bg-tertiary text-text-secondary",
};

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
          <h3 className="text-text-primary flex-1 text-base font-bold">{title}</h3>
          <span className="text-text-secondary text-right text-sm tabular-nums">{summary}</span>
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
