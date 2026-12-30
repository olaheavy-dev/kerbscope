import { ChevronDownIcon } from "@/components/Icons";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import {
  mileageGap,
  MILEAGE_GAP_SENTENCES,
  MILEAGE_LABELS,
  MILEAGE_NOT_CHECKED_SENTENCE,
  resolveMileageStatus,
  wasMotHistoryRead,
  yearlyMiles,
} from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";

const WIDTH = 460;
const HEIGHT = 120;
const PAD = 10;

const miles = (value: number) => value.toLocaleString("en-GB");

function summary(audit: VehicleAuditResponse, dates: string[]): string {
  if (!wasMotHistoryRead(audit)) return MILEAGE_NOT_CHECKED_SENTENCE;
  if (dates.length === 0) return "No mileage readings recorded yet.";
  const status = resolveMileageStatus(audit);
  const gap = mileageGap(audit);
  if (status === "not_enough" && gap) {
    return gap === "too_few"
      ? "We need at least 2 readings to compare mileage."
      : MILEAGE_GAP_SENTENCES[gap];
  }
  const yearly = yearlyMiles(audit);
  return status === "no_drop" && yearly > 0
    ? `${MILEAGE_LABELS.no_drop}. About ${miles(yearly)} miles a year.`
    : `${MILEAGE_LABELS[status]}.`;
}

/** The mileage at each MOT, as a line anyone can read at a glance, with every reading behind it. */
export function MileageOverTime({ audit }: { audit: VehicleAuditResponse }) {
  const points = audit.motHistory
    .filter((test) => test.odometerAvailable)
    .map(({ completedDate, odometerMiles }) => ({ date: completedDate, value: odometerMiles }));
  const first = points[0];
  const last = points.at(-1);
  const hasLine = new Set(points.map(({ date }) => date)).size >= 2;
  const isDrop = (index: number) => index > 0 && points[index]!.value < points[index - 1]!.value;

  const values = points.map(({ value }) => value);
  const days = points.map(({ date }) => Date.parse(date));
  const scale = (value: number, all: number[], size: number) => {
    const low = Math.min(...all);
    return PAD + ((value - low) / Math.max(1, Math.max(...all) - low)) * (size - PAD * 2);
  };
  const dots = points.map(({ value }, index) => ({
    x: scale(days[index]!, days, WIDTH),
    y: HEIGHT - scale(value, values, HEIGHT),
  }));

  return (
    <section
      aria-labelledby="mileage"
      className="border-border-primary bg-bg-secondary flex min-w-0 flex-col gap-4 rounded-lg border p-4 sm:p-6"
    >
      <div>
        <h2 id="mileage" className="text-text-primary text-xl font-bold">
          Mileage over time
        </h2>
        <p className="text-text-secondary mt-1 text-base leading-relaxed">
          {summary(
            audit,
            points.map(({ date }) => date),
          )}
        </p>
      </div>
      {/* Readings from one day have no line to draw. */}
      {hasLine ? (
        <div>
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            role="img"
            aria-label={`Mileage from ${miles(first!.value)} to ${miles(last!.value)} miles across ${points.length} readings`}
            className="h-auto w-full"
          >
            {dots.slice(1).map(({ x, y }, index) => (
              <line
                key={index}
                x1={dots[index]!.x}
                y1={dots[index]!.y}
                x2={x}
                y2={y}
                stroke={
                  isDrop(index + 1) ? "var(--color-status-danger)" : "var(--color-accent-primary)"
                }
                strokeWidth={3}
                strokeLinecap="round"
                strokeDasharray={isDrop(index + 1) ? "7 7" : undefined}
              />
            ))}
            {dots.map(({ x, y }, index) => (
              <circle
                key={index}
                cx={x}
                cy={y}
                r={5}
                fill={isDrop(index) ? "var(--color-status-danger)" : "var(--color-accent-primary)"}
              />
            ))}
          </svg>
          <div aria-hidden="true" className="mt-2 flex flex-wrap justify-between gap-x-6 gap-y-1">
            {[first!, last!].map(({ date, value }, index) => (
              <p key={index} className={index === 1 ? "text-right" : ""}>
                <span className="text-text-primary block text-base font-semibold">
                  {miles(value)} miles
                </span>
                <span className="text-text-secondary block text-sm">{formatDate(date)}</span>
              </p>
            ))}
          </div>
        </div>
      ) : null}
      {/* The line above shows both of two readings. */}
      {points.length > 2 || (points.length > 0 && !hasLine) ? (
        <details className="group">
          <summary className="text-text-primary flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold underline underline-offset-4 [&::-webkit-details-marker]:hidden">
            {points.length === 1 ? "See the reading" : `See all ${points.length} readings`}
            <ChevronDownIcon className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <ul className="divide-border-primary divide-y">
            {points.map(({ date, value }, index) => {
              const change = index > 0 ? value - points[index - 1]!.value : null;
              return (
                <li
                  key={index}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5"
                >
                  <span className="text-text-secondary text-sm">{formatDate(date)}</span>
                  <span className="text-right">
                    <span className="text-text-primary block text-base font-semibold">
                      {miles(value)} miles
                    </span>
                    {change === null ? null : (
                      <span
                        className={`block text-sm ${change < 0 ? "text-status-danger font-semibold" : "text-text-secondary"}`}
                      >
                        {change < 0
                          ? `${miles(-change)} fewer than the reading before`
                          : `${miles(change)} more than the reading before`}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
