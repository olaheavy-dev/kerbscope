import type { ReactNode } from "react";

import {
  CalendarCheckIcon,
  GaugeIcon,
  OpenLockIcon,
  PoundIcon,
  RecordIcon,
  SpeechIcon,
  WriteOffIcon,
} from "@/components/Icons";
import { FaultLine } from "./FaultLine";

/**
 * DVSA's own words for an advisory about a brake disc: item 30335 in item_detail.csv, in the lookup file on this page.
 * The proof for every sentence below is in docs/superpowers/plans/2026-12-29-follow-one-fault.md.
 */
const SOURCE_URL =
  "https://www.data.gov.uk/dataset/c63fca52-ae4c-4b75-bab5-8b4735e1a4c9/anonymised-mot-tests-and-results";

const COLUMN_CLASS = "mx-auto w-full max-w-[1320px] px-4 sm:px-8";
/** One column on a phone. On a laptop, the words and the picture change sides, as the line does. */
const STEP_CLASS = "grid lg:items-center lg:gap-18";
const PICTURE_RIGHT_CLASS = "lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]";
const PICTURE_LEFT_CLASS = "lg:grid-cols-[minmax(0,8fr)_minmax(0,5fr)]";
/** On a phone, the line goes down on the left of the words. The line is at z-1, under the words and the cards. */
const WORDS_CLASS = "relative z-2 ml-7 lg:ml-0";
const HEADING_CLASS =
  "text-[1.375rem] leading-tight font-semibold tracking-[-0.02em] text-balance lg:text-3xl";

/** What happens with one fault, in four steps under the chat (#375). It needs no code to be read. */
export function FollowOneFault({ isPaidOn = false }: { isPaidOn?: boolean }) {
  return (
    <section aria-labelledby="follow-one-fault" className="flex flex-1 flex-col">
      <FaultLine />
      <div
        className={`${COLUMN_CLASS} flex flex-col gap-14 pt-4 pb-10 lg:gap-18 lg:pt-10 lg:pb-20`}
      >
        <div className={`${STEP_CLASS} ${PICTURE_RIGHT_CLASS} gap-7`}>
          <div data-line="title" className={WORDS_CLASS}>
            <div className="flex flex-wrap items-center gap-3">
              <h2
                id="follow-one-fault"
                className="text-3xl leading-[1.1] font-semibold tracking-[-0.03em] text-balance lg:text-[2.75rem]"
              >
                Follow one fault
              </h2>
              <p className="text-text-secondary border-border-secondary rounded-sm border border-dashed px-2 py-0.5 text-sm font-semibold">
                Example
              </p>
            </div>
            <h3 className={`${HEADING_CLASS} mt-3 lg:mt-5`}>See the fault on the car</h3>
          </div>
          <figure
            data-line="slip"
            className="bg-bg-secondary border-border-primary relative z-2 rounded-md border px-4.5 pt-4 pb-1.5 lg:px-6 lg:pt-5.5 lg:pb-3"
          >
            <figcaption className="text-text-secondary text-sm font-semibold">
              The tester wrote
            </figcaption>
            <p className="mt-1 text-lg leading-normal lg:text-[1.375rem]">
              Nearside{" "}
              <strong className="decoration-status-warning font-semibold underline decoration-[0.16em] underline-offset-[0.2em] [text-decoration-skip-ink:none]">
                front brake disc
              </strong>{" "}
              worn, pitted or scored, but not seriously weakened
            </p>
            <p className="mt-1">
              <a
                href={SOURCE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-text-secondary hover:text-text-primary inline-flex min-h-11 items-center text-sm underline underline-offset-[3px]"
              >
                Source: DVSA MOT data
              </a>
            </p>
          </figure>
        </div>

        <div className={`${STEP_CLASS} ${PICTURE_LEFT_CLASS} gap-13`}>
          <div data-line="rules" data-line-clear className={`${WORDS_CLASS} lg:order-2`}>
            <h3 className={HEADING_CLASS}>We do not guess</h3>
            <p className="text-text-secondary mt-2 max-w-[34ch] text-base leading-normal text-balance">
              Fixed rules decide. AI only helps choose what to show.
            </p>
          </div>
          <div
            data-line="grades"
            className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2 lg:gap-3"
          >
            <Grades
              id="mot-fail"
              name="MOT fail"
              className="bg-status-danger/10"
              nameClass="text-status-danger"
              isInTheWay
            >
              <Grade>Dangerous</Grade>
              <Grade>Major</Grade>
            </Grades>
            <Grades
              id="not-a-fail"
              name="Not a fail"
              className="bg-accent-soft"
              nameClass="text-accent-primary"
            >
              <Grade>Minor</Grade>
              <Grade isExample>Advisory</Grade>
            </Grades>
          </div>
        </div>

        <div className={`${STEP_CLASS} ${PICTURE_RIGHT_CLASS} gap-13`}>
          <div data-line="ask" data-line-clear className={WORDS_CLASS}>
            <h3 className={HEADING_CLASS}>Know what to ask</h3>
          </div>
          <div
            data-line="question"
            className="bg-accent-soft relative z-2 flex flex-wrap gap-3.5 rounded-lg rounded-bl-sm px-5.5 py-5 lg:gap-5 lg:px-9 lg:py-8"
          >
            <SpeechIcon className="text-accent-primary mt-1 h-6 w-6 shrink-0 lg:h-9 lg:w-9" />
            <p className="min-w-0 flex-1 basis-48 text-[1.375rem] leading-[1.35] font-semibold tracking-[-0.01em] text-balance lg:text-[2rem]">
              Has this been checked or put right? Can I see the bill?
            </p>
          </div>
        </div>
      </div>

      <div
        data-line="band"
        className="dark-panel brand-band bg-bg-primary text-text-primary mt-auto"
      >
        <div
          className={`${COLUMN_CLASS} grid gap-12 py-11 lg:grid-cols-[minmax(0,4fr)_minmax(0,9fr)] lg:items-center lg:gap-18 lg:py-20`}
        >
          <div data-line="limits" data-line-clear className={WORDS_CLASS}>
            <h3 className={HEADING_CLASS}>We say what we do not check</h3>
          </div>
          <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr] lg:items-start lg:gap-4">
            <div
              data-line="checked"
              className="bg-logo-beam text-logo-car rounded-md px-9 py-5 [clip-path:polygon(9%_0,91%_0,100%_100%,0_100%)] lg:px-8 lg:pt-7 lg:pb-8 xl:px-12"
            >
              <Checks id="checked" name="Checked" lampClass="bg-cta-ink text-cta-bg">
                {[
                  { name: "MOT", Icon: RecordIcon },
                  { name: "Mileage", Icon: GaugeIcon },
                  { name: "Tax", Icon: CalendarCheckIcon },
                ]}
              </Checks>
            </div>
            <div className="py-5 lg:pt-7 lg:pb-8">
              <Checks
                id="not-checked"
                name="Not checked"
                lampClass="border-border-secondary text-text-secondary border-2 border-dashed"
              >
                {[
                  { name: "Money owed", Icon: PoundIcon },
                  { name: "Theft", Icon: OpenLockIcon },
                  { name: "Write-offs", Icon: WriteOffIcon },
                ]}
              </Checks>
              {/* With paid checks on, we sell this check ourselves (#233). */}
              {isPaidOn ? null : (
                <p
                  data-line-clear
                  className="text-text-secondary mx-auto mt-5 max-w-[44ch] text-center text-[0.9375rem] leading-normal text-balance"
                >
                  Before you pay for a used car, get a check that covers all three from another
                  company.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Grades({
  id,
  name,
  className,
  nameClass,
  isInTheWay,
  children,
}: {
  id: string;
  name: string;
  className: string;
  nameClass: string;
  /** The line goes to the other group, and must not pass over this one. */
  isInTheWay?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      data-line-clear={isInTheWay}
      className={`flex min-w-0 flex-col-reverse justify-end gap-2.5 rounded-lg p-3.5 lg:gap-4 lg:p-5 ${className}`}
    >
      <p
        id={id}
        data-line-clear
        className={`w-fit text-[0.9375rem] font-semibold lg:text-lg ${nameClass}`}
      >
        {name}
      </p>
      <ul
        aria-labelledby={id}
        className="grid gap-2.5 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] lg:gap-3"
      >
        {children}
      </ul>
    </div>
  );
}

/** A person who chooses their own colours sees no fills, so the example then has a border. */
function Grade({ isExample, children }: { isExample?: boolean; children: string }) {
  return (
    <li
      data-line={isExample ? "advisory" : undefined}
      className={`relative z-2 grid min-h-11 items-center rounded-md px-3 py-1 font-semibold wrap-anywhere lg:min-h-16 lg:px-2.5 lg:text-lg ${isExample ? "bg-status-warning text-text-inverse forced-colors:border-2 forced-colors:border-[Highlight]" : "bg-bg-secondary text-text-secondary"}`}
    >
      <span>
        <span>{children}</span>
        {isExample ? <span className="sr-only">, the grade of this fault</span> : null}
      </span>
    </li>
  );
}

function Checks({
  id,
  name,
  lampClass,
  children,
}: {
  id: string;
  name: string;
  lampClass: string;
  children: { name: string; Icon: typeof RecordIcon }[];
}) {
  return (
    <>
      <p id={id} className="mb-3 text-center text-[0.9375rem] font-semibold">
        {name}
      </p>
      <ul aria-labelledby={id} className="flex flex-wrap justify-center gap-x-1 gap-y-3">
        {children.map(({ name: item, Icon }) => (
          <li
            key={item}
            className="flex flex-1 basis-18 flex-col items-center gap-2 text-center text-base leading-tight font-semibold"
          >
            <span
              className={`grid h-13 w-13 place-items-center rounded-full lg:h-16 lg:w-16 ${lampClass}`}
            >
              <Icon className="h-6 w-6 lg:h-7.5 lg:w-7.5" />
            </span>
            {item}
          </li>
        ))}
      </ul>
    </>
  );
}
