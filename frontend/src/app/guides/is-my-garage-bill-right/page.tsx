import type { Metadata } from "next";

import {
  DrawingNumber,
  END_BUTTON_CLASS,
  EndBox,
  FactList,
  GUIDE_CARD_CLASS,
  GUIDE_TEXT_CLASS,
  GuideFrame,
  GuideSection,
  OfficialLink,
  PhoneLink,
  Say,
  SHORT_ANSWER_CLASS,
  ShortAnswer,
  Source,
} from "@/components/guides/GuideParts";
import { QuoteDrawing } from "@/components/guides/QuoteDrawing";
import {
  CarIcon,
  PhoneIcon,
  PoundIcon,
  RecordIcon,
  ShieldCheckIcon,
  SpeechIcon,
  SumsIcon,
} from "@/components/Icons";
import { ToolLink } from "@/components/ToolLink";
import { GARAGE_BILL_GUIDE } from "@/lib/guides/guides";
import { CONTACTS } from "@/lib/help/contacts";

export const metadata: Metadata = {
  title: `${GARAGE_BILL_GUIDE.title} | Kerbscope`,
  description: GARAGE_BILL_GUIDE.text,
};

const CITIZENS_ADVICE =
  "https://www.citizensadvice.org.uk/consumer/buying-or-repairing-a-car/problems-with-a-car-repair/";
const QUOTE_OR_ESTIMATE = (
  <Source>
    <OfficialLink href={CITIZENS_ADVICE}>Citizens Advice, quote vs estimate</OfficialLink>
  </Source>
);

const PARTS = [
  { id: "short", name: "Short answer" },
  { id: "kind", name: "Quote or estimate?" },
  { id: "good", name: "What a good quote shows" },
  { id: "total", name: "Check the total" },
  { id: "vat", name: "Check the VAT" },
  { id: "mot", name: "Match each job to the MOT" },
  { id: "ask", name: "Ask before you say yes" },
  { id: "higher", name: "If the bill is higher than you agreed" },
  { id: "check", name: "Check your quote" },
] as const;

/** What a good quote shows, with the number of its place in the drawing. */
const SHOWS = [
  [1, "each job, on its own line"],
  [2, "the price of the parts"],
  [2, "the price of the labour"],
  [3, "the VAT"],
  [4, "the total to pay"],
] as const;

const EXAMPLE = [
  ["Parts", "£120.00"],
  ["Labour", "£80.00"],
  ["Before VAT", "£200.00"],
  ["VAT at 20%", "£40.00"],
  ["Total", "£240.00"],
] as const;

const QUESTIONS = [
  '"Which part is this for, and can you show me?"',
  '"Is this a quote or an estimate?"',
  '"Does the total include VAT?"',
  '"Will you ask me before you do any extra work?"',
];

/**
 * The words of docs/design-review/2026-review/guides/words/296.md, which names each change since the owner chose them.
 * A change needs a new answer from the owner.
 */
export default function GarageBillGuidePage() {
  return (
    <GuideFrame
      guide={GARAGE_BILL_GUIDE}
      parts={PARTS}
      intro="This guide is for England, Scotland and Wales. In Northern Ireland, ask Consumerline. This guide is general information, not legal advice."
    >
      <ShortAnswer>
        <p className={SHORT_ANSWER_CLASS}>
          Check three things: the total, the VAT, and why each job is needed. We cannot tell you if
          a price is too high, because we have no official source for garage prices. To compare
          prices, ask another garage for a written quote for the same work.
        </p>
        <p className={SHORT_ANSWER_CLASS}>
          If you agreed a price before the work, you have to pay it. So check before you say yes.
        </p>
        <Source>
          <OfficialLink href={CITIZENS_ADVICE}>
            Citizens Advice, if you think you&apos;re being overcharged
          </OfficialLink>
        </Source>
      </ShortAnswer>

      <GuideSection id="kind" title="Quote or estimate?">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className={GUIDE_CARD_CLASS}>
            <p className={GUIDE_TEXT_CLASS}>
              <strong>A quote</strong> is a promise to do the work at an agreed price.
            </p>
            <div className="mt-auto">{QUOTE_OR_ESTIMATE}</div>
          </div>
          <div className={GUIDE_CARD_CLASS}>
            <p className={GUIDE_TEXT_CLASS}>
              <strong>An estimate</strong> is the garage&apos;s best guess. The final bill can be
              higher, within reason.
            </p>
            <div className="mt-auto">{QUOTE_OR_ESTIMATE}</div>
          </div>
        </div>
        <p className={GUIDE_TEXT_CLASS}>Ask which one you have, and get it in writing.</p>
      </GuideSection>

      <GuideSection id="good" title="What a good quote shows">
        <p className={GUIDE_TEXT_CLASS}>
          Garages that follow The Motor Ombudsman&apos;s code give a written breakdown with all
          parts, labour and VAT. Look for:
        </p>
        <ul className="grid gap-x-8 gap-y-2.5 sm:grid-flow-col sm:grid-cols-2 sm:grid-rows-3">
          {SHOWS.map(([number, text]) => (
            <li key={text} className="flex items-center gap-3 text-base leading-normal">
              <DrawingNumber>{number}</DrawingNumber>
              <span className="min-w-0">{text}</span>
            </li>
          ))}
        </ul>
        <Source>
          <OfficialLink href="https://www.themotorombudsman.org/wp-content/uploads/2025/06/TMO_ServiceRepairCode.pdf">
            Service and Repair Code, 2.8 and 2.9
          </OfficialLink>
        </Source>
        <QuoteDrawing />
      </GuideSection>

      <GuideSection id="total" title="Check the total">
        <ol className="marker:text-text-secondary flex max-w-[68ch] list-decimal flex-col gap-2 pl-6 text-base leading-normal">
          <li>Add up the lines, without VAT.</li>
          <li>Work out the VAT. The standard rate is 20%.</li>
          <li>Add the two together. That is the total.</li>
        </ol>
        <Source>
          <OfficialLink href="https://www.gov.uk/vat-rates">GOV.UK, VAT rates</OfficialLink>
        </Source>
        <div className={`${GUIDE_CARD_CLASS} @container`}>
          <h3 id="example-title" className="text-lg leading-snug font-semibold text-balance">
            An example
          </h3>
          <table aria-labelledby="example-title" className="w-full max-w-100 text-base">
            <tbody>
              {EXAMPLE.map(([name, price], index) => (
                <tr
                  key={name}
                  className={
                    index === EXAMPLE.length - 1
                      ? "border-text-primary border-t-2 font-bold"
                      : "font-normal"
                  }
                >
                  <th
                    scope="row"
                    className="py-1.5 pr-4 text-left [font-weight:inherit] @max-[12rem]:block @max-[12rem]:pr-0 @max-[12rem]:pb-0"
                  >
                    {name}
                  </th>
                  <td className="py-1.5 text-right font-mono tabular-nums @max-[12rem]:block @max-[12rem]:pt-0">
                    {price}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={`${GUIDE_TEXT_CLASS} mt-1`}>
            If this quote said £250.00, ask the garage to explain the extra £10.00.
          </p>
        </div>
      </GuideSection>

      <GuideSection id="vat" title="Check the VAT">
        <FactList
          facts={[
            {
              Icon: SumsIcon,
              lead: "Is VAT already in the prices?",
              text: "Then do not add it again. The lines alone make the total.",
            },
            {
              Icon: ShieldCheckIcon,
              lead: "Can the garage charge it?",
              text: (
                <>
                  Only a business that is registered for VAT can. You can{" "}
                  <OfficialLink href="https://www.gov.uk/check-uk-vat-number">
                    check its VAT number on GOV.UK
                  </OfficialLink>
                  .
                </>
              ),
            },
            {
              Icon: RecordIcon,
              lead: "Is there an MOT fee?",
              text: "It can have no VAT, so it may not be part of the 20%.",
            },
          ]}
        >
          <Source>
            <OfficialLink href="https://www.gov.uk/charge-reclaim-record-vat">
              GOV.UK, charging VAT
            </OfficialLink>{" "}
            and{" "}
            <OfficialLink href="https://www.gov.uk/guidance/vat-guide-notice-700">
              GOV.UK, VAT guide, section 25.4
            </OfficialLink>
          </Source>
        </FactList>
      </GuideSection>

      <GuideSection id="mot" title="Match each job to the MOT">
        <div className={GUIDE_CARD_CLASS}>
          <p className={GUIDE_TEXT_CLASS}>
            If the work is for an MOT, put the quote beside the MOT result. For each line, find the
            fault that it repairs.
          </p>
          <p className={GUIDE_TEXT_CLASS}>
            If a line has no match, ask why it is needed. There can be a good reason: the MOT does
            not cover the condition of the engine, clutch or gearbox.
          </p>
          <Source>
            <OfficialLink href="https://www.gov.uk/getting-an-mot/the-mot-test">
              GOV.UK, how the MOT test works
            </OfficialLink>
          </Source>
        </div>
      </GuideSection>

      <GuideSection id="ask" title="Ask before you say yes">
        <div className={`${GUIDE_CARD_CLASS} gap-4`}>
          <ul className="grid gap-x-8 gap-y-3 text-base sm:grid-cols-2">
            {QUESTIONS.map((question) => (
              <li key={question}>
                <Say>{question}</Say>
              </li>
            ))}
          </ul>
          <p className={GUIDE_TEXT_CLASS}>
            Do not say &quot;do whatever it needs&quot;. That lets the garage decide what work to
            do.
          </p>
          <Source>
            <OfficialLink href={CITIZENS_ADVICE}>
              Citizens Advice, work you didn&apos;t ask for
            </OfficialLink>
          </Source>
        </div>
      </GuideSection>

      <GuideSection id="higher" title="If the bill is higher than you agreed">
        <FactList
          facts={[
            {
              Icon: SpeechIcon,
              lead: "Ask what changed, and when you agreed to it.",
              text: "Extra work that raises the price should not be done without your approval.",
            },
            {
              Icon: PoundIcon,
              lead: "No price was agreed?",
              text: "You only have to pay a reasonable price.",
            },
            {
              Icon: CarIcon,
              lead: "Need the car back?",
              text: 'The garage can keep it while you disagree about the bill. You can pay and write "paying under protest" on the garage\'s copy.',
            },
            {
              Icon: PhoneIcon,
              lead: "Need help?",
              text: (
                <>
                  Call Citizens Advice in England and Wales on{" "}
                  <PhoneLink number={CONTACTS.england.phone} />, Advice Direct Scotland on{" "}
                  <PhoneLink number={CONTACTS.scotland.phone} />, or Consumerline in Northern
                  Ireland on <PhoneLink number={CONTACTS.northernIreland.phone} />.
                </>
              ),
            },
          ]}
        >
          <Source>
            <OfficialLink href="https://www.themotorombudsman.org/motoring-advice/can-you-dispute-a-car-repair-bill/">
              The Motor Ombudsman, repair bills
            </OfficialLink>
            ,{" "}
            <OfficialLink href="https://www.legislation.gov.uk/ukpga/2015/15/section/51">
              Consumer Rights Act 2015, section 51
            </OfficialLink>
            ,{" "}
            <OfficialLink href={CITIZENS_ADVICE}>Citizens Advice, take further action</OfficialLink>{" "}
            and, for the phone numbers,{" "}
            <OfficialLink href="https://www.citizensadvice.org.uk/consumer/get-more-help/if-you-need-more-help-about-a-consumer-issue/">
              Citizens Advice
            </OfficialLink>
            ,{" "}
            <OfficialLink href="https://www.consumeradvice.scot/contact-us/">
              consumeradvice.scot
            </OfficialLink>{" "}
            and{" "}
            <OfficialLink href="https://www.economy-ni.gov.uk/articles/consumerline-know-your-rights">
              Consumerline
            </OfficialLink>
          </Source>
        </FactList>
      </GuideSection>

      <EndBox
        id="check"
        title="Check your quote"
        text={[
          "Type the lines, the VAT and the total from your quote. We work out what the total should be. Add your number plate, and we put each line beside your car's last MOT. You can then copy a polite message for the garage.",
          "We do not say if a price is high or low.",
        ]}
      >
        <ToolLink topic="Quote" className={END_BUTTON_CLASS}>
          Open the quote check
        </ToolLink>
      </EndBox>
    </GuideFrame>
  );
}
