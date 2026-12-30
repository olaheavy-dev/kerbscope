import type { Metadata } from "next";
import type { ReactNode } from "react";

import {
  END_BUTTON_CLASS,
  EndBox,
  FactList,
  GUIDE_CARD_CLASS,
  GUIDE_TEXT_CLASS,
  GuideCard,
  GuideFrame,
  GuideSection,
  OfficialLink,
  PhoneLink,
  SENTENCE_LINK_CLASS,
  SHORT_ANSWER_CLASS,
  ShortAnswer,
  Source,
} from "@/components/guides/GuideParts";
import { ReturnDrawing } from "@/components/guides/ReturnDrawing";
import {
  BankIcon,
  CalendarCheckIcon,
  CardIcon,
  CarIcon,
  CarsIcon,
  GavelIcon,
  NotKnownIcon,
  PersonIcon,
  PhoneIcon,
  ScalesIcon,
  RecordIcon,
  WrenchIcon,
} from "@/components/Icons";
import { IconTile } from "@/components/IconTile";
import { ToolLink } from "@/components/ToolLink";
import { RETURN_GUIDE } from "@/lib/guides/guides";
import { CONTACTS } from "@/lib/help/contacts";

export const metadata: Metadata = {
  title: `${RETURN_GUIDE.title} | Kerbscope`,
  description: RETURN_GUIDE.text,
};

const NIDIRECT = "https://www.nidirect.gov.uk/articles/buying-new-or-used-car";
const FINANCE =
  "https://www.financial-ombudsman.org.uk/consumers/complaints-can-help/credit-borrowing-money/car-finance";

const CARD_PAYMENTS =
  "https://www.financial-ombudsman.org.uk/consumers/complaints-can-help/credit-borrowing-money/goods-services-bought-credit";

/** The owner's changes of 30 December brought new sources. The cards without a change keep their day. */
const CHECKED_AGAIN = "30 December 2026";
const CHECKED_TWICE = "29 and 30 December 2026";

/** A section of the Consumer Rights Act 2015, "the Act" of the approved words. */
function Act({ section, children }: { section: number; children: ReactNode }) {
  return (
    <OfficialLink href={`https://www.legislation.gov.uk/ukpga/2015/15/section/${section}`}>
      {children}
    </OfficialLink>
  );
}

function SaleOfGoods({ section }: { section: number }) {
  return (
    <OfficialLink href={`https://www.legislation.gov.uk/ukpga/1979/54/section/${section}`}>
      Sale of Goods Act 1979, section {section}
    </OfficialLink>
  );
}

const PARTS = [
  { id: "short", name: "Short answer" },
  { id: "seller", name: "Who sold you the car?" },
  { id: "no-claim", name: "When you may have no claim" },
  { id: "time", name: "How long have you had it?" },
  { id: "other-ways", name: "Other ways to get your money back" },
  { id: "now", name: "What to do now" },
  { id: "help", name: "Where to get help" },
  { id: "check", name: "Check your rights" },
] as const;

function Points({ children }: { children: ReactNode }) {
  return (
    <ul className="marker:text-text-secondary flex max-w-[68ch] list-disc flex-col gap-2 pl-5 text-base leading-normal">
      {children}
    </ul>
  );
}

/**
 * The words of docs/design-review/2026-review/guides/words/295.md, which names each change since the owner chose them.
 * It is legal wording. A change needs a new answer from the owner.
 */
export default function ReturnGuidePage() {
  return (
    <GuideFrame
      guide={RETURN_GUIDE}
      parts={PARTS}
      checked={CHECKED_TWICE}
      intro="This guide is general information, not legal advice. It covers the whole UK. The time limit for court and the helplines depend on where you live."
    >
      <ShortAnswer>
        <p className={SHORT_ANSWER_CLASS}>
          <strong>From a dealer:</strong> often, yes. For the first 30 days, you can return a faulty
          car for a full refund. After that, you must usually accept one repair or replacement
          first.
        </p>
        <p className={SHORT_ANSWER_CLASS}>
          <strong>From a private seller:</strong> usually not for a fault alone. The car must still
          match its description.
        </p>
        <Source>
          Consumer Rights Act 2015, <Act section={22}>sections 20 and 22</Act> and{" "}
          <Act section={24}>section 24(5)</Act>,{" "}
          <OfficialLink href={NIDIRECT}>nidirect, buying from a private seller</OfficialLink> and{" "}
          <SaleOfGoods section={13} />
        </Source>
      </ShortAnswer>

      <ReturnDrawing />

      <GuideSection id="seller" title="Who sold you the car?">
        <div className="grid gap-4 sm:grid-cols-2">
          <GuideCard mark={<IconTile Icon={CarIcon} />} title="A dealer">
            <p className={GUIDE_TEXT_CLASS}>
              Anyone who sells cars as a business, even if the advert says private.
            </p>
            <Source>
              <Act section={2}>Consumer Rights Act 2015, section 2(2)</Act>
            </Source>
          </GuideCard>
          <GuideCard mark={<IconTile Icon={BankIcon} />} title="A dealer, on hire purchase or PCP">
            <p className={GUIDE_TEXT_CLASS}>
              The finance company is responsible for the car&apos;s quality. Write to the finance
              company and to the dealer. In the time limits below, read &quot;finance company&quot;
              for &quot;dealer&quot;.
            </p>
            <Source checked={CHECKED_AGAIN}>
              <OfficialLink href={FINANCE}>Financial Ombudsman Service, car finance</OfficialLink>
            </Source>
          </GuideCard>
          <GuideCard mark={<IconTile Icon={PersonIcon} />} title="A private seller">
            <p className={GUIDE_TEXT_CLASS}>
              The 30 day and 6 month rules do not apply. You can still complain if the car does not
              match its description, if the seller had no right to sell it, or if the seller misled
              you about its age or mileage.
            </p>
            <Source checked={CHECKED_AGAIN}>
              <SaleOfGoods section={13} /> and{" "}
              <OfficialLink href="https://www.legislation.gov.uk/ukpga/1979/54/section/12">
                section 12
              </OfficialLink>
              , <OfficialLink href={NIDIRECT}>nidirect, buying from a private seller</OfficialLink>,
              and the law on a false statement in{" "}
              <OfficialLink href="https://www.legislation.gov.uk/ukpga/1967/7/section/2">
                England and Wales
              </OfficialLink>
              ,{" "}
              <OfficialLink href="https://www.legislation.gov.uk/apni/1967/14/section/2">
                Northern Ireland
              </OfficialLink>{" "}
              and{" "}
              <OfficialLink href="https://www.legislation.gov.uk/ukpga/1985/73/section/10">
                Scotland
              </OfficialLink>
            </Source>
          </GuideCard>
          <GuideCard mark={<IconTile Icon={GavelIcon} />} title="A public auction">
            <p className={GUIDE_TEXT_CLASS}>
              If you could go to the sale in person, most of these rules do not cover a used car.
            </p>
            <Source>
              <Act section={2}>Consumer Rights Act 2015, section 2(5) and (6)</Act>
            </Source>
          </GuideCard>
        </div>
      </GuideSection>

      <GuideSection id="no-claim" title="When you may have no claim">
        <p className={GUIDE_TEXT_CLASS}>
          The law asks if the car was satisfactory for its price, age and mileage. A cheaper, older
          car can have more wear.
        </p>
        <FactList
          facts={[
            {
              Icon: NotKnownIcon,
              text: "The dealer told you about the fault before you bought the car.",
            },
            {
              Icon: NotKnownIcon,
              text: "You looked at the car first, and should have seen the fault.",
            },
            { Icon: NotKnownIcon, text: "You caused the fault, or it is normal wear." },
            { Icon: NotKnownIcon, text: "You bought the car mainly for a business." },
          ]}
        >
          <Source checked={CHECKED_AGAIN}>
            Consumer Rights Act 2015, <Act section={9}>section 9(2) and (4)</Act> and{" "}
            <Act section={2}>section 2(3)</Act>,{" "}
            <OfficialLink href={FINANCE}>Financial Ombudsman Service, car finance</OfficialLink> and{" "}
            <OfficialLink href="https://www.citizensadvice.org.uk/consumer/buying-or-repairing-a-car/problems-with-a-used-car/">
              Citizens Advice, problem with a used car
            </OfficialLink>
          </Source>
        </FactList>
      </GuideSection>

      <GuideSection id="time" title="How long have you had it?">
        <div className="grid gap-4">
          <GuideCard
            mark={<IconTile Icon={CalendarCheckIcon} />}
            title="The first 30 days: a full refund"
          >
            <Points>
              <li>
                The 30 days start on the day after you own the car and have received it. On hire
                purchase or PCP, the day the car is handed over to you counts in place of the day
                you own it.
              </li>
              <li>Tell the dealer clearly that you are rejecting the car.</li>
              <li>
                You will need to show that the fault was there when you got it. A garage report can
                help.
              </li>
              <li>
                The dealer must pay within 14 days of agreeing to the refund, with no fee. On hire
                purchase or PCP, you get back what you have paid so far.
              </li>
              <li>
                If you ask for a repair, or agree to one, the 30 days stop while you wait. Give the
                dealer a reasonable time to do it. You can only return the car sooner if the wait
                would cause you significant inconvenience. If the car is still faulty, you have the
                days that were left, or 7 days if that is longer.
              </li>
            </Points>
            <Source checked={CHECKED_AGAIN}>
              Consumer Rights Act 2015,{" "}
              <Act section={20}>section 20(5), (6), (14), (15) and (17)</Act>,{" "}
              <Act section={22}>section 22(3) and (6) to (8)</Act> and{" "}
              <Act section={23}>section 23(6)</Act>, and{" "}
              <OfficialLink href={NIDIRECT}>nidirect, if the car develops a fault</OfficialLink>
            </Source>
          </GuideCard>
          <GuideCard
            mark={<IconTile Icon={WrenchIcon} />}
            title="Up to 6 months: one repair or replacement first"
          >
            <Points>
              <li>
                The law treats a fault in the first 6 months as there from the start. The dealer can
                still show that it was not, and some kinds of fault are an exception.
              </li>
              <li>
                The dealer must repair or replace the car in a reasonable time, and pay for it. You
                cannot insist on a choice that is impossible, or that costs unreasonably more than
                the other.
              </li>
              <li>
                Is it still faulty after one repair or replacement, is it taking too long, or is
                neither possible? Then you can keep the car and get part of the price back, or
                return it.
              </li>
              <li>
                If you return it at this stage, the dealer can take off an amount for your use of
                the car.
              </li>
            </Points>
            <Source>
              Consumer Rights Act 2015, <Act section={19}>section 19(14) and (15)</Act>,{" "}
              <Act section={23}>section 23(2), (3) and (4)</Act> and{" "}
              <Act section={24}>section 24(1), (5), (8) and (10)</Act>
            </Source>
          </GuideCard>
          <GuideCard
            mark={<IconTile Icon={RecordIcon} />}
            title="A fault that appears after 6 months: you must prove it"
          >
            <Points>
              <li>
                You can still ask, but you must prove that the fault was there when you got the car.
                One repair or replacement still comes first.
              </li>
              <li>
                If the fault appeared in the first 6 months, you do not lose that help later. Keep
                proof of the date you noticed it.
              </li>
              <li className="leading-7">
                The time limit for court is usually 6 years in{" "}
                <OfficialLink href="https://www.legislation.gov.uk/ukpga/1980/58/section/5">
                  England and Wales
                </OfficialLink>{" "}
                and in{" "}
                <OfficialLink href="https://www.legislation.gov.uk/nisi/1989/1339/article/4">
                  Northern Ireland
                </OfficialLink>
                . It normally starts on the day you got the car, not the day you found the fault. In{" "}
                <OfficialLink href="https://www.legislation.gov.uk/ukpga/1973/52/section/6">
                  Scotland
                </OfficialLink>{" "}
                it is usually 5 years, and the start can be different, so ask for advice early.
              </li>
            </Points>
            <Source checked={CHECKED_AGAIN}>
              <OfficialLink href={NIDIRECT}>nidirect, if the car develops a fault</OfficialLink>,
              Consumer Rights Act 2015, <Act section={19}>section 19(14)</Act>,{" "}
              <Act section={24}>section 24(5)</Act> and{" "}
              <OfficialLink href="https://www.legislation.gov.uk/ukpga/2015/15/section/19/notes">
                notes to the Act, paragraph 105
              </OfficialLink>
              , and{" "}
              <OfficialLink href="https://www.legislation.gov.uk/ukpga/1973/52/section/11">
                Prescription and Limitation (Scotland) Act 1973, section 11
              </OfficialLink>
            </Source>
          </GuideCard>
        </div>
      </GuideSection>

      <GuideSection id="other-ways" title="Other ways to get your money back">
        <FactList
          facts={[
            {
              Icon: CarsIcon,
              text: "If you gave your old car in part exchange, the dealer must give it back in the same state. If that is not possible, ask for advice before you return the car.",
            },
            {
              Icon: CardIcon,
              text: (
                <>
                  If you paid any part by credit card, you may also be able to{" "}
                  <ToolLink topic="Rights" className={SENTENCE_LINK_CLASS}>
                    claim from the card company
                  </ToolLink>
                  . For a debit card, ask your bank about a chargeback soon.
                </>
              ),
            },
            {
              Icon: CalendarCheckIcon,
              text: (
                <>
                  If you bought from a dealer{" "}
                  <OfficialLink href="https://www.themotorombudsman.org/knowledge/what-is-a-distance-sale/">
                    completely online or by phone
                  </OfficialLink>
                  , you can usually cancel within 14 days of getting the car, even with no fault.
                </>
              ),
            },
          ]}
        >
          <Source checked={CHECKED_AGAIN}>
            Consumer Rights Act 2015, <Act section={20}>section 20(12), (18) and (19)</Act>,{" "}
            <OfficialLink href="https://www.legislation.gov.uk/ukpga/1974/39/section/75">
              Consumer Credit Act 1974, section 75
            </OfficialLink>
            ,{" "}
            <OfficialLink href="https://www.citizensadvice.org.uk/consumer/somethings-gone-wrong-with-a-purchase/getting-your-money-back-if-you-paid-by-card-or-paypal/">
              Citizens Advice, paid by card
            </OfficialLink>
            ,{" "}
            <OfficialLink href={CARD_PAYMENTS}>
              Financial Ombudsman Service, section 75 and chargeback
            </OfficialLink>{" "}
            and Consumer Contracts Regulations 2013,{" "}
            <OfficialLink href="https://www.legislation.gov.uk/uksi/2013/3134/regulation/29">
              regulation 29
            </OfficialLink>{" "}
            and{" "}
            <OfficialLink href="https://www.legislation.gov.uk/uksi/2013/3134/regulation/30">
              regulation 30
            </OfficialLink>
          </Source>
        </FactList>
      </GuideSection>

      <GuideSection id="now" title="What to do now">
        <div className={GUIDE_CARD_CLASS}>
          <p className={GUIDE_TEXT_CLASS}>
            Keep the advert, the receipt, your messages and photos of the fault. Write to the
            dealer, say what is wrong and what you want, and keep a copy. If your 30 days are nearly
            over, do not wait.
          </p>
        </div>
      </GuideSection>

      <GuideSection id="help" title="Where to get help">
        <FactList
          facts={[
            {
              Icon: PhoneIcon,
              lead: "England and Wales:",
              text: (
                <>
                  Citizens Advice, <PhoneLink number={CONTACTS.england.phone} />.
                </>
              ),
            },
            {
              Icon: PhoneIcon,
              lead: "Scotland:",
              text: (
                <>
                  Advice Direct Scotland, <PhoneLink number={CONTACTS.scotland.phone} />.
                </>
              ),
            },
            {
              Icon: PhoneIcon,
              lead: "Northern Ireland:",
              text: (
                <>
                  Consumerline, <PhoneLink number={CONTACTS.northernIreland.phone} />.
                </>
              ),
            },
            {
              Icon: ScalesIcon,
              lead: "The Motor Ombudsman:",
              text: "free, if the dealer has signed up to it. It cannot help with car finance claims. Complain to the dealer first, and allow up to 8 weeks.",
            },
            {
              Icon: ScalesIcon,
              lead: "Financial Ombudsman Service:",
              text: "free, if the car is on finance. Complain to the finance company first.",
            },
          ]}
        >
          <Source checked={CHECKED_TWICE}>
            <OfficialLink href="https://www.citizensadvice.org.uk/consumer/get-more-help/if-you-need-more-help-about-a-consumer-issue/">
              Citizens Advice
            </OfficialLink>
            ,{" "}
            <OfficialLink href="https://www.consumeradvice.scot/contact-us/">
              consumeradvice.scot
            </OfficialLink>
            ,{" "}
            <OfficialLink href="https://www.economy-ni.gov.uk/articles/consumerline-know-your-rights">
              Consumerline
            </OfficialLink>
            ,{" "}
            <OfficialLink href="https://www.themotorombudsman.org/consumers/make-a-complaint/">
              The Motor Ombudsman, steps 1 to 3
            </OfficialLink>{" "}
            and <OfficialLink href={FINANCE}>Financial Ombudsman Service</OfficialLink>
          </Source>
        </FactList>
      </GuideSection>

      <EndBox
        id="check"
        title="Check your rights"
        text={[
          "Answer up to four short questions: who sold you the car, when you got it, when you noticed the fault, and how you paid. You see what you can ask for, and your dates.",
          "If a dealer sold the car, you can then write a letter. You read it, change it and send it yourself.",
        ]}
      >
        <ToolLink topic="Rights" className={END_BUTTON_CLASS}>
          Open the rights check
        </ToolLink>
      </EndBox>
    </GuideFrame>
  );
}
