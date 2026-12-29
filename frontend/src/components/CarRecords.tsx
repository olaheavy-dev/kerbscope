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
                <span className="text-xs font-semibold">{formatDate(test.completedDate)}</span>
                <span className="text-text-secondary text-xs">
                  {test.odometerAvailable
                    ? `${test.odometerMiles.toLocaleString("en-GB")} ${test.odometerUnit === "km" ? "km" : "miles"}`
                    : "Mileage not recorded"}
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
                <p className="text-text-secondary text-xs">No faults recorded.</p>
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
                        {isFault(defect) ? null : (
                          <span className="text-text-tertiary text-xs">Note from the tester</span>
                        )}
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
          <span className="text-text-secondary text-right text-sm">{summary}</span>
          <ChevronDownIcon className="text-text-tertiary h-5 w-5 shrink-0 transition-transform group-open/drawer:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="px-4 pt-1 pb-4">{children}</div>
      </details>
    </section>
  );
}

/** A row with nothing in it says nothing. One line at the end names what DVLA left out. */
function CarDetails({ vehicle }: { vehicle: VehicleAuditResponse["vehicle"] }) {
  const words = (value: string) => (/^(?:unknown|)$/i.test(value.trim()) ? null : value);
  const withDate = (status: string, word: string, date: string | null) =>
    words(status) && date ? `${status} (${word} ${formatDate(date)})` : words(status);
  const { yearOfManufacture, engineCapacityCc, co2Emissions, markedForExport } = vehicle;
  const rows: [label: string, value: string | null, name: string][] = [
    ["Number plate", vehicle.registrationNumber, "number plate"],
    ["Make", words(plainName(vehicle.make)), "make"],
    ["Model", words(plainName(vehicle.model)), "model"],
    ["Year of manufacture", yearOfManufacture?.toString() ?? null, "year of manufacture"],
    ["Colour", words(sentenceCase(vehicle.colour)), "colour"],
    ["Fuel type", words(sentenceCase(vehicle.fuelType)), "fuel type"],
    [
      "Engine capacity",
      engineCapacityCc === null ? null : `${engineCapacityCc.toLocaleString("en-GB")} cc`,
      "engine capacity",
    ],
    ["CO2 emissions", co2Emissions === null ? null : `${co2Emissions} g/km`, "CO2 emissions"],
    ["Euro status", words(vehicle.euroStatus), "Euro status"],
    ["Tax status", withDate(vehicle.taxStatus, "due", vehicle.taxDueDate), "tax status"],
    ["MOT status", withDate(vehicle.motStatus, "expires", vehicle.motExpiryDate), "MOT status"],
    [
      "Last logbook (V5C)",
      vehicle.dateOfLastV5CIssued ? formatDate(vehicle.dateOfLastV5CIssued) : null,
      "last logbook date",
    ],
    [
      "First registered",
      vehicle.monthOfFirstRegistration ? formatMonth(vehicle.monthOfFirstRegistration) : null,
      "first registration",
    ],
    [
      "Marked for export",
      markedForExport === null ? null : markedForExport ? "Yes" : "No",
      "export marker",
    ],
  ];
  const missing = rows.filter(([, value]) => value === null).map(([, , name]) => name);
  return (
    <>
      <dl className="divide-border-primary/60 divide-y text-sm">
        {rows.map(([label, value]) =>
          value === null ? null : (
            <div key={label} className="flex items-baseline justify-between gap-4 py-2">
              <dt className="text-text-secondary text-sm">{label}</dt>
              <dd className="text-text-primary text-right text-sm font-semibold">{value}</dd>
            </div>
          ),
        )}
      </dl>
      {missing.length > 0 ? (
        <p className="text-text-secondary mt-3 text-sm leading-relaxed">
          Not on the DVLA record: {missing.join(", ")}.
        </p>
      ) : null}
    </>
  );
}

/** The full records, for anyone who wants to check the answer. */
export function CarRecords({ audit }: { audit: VehicleAuditResponse }) {
  const tests = audit.motHistory.length;
  return (
    <section aria-labelledby="records" className="flex flex-col gap-2.5">
      <h2 id="records" className="text-text-primary text-xl font-bold">
        Full records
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
