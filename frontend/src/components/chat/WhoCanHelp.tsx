"use client";

import { type ComponentType, type ReactNode, useId, useState } from "react";

import { CHIP_CLASS } from "@/components/chat/cardClasses";
import {
  CalendarCheckIcon,
  CardIcon,
  ChatIcon,
  CheckIcon,
  ChevronDownIcon,
  GaugeIcon,
  HelpIcon,
  LinkOutIcon,
  LogbookIcon,
  NotKnownIcon,
  PersonIcon,
  PhoneIcon,
  ScalesIcon,
  StopIcon,
} from "@/components/Icons";
import {
  CONSUMER_SERVICE,
  type Contact,
  CONTACTS,
  type Nation,
  NATIONS,
} from "@/lib/help/contacts";
import { dealerOnlyEntries, type Seller } from "@/lib/help/entries";
import type { PaymentMethod } from "@/lib/rights/rightsForm";

// The words are the owner's, approved on 28 December 2026 (plan "Batch 2: safe to go online").
// Change them only with the owner's yes. #392 is the owner's yes to the consumer advice, the names on the
// links and "logbook (V5C)", on 29 December 2026.

type Icon = ComponentType<{ className?: string }>;

// With very large letters on a phone, this panel is narrower than 12rem. Its edges and icons are then smaller, so that
// the words have the room (#572). At the usual size of text, no phone from 320 px makes it that narrow.

/** Where an MOT was done. It decides the office and the time limit, wherever the person lives now. */
const TEST_PLACES = ["England, Scotland or Wales", "Northern Ireland"] as const;

/**
 * The people who can help. "records" is for a DVLA or MOT record. "seller" is for a problem with a
 * seller or a garage. We never guess a place from a plate or anything else, and a choice is kept only
 * while this panel is on the page.
 */
export function WhoCanHelp({
  about,
  isClosed = false,
  isTestMissing = false,
  seller = "not-asked",
  payment,
}: {
  about: "records" | "seller";
  /** Shows as "Is a record wrong?" until the person opens it. */
  isClosed?: boolean;
  /** The car has no MOT test, and should have one. */
  isTestMissing?: boolean;
  /** What we know about the other side. It decides which entries show. */
  seller?: Seller;
  payment?: PaymentMethod;
}) {
  const id = useId();
  const [nation, setNation] = useState<Nation | null>(null);
  const [testedIn, setTestedIn] = useState<(typeof TEST_PLACES)[number] | null>(null);
  const { ombudsman, finance } = dealerOnlyEntries(seller, payment);

  const body =
    about === "seller" ? (
      <div className="flex flex-col gap-4 p-4 @max-[12rem]:p-1.5">
        <ul>
          <Entry
            Icon={ChatIcon}
            title="Free consumer advice"
            text="An adviser can explain your rights with a seller or garage, and what to do next. Choose where you live."
            contact={nation ? CONSUMER_SERVICE[nation] : undefined}
            isAnnounced
          >
            {/* The sentence above asks the question, so only a screen reader needs it again. */}
            <Choice
              legend="Choose where you live."
              isLegendHidden
              options={NATIONS}
              value={nation}
              onChange={setNation}
            />
          </Entry>
        </ul>
        {ombudsman || finance ? (
          <ul className="flex flex-col gap-2.5">
            {ombudsman ? (
              <Row
                Icon={ScalesIcon}
                title="A member of the Motor Ombudsman"
                text="Is the business a member? The Motor Ombudsman may help for free. Complain to the business first."
                contact={CONTACTS.motorOmbudsman}
              />
            ) : null}
            {finance ? (
              <Row
                Icon={CardIcon}
                title="A car on finance"
                text="Complain to the finance company first. The Financial Ombudsman can then look at it for free."
                contact={CONTACTS.financialOmbudsman}
              />
            ) : null}
          </ul>
        ) : null}
      </div>
    ) : (
      <div className="flex flex-col gap-4 p-4 @max-[12rem]:p-1.5">
        <Choice
          legend="Where was the MOT done?"
          options={TEST_PLACES}
          value={testedIn}
          onChange={setTestedIn}
        />
        <ul className="flex flex-col gap-5">
          {testedIn === "England, Scotland or Wales" ? (
            <>
              {isTestMissing ? (
                <Entry
                  Icon={NotKnownIcon}
                  text="Is an MOT test missing? You can report it on GOV.UK."
                  contact={CONTACTS.motRecordMistake}
                  action="Report an MOT mistake"
                />
              ) : null}
              <Entry
                Icon={StopIcon}
                title="A failed MOT"
                text="Do you think the car should have passed? Talk to the test centre first, and do not repair the car yet. Then you can appeal to DVSA. There is a time limit."
                contact={CONTACTS.motProblems}
                action="Appeal an MOT result"
              />
              <Entry
                Icon={CheckIcon}
                title="A passed MOT"
                text="Do you think the car should not have passed? You can complain to DVSA. There is a time limit."
                contact={CONTACTS.motProblems}
                action="Complain about an MOT result"
              />
              <Entry
                Icon={GaugeIcon}
                title="The mileage on an MOT"
                text="Is the mileage on an MOT wrong? For a test in the last 28 days, ask the test centre. For an older one, report it on GOV.UK."
                contact={CONTACTS.motRecordMistake}
                action="Report an MOT mistake"
              />
            </>
          ) : null}
          {testedIn === "Northern Ireland" ? (
            <>
              <Entry
                Icon={CalendarCheckIcon}
                title="An MOT in Northern Ireland"
                text="Do you think the MOT result is wrong? You have 14 days to appeal. Read how first, because a decision at the test centre can be final."
                contact={CONTACTS.motNorthernIreland}
                action="Appeal an MOT result"
              />
              <Entry
                Icon={GaugeIcon}
                title="The mileage on an MOT"
                text="In Northern Ireland, ask the DVA."
                contact={CONTACTS.askDva}
              />
            </>
          ) : null}
          <Entry
            Icon={LogbookIcon}
            title="A DVLA record"
            text="Is the colour, engine or another detail wrong? DVLA can correct the logbook (V5C)."
            contact={CONTACTS.dvla}
            action="Correct a DVLA record"
          />
        </ul>
      </div>
    );

  if (isClosed) {
    return (
      <Disclosure Icon={HelpIcon} title="Is a record wrong?">
        {body}
      </Disclosure>
    );
  }
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="border-border-primary bg-bg-primary @container min-w-0 overflow-hidden rounded-md border"
    >
      <div className="bg-accent-soft flex items-center gap-3 px-4 py-3 @max-[12rem]:px-1.5">
        <PersonIcon className="text-text-primary h-6 w-6 shrink-0" />
        <h3 id={`${id}-title`} className="text-text-primary text-lg leading-snug font-bold">
          Talk to a person
        </h3>
      </div>
      {body}
    </section>
  );
}

/** A question with a few places as its answers. */
function Choice<Place extends string>({
  legend,
  isLegendHidden = false,
  options,
  value,
  onChange,
}: {
  legend: string;
  isLegendHidden?: boolean;
  options: readonly Place[];
  value: Place | null;
  onChange: (value: Place) => void;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend
        className={isLegendHidden ? "sr-only" : "text-text-primary mb-2 text-base font-semibold"}
      >
        {legend}
      </legend>
      <div
        className={`grid gap-2 sm:flex sm:flex-wrap ${options.length > 2 ? "grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))]" : ""}`}
      >
        {options.map((option) => (
          <label
            key={option}
            className="border-border-secondary bg-bg-secondary text-text-primary hover:bg-surface-hover has-checked:border-accent-primary has-checked:bg-accent-soft flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm leading-tight font-semibold @max-[12rem]:px-1.5"
          >
            <input
              type="radio"
              name={name}
              checked={value === option}
              onChange={() => onChange(option)}
              className="h-4 w-4 shrink-0"
            />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A row of one line that opens with a tap. */
function Disclosure({ Icon, title, children }: { Icon: Icon; title: string; children: ReactNode }) {
  return (
    <details className="border-border-primary bg-bg-primary group @container min-w-0 rounded-md border">
      <summary className="text-text-primary hover:bg-surface-hover flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-md px-4 py-2 text-base leading-snug font-semibold @max-[12rem]:flex-wrap @max-[12rem]:gap-1.5 @max-[12rem]:px-1 [&::-webkit-details-marker]:hidden">
        <Icon className="text-accent-primary h-5 w-5 shrink-0" />
        {/* Below the two icons when it is narrow. */}
        <span className="min-w-0 flex-1 break-words @max-[12rem]:order-last @max-[12rem]:basis-full">
          {title}
        </span>
        <ChevronDownIcon className="text-text-secondary ml-auto h-5 w-5 shrink-0 group-open:rotate-180" />
      </summary>
      <div className="border-border-primary border-t">{children}</div>
    </details>
  );
}

const TEXT_CLASS = "text-text-secondary text-base leading-snug";

/** A contact that waits behind its title. */
function Row({
  Icon,
  title,
  text,
  contact,
}: {
  Icon: Icon;
  title: string;
  text: string;
  contact: Contact;
}) {
  const id = useId();
  return (
    <li>
      <Disclosure Icon={Icon} title={title}>
        <div className="flex flex-col items-start gap-3 p-4 @max-[12rem]:px-0.5 @max-[12rem]:py-2">
          <p id={id} className={TEXT_CLASS}>
            {text}
          </p>
          <ContactLinks contact={contact} describedBy={id} />
        </div>
      </Disclosure>
    </li>
  );
}

const NARROW_LINK_CLASS =
  "@max-[12rem]:max-w-full @max-[12rem]:rounded-2xl @max-[12rem]:px-1 @max-[12rem]:py-2 @max-[12rem]:[&_svg]:hidden";

function ContactLinks({
  contact,
  action,
  describedBy,
}: {
  contact: Contact;
  /** What the person does there. Without it, the link has the name of the service. */
  action?: string;
  describedBy: string;
}) {
  return (
    <>
      <a
        href={contact.link}
        target="_blank"
        rel="noopener noreferrer"
        aria-describedby={describedBy}
        className={`${CHIP_CLASS} py-2 ${NARROW_LINK_CLASS}`}
      >
        {action ? `${action} on ${contact.name}` : contact.name}
        <LinkOutIcon />
      </a>
      {contact.phone ? (
        <a
          href={`tel:${contact.phone.replaceAll(" ", "")}`}
          aria-label={`${contact.phone}, ${contact.name}`}
          className={`${CHIP_CLASS} ${NARROW_LINK_CLASS}`}
        >
          <PhoneIcon />
          {contact.phone}
        </a>
      ) : null}
    </>
  );
}

function Entry({
  Icon,
  title,
  text,
  contact,
  action,
  isAnnounced = false,
  children,
}: {
  Icon: Icon;
  /** Absent for a sentence that needs no heading. */
  title?: string;
  text: string;
  contact?: Contact;
  action?: string;
  /** The links arrive with a choice, so a screen reader is told of them. */
  isAnnounced?: boolean;
  children?: ReactNode;
}) {
  const id = useId();
  // On a phone the words and the links take the whole width. Wider, they line up beside the icon.
  const wide = "col-span-2 min-w-0 sm:col-span-1 sm:col-start-2";
  return (
    <li className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] content-start gap-x-3 gap-y-2 sm:gap-y-0 @max-[12rem]:gap-x-1.5">
      <span className="bg-bg-tertiary text-text-primary grid h-10 w-10 place-items-center rounded-md sm:row-span-4 @max-[12rem]:h-5 @max-[12rem]:w-5">
        <Icon className="h-5 w-5 @max-[12rem]:h-3 @max-[12rem]:w-3" />
      </span>
      {title ? (
        <>
          <h4 className="text-text-primary self-center text-base leading-snug font-bold sm:self-start">
            {title}
          </h4>
          <p id={id} className={`${TEXT_CLASS} ${wide}`}>
            {text}
          </p>
        </>
      ) : (
        <p id={id} className={`${TEXT_CLASS} min-w-0 self-center`}>
          {text}
        </p>
      )}
      {children ? <div className={`${wide} sm:mt-2`}>{children}</div> : null}
      {contact || isAnnounced ? (
        // An announced place is there before its links, and takes no room while it is empty.
        <div
          aria-live={isAnnounced ? "polite" : undefined}
          className={`flex flex-wrap gap-2 ${contact ? "sm:mt-2" : "-mt-2 sm:mt-0"} ${wide}`}
        >
          {contact ? <ContactLinks contact={contact} action={action} describedBy={id} /> : null}
        </div>
      ) : null}
    </li>
  );
}
