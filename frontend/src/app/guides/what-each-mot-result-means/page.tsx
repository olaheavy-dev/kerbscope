import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { type FaultLevel, FaultLevelShape } from "@/components/guides/FaultLevelShape";
import {
  GUIDE_CARD_CLASS,
  OfficialLink,
  OnThisPage,
  SENTENCE_LINK_CLASS,
  Source,
} from "@/components/guides/GuideParts";
import { InfoButton } from "@/components/InfoButton";
import { IconTile } from "@/components/IconTile";
import { PAGE_TITLE_CLASS, PageFrame, SECTION_TITLE_CLASS } from "@/components/PageParts";
import type { CarPart } from "@/components/partDrawings";
import { GUIDES_PAGE, MOT_RESULTS_GUIDE } from "@/lib/guides/guides";

export const metadata: Metadata = {
  title: `${MOT_RESULTS_GUIDE.title} | Kerbscope`,
  description: MOT_RESULTS_GUIDE.text,
};

/** The day that a person last read every source again. Change it only after doing so. */
const CHECKED = "29 December 2026";

const MANUAL =
  "https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles";
const GET_AN_MOT = "https://www.gov.uk/getting-an-mot";
const TEST_RESULT = (
  <OfficialLink href={`${GET_AN_MOT}/after-the-test`}>GOV.UK, MOT test result</OfficialLink>
);

const PARTS = [
  { id: "short", name: "Short answer" },
  { id: "levels", name: "The four levels" },
  { id: "drive", name: "Can you drive after a fail?" },
  { id: "examples", name: "The same part, at different levels" },
  { id: "check", name: "Check your car" },
] as const;

const TEXT_CLASS = "max-w-[68ch] text-base leading-normal";
const SECTION_CLASS = "flex scroll-mt-5 flex-col gap-4.5";

const LEVEL_NAME: Record<FaultLevel, string> = {
  dangerous: "Dangerous",
  major: "Major",
  minor: "Minor",
  advisory: "Advisory",
};

function Result({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-border-primary bg-bg-secondary min-w-0 rounded-lg border p-5">
      <h3 className="text-lg font-semibold">{title}</h3>
      {children}
    </div>
  );
}

function Level({ level, children }: { level: FaultLevel; children: ReactNode }) {
  return (
    // With very large text on a phone, the words go below the shape.
    <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2">
      <FaultLevelShape level={level} className="h-13 w-13" />
      <div className="flex min-w-0 flex-[1_1_9rem] flex-col gap-0.5">
        <h4 className="text-xl leading-tight font-semibold">{LEVEL_NAME[level]}</h4>
        <p className={TEXT_CLASS}>{children}</p>
      </div>
    </div>
  );
}

/** A warning in the short answer. It is always in view, and only a detail goes behind an info button. */
function DriveRule({
  level,
  info,
  children,
}: {
  level: FaultLevel;
  info?: ReactNode;
  children: ReactNode;
}) {
  return (
    // Without the browser's popover, the detail opens under the row, so the row has to wrap (InfoButton).
    <li data-explained className="flex flex-wrap items-center gap-x-2.5">
      <FaultLevelShape level={level} className="h-6 w-6" />
      <span className="max-w-[calc(100%-2.125rem)]">
        <strong>{LEVEL_NAME[level]}:</strong> {children}
      </span>
      {info}
    </li>
  );
}

function DriveCase({
  level,
  title,
  source,
  children,
}: {
  level: FaultLevel;
  title: string;
  source: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={GUIDE_CARD_CLASS}>
      <h3 className="flex items-center gap-3 text-lg leading-snug font-semibold">
        <FaultLevelShape level={level} />
        <span className="min-w-0">{title}</span>
      </h3>
      <p className={TEXT_CLASS}>{children}</p>
      <Source checked={CHECKED}>{source}</Source>
    </div>
  );
}

function Example({
  part,
  title,
  levels,
  source,
  children,
}: {
  part: CarPart;
  title: string;
  levels: readonly (readonly [FaultLevel, string])[];
  source: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={GUIDE_CARD_CLASS}>
      <h3 className="flex items-center gap-3 text-lg leading-snug font-semibold">
        <IconTile part={part} />
        <span className="min-w-0">{title}</span>
      </h3>
      <ul className="mt-2 mb-1 flex flex-col gap-2.5">
        {levels.map(([level, words]) => (
          <li
            key={level}
            className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 sm:grid-cols-[auto_5.75rem_minmax(0,1fr)]"
          >
            <FaultLevelShape level={level} />
            <strong className="pt-0.5 font-semibold">{LEVEL_NAME[level]}</strong>
            <span className="col-start-2 sm:col-start-3 sm:pt-0.5">{words}</span>
          </li>
        ))}
      </ul>
      {children ? <p className={TEXT_CLASS}>{children}</p> : null}
      <Source checked={CHECKED}>{source}</Source>
    </div>
  );
}

/** The owner approved every word here on 29 December 2026 (#292). A change needs a new answer from the owner. */
export default function MotResultsGuidePage() {
  return (
    <PageFrame>
      <div className="mx-auto w-full max-w-[1120px] px-4 pt-3 pb-14 sm:px-8">
        <Link
          href={GUIDES_PAGE.path}
          className="text-text-link inline-flex min-h-11 items-center text-base font-semibold underline underline-offset-4 hover:decoration-2"
        >
          All guides
        </Link>
        <div className="grid items-start gap-x-18 gap-y-10 min-[1080px]:grid-cols-[minmax(0,1fr)_14.5rem]">
          <article className="flex min-w-0 flex-col gap-12 wrap-break-word">
            <header>
              <h1 className={PAGE_TITLE_CLASS}>{MOT_RESULTS_GUIDE.title}</h1>
              <p className="text-text-secondary mt-2.5 text-base leading-7">
                This guide is for England, Scotland and Wales.{" "}
                <OfficialLink href={GET_AN_MOT}>
                  Northern Ireland has different MOT rules
                </OfficialLink>
                .
              </p>
              <p className="text-text-secondary mt-1.5 text-base">Sources checked on {CHECKED}.</p>
            </header>

            <section
              id="short"
              aria-labelledby="short-title"
              className="bg-accent-soft flex scroll-mt-5 flex-col gap-2 rounded-lg p-4.5 sm:px-7 sm:py-6"
            >
              <h2 id="short-title" className="text-lg font-semibold">
                Short answer
              </h2>
              <p className="max-w-[68ch] text-base leading-normal sm:text-lg sm:leading-relaxed">
                A <strong>Dangerous</strong> or <strong>Major</strong> fault fails the MOT. A{" "}
                <strong>Minor</strong> fault or an <strong>advisory</strong> does not.
              </p>
              <ul className="flex flex-col gap-1.5 text-base">
                <DriveRule level="dangerous">do not drive until it is repaired.</DriveRule>
                <DriveRule
                  level="major"
                  info={
                    <InfoButton
                      about="About driving with a Major fault"
                      className="-my-2.5 -ml-2.5"
                    >
                      Only if the car is roadworthy. With no valid MOT, also only to or from a
                      repair, or to a booked MOT test.
                    </InfoButton>
                  }
                >
                  <a href="#drive" className={SENTENCE_LINK_CLASS}>
                    check if you can drive
                  </a>
                  .
                </DriveRule>
              </ul>
              <Source checked={CHECKED}>
                <OfficialLink href={`${MANUAL}/introduction`}>
                  MOT inspection manual, introduction, part 7
                </OfficialLink>{" "}
                and {TEST_RESULT}
              </Source>
            </section>

            <section id="levels" aria-labelledby="levels-title" className={SECTION_CLASS}>
              <h2 id="levels-title" className={SECTION_TITLE_CLASS}>
                The four levels
              </h2>
              <div className="grid gap-5 sm:grid-cols-2">
                <Result title="Fails the MOT">
                  <Level level="dangerous">
                    A direct and immediate risk to road safety, or an effect on the environment.
                  </Level>
                  <Level level="major">
                    It may affect the car&apos;s safety, put other road users at risk or affect the
                    environment.
                  </Level>
                </Result>
                <Result title="Passes the MOT">
                  <Level level="minor">
                    No significant effect on safety or on the environment.
                  </Level>
                  <Level level="advisory">
                    Not bad enough to fail. The tester can note it, so that you know.
                  </Level>
                </Result>
              </div>
              <p className={TEXT_CLASS}>
                GOV.UK describes Minor faults and advisories as problems to monitor or fix in the
                future.
              </p>
              <Source checked={CHECKED}>
                <OfficialLink href={`${MANUAL}/introduction`}>
                  MOT inspection manual, introduction, parts 7 and 18
                </OfficialLink>{" "}
                and {TEST_RESULT}
              </Source>
            </section>

            <section id="drive" aria-labelledby="drive-title" className={SECTION_CLASS}>
              <h2 id="drive-title" className={SECTION_TITLE_CLASS}>
                Can you drive after a fail?
              </h2>
              <div className="grid gap-3.5">
                <DriveCase
                  level="dangerous"
                  title="With a Dangerous fault: no"
                  source={TEST_RESULT}
                >
                  The car must be repaired before you can drive it, even if its old MOT is still
                  valid. If you drive it, you can get a fine of up to £2,500, a driving ban and 3
                  penalty points.
                </DriveCase>
                <DriveCase
                  level="major"
                  title="With a Major fault, and the old MOT still valid: only if it is roadworthy"
                  source={TEST_RESULT}
                >
                  You can take the car away if the test lists no Dangerous fault. The car must still
                  meet the minimum standards of roadworthiness at all times.
                </DriveCase>
                <DriveCase
                  level="major"
                  title="With a Major fault, and no valid MOT: only two journeys"
                  source={
                    <>
                      <OfficialLink href={GET_AN_MOT}>GOV.UK, when to get an MOT</OfficialLink>,{" "}
                      <OfficialLink href={`${GET_AN_MOT}/retests`}>
                        GOV.UK, retest after a repair
                      </OfficialLink>{" "}
                      and {TEST_RESULT}
                    </>
                  }
                >
                  You can drive to or from a place of repair, or to an MOT test that you booked
                  before. The car must still be roadworthy, and it must have no Dangerous fault.
                  Without a valid MOT, you cannot park it on the road either.
                </DriveCase>
              </div>
            </section>

            <section id="examples" aria-labelledby="examples-title" className={SECTION_CLASS}>
              <h2 id="examples-title" className={SECTION_TITLE_CLASS}>
                The same part, at different levels
              </h2>
              <p className={TEXT_CLASS}>
                The manual guides the tester&apos;s choice of level. These are four examples.
              </p>
              <div className="grid gap-3.5">
                <Example
                  part="brakes"
                  title="Brake hose"
                  levels={[
                    ["minor", "Slightly damaged, chafed or twisted"],
                    ["major", "Excessively damaged, deteriorated, chafed, twisted or stretched"],
                    ["dangerous", "Damaged and likely to fail, or leaking"],
                  ]}
                  source={
                    <OfficialLink href={`${MANUAL}/1-brakes#section-1-1-12`}>
                      MOT inspection manual, 1.1.12
                    </OfficialLink>
                  }
                />
                <Example
                  part="brakes"
                  title="Brake disc or drum"
                  levels={[
                    ["major", "Significantly and obviously worn"],
                    ["dangerous", "Insecure, fractured or otherwise likely to fail"],
                  ]}
                  source={
                    <OfficialLink href={`${MANUAL}/1-brakes#section-1-1-14`}>
                      MOT inspection manual, 1.1.14
                    </OfficialLink>
                  }
                >
                  Wear below the maker&apos;s recommended limit is not a reason to fail in itself.
                </Example>
                <Example
                  part="body"
                  title="Rust on the car's structure"
                  levels={[
                    ["major", "The structure is significantly less rigid"],
                    ["dangerous", "Steering or braking is likely to be adversely affected"],
                  ]}
                  source={
                    <>
                      <OfficialLink
                        href={`${MANUAL}/6-body-structure-and-attachments#section-6-1-1`}
                      >
                        MOT inspection manual, 6.1.1
                      </OfficialLink>{" "}
                      and{" "}
                      <OfficialLink
                        href={`${MANUAL}/appendix-a-structural-integrity-and-corrosion#failure-criteria-within-prescribed-areas`}
                      >
                        appendix A
                      </OfficialLink>
                    </>
                  }
                >
                  Rust has its own rules near a mounting, such as one for the brakes, steering,
                  suspension or a seat belt. Within 30 cm of it, a rust hole, or metal that is not
                  firm when pressed, in a load-bearing part is enough for the tester to reject the
                  car.
                </Example>
                <Example
                  part="exhaust"
                  title="Diesel particulate filter and smoke"
                  levels={[
                    [
                      "major",
                      "Signs that the filter was tampered with, or visible smoke of any colour from a car that has one",
                    ],
                    [
                      "dangerous",
                      "So much smoke that it is likely to block the view of other road users",
                    ],
                  ]}
                  source={
                    <OfficialLink href={`${MANUAL}/8-nuisance#section-8-2-2`}>
                      MOT inspection manual, 8.2.2
                    </OfficialLink>
                  }
                />
              </div>
            </section>

            <section
              id="check"
              aria-labelledby="check-title"
              className="dark-panel brand-band bg-bg-primary text-text-primary flex scroll-mt-5 flex-col gap-4.5 rounded-lg px-5 py-6 sm:p-8"
            >
              <h2 id="check-title" className={SECTION_TITLE_CLASS}>
                See the MOT history of your car
              </h2>
              <p className="text-text-secondary max-w-[68ch] text-base leading-normal">
                You see the tester&apos;s own words for each fault.
              </p>
              <Link
                href="/"
                className="bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex min-h-15 items-center justify-center self-start rounded-full px-7 text-base font-bold transition-colors active:scale-[0.98] motion-reduce:transition-none forced-colors:border"
              >
                Check a car
              </Link>
            </section>
          </article>

          <OnThisPage parts={PARTS} />
        </div>
        <p className="text-text-secondary mt-8 text-sm leading-6">
          This page contains public sector information licensed under the{" "}
          <OfficialLink href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/">
            Open Government Licence v3.0
          </OfficialLink>
          .
        </p>
      </div>
    </PageFrame>
  );
}
