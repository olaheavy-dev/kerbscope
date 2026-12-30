import type { Metadata } from "next";

import {
  CheckACarLink,
  DrawingNumber,
  EndBox,
  FactList,
  GUIDE_TEXT_CLASS,
  GuideCard,
  GuideFrame,
  GuideSection,
  OfficialLink,
  Say,
  SHORT_ANSWER_CLASS,
  ShortAnswer,
  Source,
} from "@/components/guides/GuideParts";
import { HistoryDrawing } from "@/components/guides/HistoryDrawing";
import { CalendarCheckIcon, LogbookIcon, PoundIcon } from "@/components/Icons";
import { PartIcon } from "@/components/PartIcon";
import { MOT_HISTORY_GUIDE } from "@/lib/guides/guides";

export const metadata: Metadata = {
  title: `${MOT_HISTORY_GUIDE.title} | Kerbscope`,
  description: MOT_HISTORY_GUIDE.text,
};

const CITIZENS_ADVICE =
  "https://www.citizensadvice.org.uk/consumer/buying-or-repairing-a-car/buying-a-used-car/";
const MOT_HISTORY = "https://www.gov.uk/check-mot-history";
const NIDIRECT = "https://www.nidirect.gov.uk/articles/buying-new-or-used-car";

const HISTORY_SOURCE = <OfficialLink href={MOT_HISTORY}>GOV.UK, check MOT history</OfficialLink>;
const PART_2 = <OfficialLink href={CITIZENS_ADVICE}>Citizens Advice, part 2</OfficialLink>;

const PARTS = [
  { id: "short", name: "Short answer" },
  { id: "look", name: "Four things to look for" },
  { id: "not-shown", name: "What an MOT history cannot show" },
  { id: "check", name: "See the MOT history of a car" },
] as const;

function EngineIcon({ className }: { className?: string }) {
  return <PartIcon part="engine" className={className} />;
}

/**
 * The words of docs/design-review/2026-review/guides/words/293.md, which names each change since the owner chose them.
 * A change needs a new answer from the owner.
 */
export default function MotHistoryGuidePage() {
  return (
    <GuideFrame
      guide={MOT_HISTORY_GUIDE}
      parts={PARTS}
      intro={
        <>
          This guide is for cars tested in England, Scotland and Wales. For tests in Northern
          Ireland, the{" "}
          <OfficialLink href={MOT_HISTORY}>service only has results since 2017</OfficialLink>.
        </>
      }
    >
      <ShortAnswer>
        <p className={SHORT_ANSWER_CLASS}>
          Look for four things: a fault that comes back, a fail just before a pass, a gap between
          tests, and mileage that goes down. None of them proves that a car is bad. Each one is a
          question for the seller.
        </p>
        <p className={SHORT_ANSWER_CLASS}>
          The history is free to check on GOV.UK. It shows each pass or fail, and the mileage at
          each test.
        </p>
        <Source>
          {PART_2} and {HISTORY_SOURCE}
        </Source>
      </ShortAnswer>

      <GuideSection id="look" title="Four things to look for">
        <p className={GUIDE_TEXT_CLASS}>Start with the oldest test and read towards today.</p>
        <HistoryDrawing />
        <div className="grid gap-4">
          <GuideCard mark={<DrawingNumber>{1}</DrawingNumber>} title="A fault that comes back">
            <p className={GUIDE_TEXT_CLASS}>
              An advisory is a part that is not worn enough to fail. If the same part is on two or
              more tests, it may not have been repaired.
            </p>
            <p>
              <Say>Ask: &quot;What was done about this? Can I see the bill?&quot;</Say>
            </p>
            <Source>
              <OfficialLink href="https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/introduction#recording-defects">
                MOT inspection manual, part 18
              </OfficialLink>
            </Source>
          </GuideCard>
          <GuideCard
            mark={<DrawingNumber>{2}</DrawingNumber>}
            title="A fail, then a pass on the same day"
          >
            <p className={GUIDE_TEXT_CLASS}>
              This is allowed. The test centre can repair a fault within one hour of the test, and
              then pass the car. A car can also be repaired and come back for a retest.
            </p>
            <p className={GUIDE_TEXT_CLASS}>Open the failed test and read what was wrong.</p>
            <p>
              <Say>Ask: &quot;Who did the repair? Can I see the bill?&quot;</Say>
            </p>
            <Source>
              <OfficialLink href="https://www.gov.uk/guidance/mot-testing-guide/abbreviations-and-definitions">
                MOT testing guide, definitions, PRS
              </OfficialLink>{" "}
              and{" "}
              <OfficialLink href="https://www.gov.uk/getting-an-mot/retests">
                GOV.UK, retest after a repair
              </OfficialLink>
            </Source>
          </GuideCard>
          <GuideCard mark={<DrawingNumber>{3}</DrawingNumber>} title="A gap between tests">
            <p className={GUIDE_TEXT_CLASS}>
              Most cars over 3 years old need an MOT every year. A gap can have a good reason: the
              car may have been unused and registered as off the road (SORN).
            </p>
            <p>
              <Say>Ask: &quot;Where was the car during this time?&quot;</Say>
            </p>
            <Source>{PART_2}</Source>
          </GuideCard>
          <GuideCard mark={<DrawingNumber>{4}</DrawingNumber>} title="Mileage that goes down">
            <p className={GUIDE_TEXT_CLASS}>
              The mileage should go up from test to test. A lower number can be a mistake on the
              record, and GOV.UK has a form to correct one. It can also mean that someone turned
              back the mileage, which is called clocking.
            </p>
            <p className={GUIDE_TEXT_CLASS}>Compare the MOT readings with the service records.</p>
            <p>
              <Say>Ask: &quot;Why is this reading lower? Can I see the service records?&quot;</Say>
            </p>
            <Source>
              <OfficialLink href="https://www.gov.uk/report-a-mistake-on-your-mot-record">
                GOV.UK, report a mistake
              </OfficialLink>{" "}
              and{" "}
              <OfficialLink href={NIDIRECT}>
                nidirect, mileage clocking and checking the mileage
              </OfficialLink>
            </Source>
          </GuideCard>
        </div>
        <div className="flex flex-col gap-2">
          <p className="max-w-[68ch] text-base leading-normal font-semibold">
            If you are still suspicious of the history, Citizens Advice says not to go on with the
            deal.
          </p>
          <Source>{PART_2}</Source>
        </div>
      </GuideSection>

      <GuideSection id="not-shown" title="What an MOT history cannot show">
        <FactList
          facts={[
            {
              Icon: EngineIcon,
              lead: "Engine, clutch and gearbox.",
              text: "The MOT does not cover their condition.",
            },
            {
              Icon: PoundIcon,
              lead: "Money owed, theft and write-offs.",
              text: "A private history check covers these.",
            },
            {
              Icon: LogbookIcon,
              lead: "Servicing.",
              text: "Ask the seller for the service history.",
            },
            {
              Icon: CalendarCheckIcon,
              lead: "Tests before 2005.",
              text: "The service does not have them.",
            },
          ]}
        >
          <Source>
            <OfficialLink href="https://www.gov.uk/getting-an-mot/the-mot-test">
              GOV.UK, how the MOT test works
            </OfficialLink>
            ,{" "}
            <OfficialLink href={CITIZENS_ADVICE}>
              Citizens Advice, part 3 and inspect the car
            </OfficialLink>{" "}
            and {HISTORY_SOURCE}
          </Source>
        </FactList>
      </GuideSection>

      <EndBox
        id="check"
        title="See the MOT history of a car"
        text={[
          "You see the tester's own words for each fault. The answer shows the faults on the last MOT, whether each one was there before, and the mileage at each test.",
          "It does not point out gaps between tests, so check the dates yourself.",
        ]}
      >
        <CheckACarLink />
      </EndBox>
    </GuideFrame>
  );
}
