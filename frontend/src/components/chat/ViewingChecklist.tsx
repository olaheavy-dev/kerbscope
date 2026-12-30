import { useId, useState } from "react";

import { LINK_CLASS } from "@/components/chat/ChatCards";
import { ChecklistRoad } from "@/components/chat/ChecklistRoad";
import { noDriveReason } from "@/components/chat/noDrive";
import { ChevronDownIcon, LinkOutIcon } from "@/components/Icons";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import {
  BUYING_CHECKS_URL,
  readTicks,
  saveTicks,
  type ViewingCheck,
  viewingChecks,
} from "@/lib/vehicles/viewing";

/** What to look at when the buyer goes to see the car. The ticks stay in this browser. */
export function ViewingChecklist({
  audit,
  isTitled = true,
}: {
  audit: VehicleAuditResponse;
  /** False where the window already has this title: a second one is then only the name of the card. */
  isTitled?: boolean;
}) {
  const { registrationNumber } = audit.vehicle;
  const domId = useId();
  const { own, any } = viewingChecks(audit, noDriveReason(audit));
  // The window makes this only when it opens, so there is no server page that could differ from it.
  const [ticked, setTicked] = useState(() => readTicks(registrationNumber));
  const [isKept, setIsKept] = useState(true);
  const all = [...own, ...any];
  const done = all.filter(({ id }) => ticked.includes(id)).length;

  function toggle(id: string) {
    const known = ticked.filter((one) => all.some((check) => check.id === one));
    const next = known.includes(id) ? known.filter((one) => one !== id) : [...known, id];
    setTicked(next);
    setIsKept(saveTicks(registrationNumber, next));
  }
  const insured = any.filter(({ id }) => id === "insured");
  const others = any.filter(({ id }) => id !== "insured");
  const othersLabel = `${insured.length > 0 ? "Other checks" : "Checks"} for any car (${others.length})`;
  const rows = (label: string, checks: ViewingCheck[]) => (
    <ul aria-label={label} className="mt-2 flex flex-col gap-1.5">
      {checks.map(({ id, text, why }) => (
        <li key={id}>
          <label className="hover:bg-surface-hover has-checked:bg-accent-soft -mx-3 flex min-h-11 cursor-pointer gap-4 rounded-md p-3 sm:-mx-3.5 sm:p-3.5">
            <input
              type="checkbox"
              checked={ticked.includes(id)}
              onChange={() => toggle(id)}
              aria-describedby={`${domId}-${all.findIndex((check) => check.id === id)}`}
              aria-label={text}
              className="h-6.5 w-6.5 shrink-0 cursor-pointer"
            />
            <span className="min-w-0">
              <span className="text-text-primary block text-lg leading-snug font-semibold">
                {text}
              </span>
              <span
                id={`${domId}-${all.findIndex((check) => check.id === id)}`}
                className="text-text-secondary mt-0.5 block text-base leading-relaxed break-words"
              >
                {why}
              </span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
  const list = (label: string, checks: ViewingCheck[]) =>
    checks.length > 0 ? (
      <div>
        <h3 className="text-text-primary text-xl font-bold">{label}</h3>
        {rows(label, checks)}
      </div>
    ) : null;

  return (
    <section
      aria-labelledby={isTitled ? "viewing" : undefined}
      aria-label={isTitled ? undefined : "Viewing checklist"}
      className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-4 sm:p-6"
    >
      <div className="bg-scene-sky -mx-4 -mt-4 overflow-hidden rounded-t-[calc(var(--radius-lg)-1px)] text-white sm:-mx-6 sm:-mt-6">
        <div className="px-4 pt-4 sm:px-6 sm:pt-5">
          {isTitled ? (
            <h2 id="viewing" className="mb-0.5 text-xl font-bold">
              Viewing checklist
            </h2>
          ) : null}
          <p role="status" className="text-2xl leading-tight font-bold tracking-tight">
            {done} of {all.length} done.
          </p>
        </div>
        <ChecklistRoad done={done} total={all.length} />
      </div>
      {list("For this car", own)}
      {list("For any car", insured)}
      <details className="group border-border-primary border-y">
        <summary className="hover:bg-surface-hover flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2 [&::-webkit-details-marker]:hidden">
          <h3 className="text-text-primary text-lg font-bold">{othersLabel}</h3>
          <ChevronDownIcon className="text-text-secondary h-5 w-5 shrink-0 group-open:rotate-180" />
        </summary>
        <div className="pb-2">{rows(othersLabel, others)}</div>
      </details>
      <p className="text-text-secondary text-sm leading-relaxed">
        {isKept
          ? "Your progress is saved in this browser only."
          : "This browser cannot save your progress, so it is cleared when you close the page."}{" "}
        <a
          href={BUYING_CHECKS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK_CLASS}
        >
          GOV.UK&apos;s checks for a used car
          <LinkOutIcon />
        </a>
      </p>
    </section>
  );
}
