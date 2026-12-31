import type { ReactNode } from "react";

import { GuideDrawing } from "@/components/guides/GuideParts";
import { CarIcon, HelpIcon, PersonIcon } from "@/components/Icons";

/** From the question to one of its two answers. The line of the last answer ends there. */
function Branch({ isLast = false, children }: { isLast?: boolean; children: ReactNode }) {
  return (
    <li className="relative pt-5 pl-9 @max-[12rem]:pl-0">
      <svg
        viewBox="0 0 24 40"
        aria-hidden="true"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-border-secondary absolute top-0 left-4 h-10 w-6 overflow-visible @max-[12rem]:hidden"
      >
        <path d="M1 0V26a12 12 0 0 0 12 12H16" />
      </svg>
      {isLast ? null : (
        <span
          aria-hidden="true"
          className="bg-border-secondary absolute top-0 bottom-0 left-4 w-0.5 @max-[12rem]:hidden"
        />
      )}
      {children}
    </li>
  );
}

const BRANCH_NAME_CLASS =
  "flex min-h-10 items-center gap-2.5 text-base font-semibold @max-[12rem]:flex-col @max-[12rem]:items-start";

const STAGES = [
  {
    when: "30 days",
    what: "Refund",
    look: "bg-cta-bg text-cta-ink sm:rounded-l-md",
    width: "sm:basis-44",
  },
  {
    when: "Up to 6 months",
    what: "One repair or replacement first",
    look: "bg-accent-soft text-text-primary",
    width: "sm:flex-1",
  },
  {
    when: "Fault after 6 months",
    what: "You show it was there",
    look: "bg-bg-tertiary text-text-primary",
    width: "sm:flex-1",
  },
];

/** The first question, and the three stages of a car from a dealer. A private sale never reaches them. */
export function ReturnDrawing() {
  return (
    <GuideDrawing label="Dealer or private seller? From a dealer, you get a refund for 30 days, and one repair or replacement first up to 6 months. If the fault appears after 6 months, you show it was there. From a private seller, these time limits do not apply.">
      <div className="@container">
        <p className="flex items-center gap-3 text-lg leading-snug font-semibold @max-[12rem]:flex-col @max-[12rem]:items-start">
          <HelpIcon className="text-accent-primary h-8.5 w-8.5 shrink-0" />
          Dealer or private seller?
        </p>
        <ul>
          <Branch>
            <p className={BRANCH_NAME_CLASS}>
              <CarIcon className="text-accent-primary h-5.5 w-5.5 shrink-0" />A dealer
            </p>
            <p className="text-text-secondary mt-1 mb-2 text-base">You get the car, then:</p>
            <ol className="flex flex-col gap-1 sm:flex-row sm:items-stretch">
              {STAGES.map(({ when, what, look, width }, index) => (
                <li
                  key={when}
                  className={`flex min-w-0 flex-col gap-0.5 rounded-sm px-4 py-3 text-base leading-snug @max-[12rem]:px-1.5 ${look} ${width}`}
                >
                  <strong className="font-semibold">{when}</strong>
                  <span>{what}</span>
                  {index === 0 ? (
                    <span className="mt-1.5 flex items-start gap-2 text-sm leading-snug @max-[12rem]:flex-col">
                      <svg
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        className="mt-px h-4.5 w-4.5 shrink-0"
                      >
                        <circle cx="12" cy="12" r="11" fill="currentColor" />
                        <path
                          d="M9 8v8M15 8v8"
                          strokeWidth="2.75"
                          strokeLinecap="round"
                          className="stroke-cta-bg"
                        />
                      </svg>
                      Stops during a repair
                    </span>
                  ) : null}
                </li>
              ))}
            </ol>
          </Branch>
          <Branch isLast>
            <div className="border-border-secondary rounded-md border border-dashed px-4 py-2.5 @max-[12rem]:px-1.5">
              <p className={BRANCH_NAME_CLASS}>
                <PersonIcon className="text-accent-primary h-5.5 w-5.5 shrink-0" />A private seller
              </p>
              <p className="text-base leading-snug">These time limits do not apply.</p>
            </div>
          </Branch>
        </ul>
      </div>
    </GuideDrawing>
  );
}
