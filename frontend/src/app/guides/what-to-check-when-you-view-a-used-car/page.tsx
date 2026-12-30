import type { Metadata } from "next";

import {
  CheckACarLink,
  EndBox,
  FactList,
  GUIDE_TEXT_CLASS,
  GuideCard,
  GuideFrame,
  GuideSection,
  OfficialLink,
  SHORT_ANSWER_CLASS,
  ShortAnswer,
  Source,
} from "@/components/guides/GuideParts";
import { ViewingDrawing } from "@/components/guides/ViewingDrawing";
import {
  CarsIcon,
  DaylightIcon,
  GaugeIcon,
  HouseIcon,
  LogbookIcon,
  PlateIcon,
  PoundIcon,
  RecordIcon,
  ShieldCheckIcon,
  SignpostIcon,
  WarningIcon,
} from "@/components/Icons";
import { IconTile } from "@/components/IconTile";
import type { CarPart } from "@/components/partDrawings";
import { PartIcon } from "@/components/PartIcon";
import { VIEWING_GUIDE } from "@/lib/guides/guides";

export const metadata: Metadata = {
  title: `${VIEWING_GUIDE.title} | Kerbscope`,
  description: VIEWING_GUIDE.text,
};

const CITIZENS_ADVICE =
  "https://www.citizensadvice.org.uk/consumer/buying-or-repairing-a-car/buying-a-used-car/";
const BUYING_CHECKS = "https://www.gov.uk/checks-when-buying-a-used-car";
const NIDIRECT = "https://www.nidirect.gov.uk/articles/buying-new-or-used-car";
const COUNCIL = "https://www.centralbedfordshire.gov.uk/business/trading-standards/buying-car";

const AT_THE_CAR = (
  <OfficialLink href={BUYING_CHECKS}>GOV.UK, when you go to see the vehicle</OfficialLink>
);

const STOPS = [
  { id: "before", name: "Before you go" },
  { id: "car", name: "At the car" },
  { id: "drive", name: "On the drive" },
  { id: "pay", name: "Before you pay" },
] as const;
const PARTS = [
  { id: "short", name: "Short answer" },
  ...STOPS,
  { id: "check", name: "Get a checklist for this car" },
] as const;

const partIcon = (part: CarPart) =>
  function CarPartIcon({ className }: { className?: string }) {
    return <PartIcon part={part} className={className} />;
  };
const BrakesIcon = partIcon("brakes");
const GearsIcon = partIcon("shafts");
const SuspensionIcon = partIcon("suspension");

/**
 * The words of docs/design-review/2026-review/guides/words/294.md, which names each change since the owner chose them.
 * A change needs a new answer from the owner.
 */
export default function ViewingGuidePage() {
  return (
    <GuideFrame
      guide={VIEWING_GUIDE}
      parts={PARTS}
      intro={
        <>
          This guide is for England, Scotland and Wales. Most of it is useful in Northern Ireland
          too, where <OfficialLink href={NIDIRECT}>nidirect</OfficialLink> has its own advice.
        </>
      }
    >
      <ShortAnswer>
        <p className={SHORT_ANSWER_CLASS}>
          Check the records before you go. At the car, match the logbook to the car. Start the
          engine from cold, and drive for at least 15 minutes. Never buy a car without its logbook.
          If something feels wrong, you can walk away.
        </p>
        <Source>
          <OfficialLink href={CITIZENS_ADVICE}>
            Citizens Advice, test drive and when you buy
          </OfficialLink>
        </Source>
      </ShortAnswer>

      <ViewingDrawing stops={STOPS} />

      <GuideSection id="before" title="Before you go">
        <FactList
          facts={[
            {
              Icon: PlateIcon,
              lead: "Ask for the details.",
              text: "You need the number plate, make and model, and MOT test number.",
            },
            {
              Icon: RecordIcon,
              lead: "Check them.",
              text: "They should match the DVLA record and the MOT history.",
            },
            { Icon: WarningIcon, lead: "Look for a safety recall." },
            {
              Icon: DaylightIcon,
              lead: "Go in daylight, when it is dry.",
              text: "Damage is harder to see on a wet car.",
            },
            {
              Icon: HouseIcon,
              lead: "Private seller? Meet at their home.",
              text: "You then have their address if something goes wrong.",
            },
            {
              Icon: ShieldCheckIcon,
              lead: "Check your insurance.",
              text: "You must be insured for a test drive.",
            },
          ]}
        >
          <Source>
            <OfficialLink href={BUYING_CHECKS}>GOV.UK, before you see the vehicle</OfficialLink> and{" "}
            <OfficialLink href={CITIZENS_ADVICE}>
              Citizens Advice, inspect the car and test drive
            </OfficialLink>
          </Source>
        </FactList>
      </GuideSection>

      <GuideSection id="car" title="At the car">
        <div className="grid gap-4">
          <GuideCard mark={<IconTile Icon={LogbookIcon} />} title="The logbook (V5C)">
            <p className={GUIDE_TEXT_CLASS}>
              Ask to see the real one, not a photo. It should have a &quot;DVL&quot; watermark, and
              its details should match the car.
            </p>
            <p className={GUIDE_TEXT_CLASS}>
              GOV.UK also lists the serial numbers of logbooks that might be stolen.
            </p>
            <Source>{AT_THE_CAR}</Source>
          </GuideCard>
          <GuideCard mark={<IconTile part="body" />} title="The VIN and the engine number">
            <p className={GUIDE_TEXT_CLASS}>
              The VIN is the car&apos;s own number, stamped on its body. Both numbers should match
              the logbook.
            </p>
            <Source>{AT_THE_CAR}</Source>
          </GuideCard>
          <GuideCard mark={<IconTile part="engine" />} title="The engine">
            <p className={GUIDE_TEXT_CLASS}>
              Feel the bonnet before you start the car. If it is warm, the engine has already been
              running, and that can hide a problem.
            </p>
            <p className={GUIDE_TEXT_CLASS}>
              After you start it, the warning lights should go out.
            </p>
            <Source>
              Central Bedfordshire Council,{" "}
              <OfficialLink href={`${COUNCIL}/checking-used-car`}>engine checks</OfficialLink> and{" "}
              <OfficialLink href={COUNCIL}>when you view the car</OfficialLink>
            </Source>
          </GuideCard>
          <GuideCard mark={<IconTile Icon={GaugeIcon} />} title="The mileage">
            <p className={GUIDE_TEXT_CLASS}>It should be the same as at the last MOT, or higher.</p>
            <Source>
              <OfficialLink href="https://www.gov.uk/check-mot-history">
                GOV.UK, check MOT history
              </OfficialLink>{" "}
              and <OfficialLink href={NIDIRECT}>nidirect, checking the mileage</OfficialLink>
            </Source>
          </GuideCard>
        </div>
      </GuideSection>

      <GuideSection id="drive" title="On the drive">
        <p className={GUIDE_TEXT_CLASS}>
          The car needs tax and insurance before it goes on the road. If its MOT has run out, you
          cannot take it for a test drive on the road.
        </p>
        <FactList
          facts={[
            { Icon: SignpostIcon, lead: "Roads:", text: "try different types." },
            {
              Icon: BrakesIcon,
              lead: "Brakes:",
              text: "the car should stop in a straight line.",
            },
            { Icon: GearsIcon, lead: "Gears:", text: "try them all, with reverse." },
            { Icon: SuspensionIcon, lead: "Bumps:", text: "the ride should be smooth." },
          ]}
        >
          <Source>
            <OfficialLink href={BUYING_CHECKS}>GOV.UK, buy a vehicle, steps 3 and 4</OfficialLink>,{" "}
            <OfficialLink href="https://www.gov.uk/getting-an-mot">
              GOV.UK, when to get an MOT
            </OfficialLink>
            , <OfficialLink href={CITIZENS_ADVICE}>Citizens Advice, test drive</OfficialLink> and{" "}
            <OfficialLink href={`${COUNCIL}/checking-used-car`}>
              Central Bedfordshire Council, brakes and gears
            </OfficialLink>
          </Source>
        </FactList>
      </GuideSection>

      <GuideSection id="pay" title="Before you pay">
        <FactList
          facts={[
            {
              Icon: PoundIcon,
              lead: "Get a private history check.",
              text: "It covers money owed, theft and write-offs. Kerbscope does not check these.",
            },
            { Icon: LogbookIcon, lead: "Get the original logbook,", text: "not a copy." },
            {
              Icon: RecordIcon,
              lead: "Plan the tax.",
              text: "It does not come with the car, so you must tax it before you drive it home.",
            },
            {
              Icon: CarsIcon,
              lead: "Still not sure?",
              text: "Look for another car, or pay for an independent report.",
            },
          ]}
        >
          <Source>
            <OfficialLink href={CITIZENS_ADVICE}>
              Citizens Advice, part 3, when you buy and independent report
            </OfficialLink>{" "}
            and{" "}
            <OfficialLink href="https://www.gov.uk/sold-bought-vehicle">
              GOV.UK, sold or bought a vehicle
            </OfficialLink>
          </Source>
        </FactList>
      </GuideSection>

      <EndBox
        id="check"
        title="Get a checklist for this car"
        text={[
          'You see the tester\'s own words for each fault. When the answer opens in the chat, choose "View details", then "Checklist". The checks for this car come first, with any items from its last MOT. You can tick each check as you go.',
        ]}
      >
        <CheckACarLink />
      </EndBox>
    </GuideFrame>
  );
}
