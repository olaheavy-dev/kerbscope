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

// The words are the owner's, approved on 28 December 2026 (plan "Batch 2: safe to go online").
// Change them only with the owner's yes.

type Icon = ComponentType<{ className?: string }>;

/**
 * The people who can help. "records" is for a DVLA or MOT record. "seller" is for a problem with a
 * seller or a garage. We never guess where a person lives, from a plate or anything else, and the
 * choice is kept only while this panel is on the page.
 */
export function WhoCanHelp({
  about,
  isClosed = false,
  ombudsman = false,
  finance = false,
}: {
  about: "records" | "seller";
  /** Shows as "Is a record wrong?" until the person opens it. */
  isClosed?: boolean;
  /** The problem can be with a business that sells or repairs cars. */
  ombudsman?: boolean;
  /** The car can be on finance. */
  finance?: boolean;
}) {
  const id = useId();
  const [nation, setNation] = useState<Nation | null>(null);
  const isBritain = nation !== null && nation !== "Northern Ireland";
  const isNorthernIreland = nation === "Northern Ireland";

  // Under a seller, the sentence above asks the question, so only a screen reader needs it again.
  const chooser = (isAsked: boolean) => (
    <fieldset className="min-w-0">
      <legend className={isAsked ? "text-text-primary mb-2 text-base font-semibold" : "sr-only"}>
        Choose where you live.
      </legend>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {NATIONS.map((option) => (
          <label
            key={option}
            className="border-border-secondary bg-bg-secondary text-text-primary hover:bg-surface-hover has-checked:border-accent-primary has-checked:bg-accent-soft flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm leading-tight font-semibold"
          >
            <input
              type="radio"
              name={`${id}-nation`}
              checked={nation === option}
              onChange={() => setNation(option)}
              className="accent-accent-primary h-4 w-4 shrink-0"
            />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );

  const body = (
    <div className="flex flex-col gap-4 p-4">
      {about === "records" ? chooser(true) : null}
      <ul aria-live="polite" className="flex flex-col gap-5">
        {about === "seller" ? (
          <>
            <Entry
              Icon={ChatIcon}
              title="A seller or garage"
              text="They can explain your rights and what to do next. Choose where you live."
              contact={nation ? CONSUMER_SERVICE[nation] : undefined}
            >
              {chooser(false)}
            </Entry>
            {ombudsman ? (
              <Entry
                Icon={ScalesIcon}
                title="A member of the Motor Ombudsman"
                text="Is the business a member? The Motor Ombudsman may help for free. Complain to the business first."
                contact={CONTACTS.motorOmbudsman}
              />
            ) : null}
            {finance ? (
              <Entry
                Icon={CardIcon}
                title="A car on finance"
                text="Is the car on finance? Complain to the finance company first. The Financial Ombudsman can then look at it for free."
                contact={CONTACTS.financialOmbudsman}
              />
            ) : null}
          </>
        ) : (
          <>
            {isBritain ? (
              <>
                <Entry
                  Icon={StopIcon}
                  title="A failed MOT"
                  text="Do you think the car should have passed? Talk to the test centre first, and do not repair the car yet. Then you can appeal to DVSA. There is a time limit."
                  contact={CONTACTS.motProblems}
                />
                <Entry
                  Icon={CheckIcon}
                  title="A passed MOT"
                  text="Do you think the car should not have passed? You can complain to DVSA. There is a time limit."
                  contact={CONTACTS.motProblems}
                />
                <Entry
                  Icon={GaugeIcon}
                  title="The mileage on an MOT"
                  text="Is the mileage on an MOT wrong? For a test in the last 28 days, ask the test centre. For an older one, report it on GOV.UK."
                  contact={CONTACTS.mileage}
                />
              </>
            ) : null}
            {isNorthernIreland ? (
              <>
                <Entry
                  Icon={CalendarCheckIcon}
                  title="An MOT in Northern Ireland"
                  text="Do you think the MOT result is wrong? You have 14 days to appeal. Read how first, because a decision at the test centre can be final."
                  contact={CONTACTS.motNorthernIreland}
                />
                <Entry
                  Icon={GaugeIcon}
                  title="The mileage on an MOT"
                  text="In Northern Ireland, ask the DVA."
                />
              </>
            ) : null}
            <Entry
              Icon={LogbookIcon}
              title="A DVLA record"
              text="Is the colour, engine or another detail wrong? DVLA can correct the log book."
              contact={CONTACTS.dvla}
            />
          </>
        )}
      </ul>
    </div>
  );

  if (isClosed) {
    return (
      <details className="border-border-primary bg-bg-primary group min-w-0 rounded-md border">
        <summary className="text-text-primary hover:bg-surface-hover flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-md px-4 text-base font-semibold [&::-webkit-details-marker]:hidden">
          <HelpIcon className="text-accent-primary h-5 w-5 shrink-0" />
          Is a record wrong?
          <ChevronDownIcon className="text-text-secondary ml-auto h-5 w-5 shrink-0 group-open:rotate-180" />
        </summary>
        <div className="border-border-primary border-t">{body}</div>
      </details>
    );
  }
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="border-border-primary bg-bg-primary min-w-0 overflow-hidden rounded-md border"
    >
      <div className="bg-accent-soft flex items-center gap-3 px-4 py-3">
        <PersonIcon className="text-text-primary h-6 w-6 shrink-0" />
        <h3 id={`${id}-title`} className="text-text-primary text-lg leading-snug font-bold">
          Talk to a person
        </h3>
      </div>
      {body}
    </section>
  );
}

function Entry({
  Icon,
  title,
  text,
  contact,
  children,
}: {
  Icon: Icon;
  title: string;
  text: string;
  contact?: Contact;
  children?: ReactNode;
}) {
  const id = useId();
  // On a phone the words and the links take the whole width. Wider, they line up beside the icon.
  const wide = "col-span-2 min-w-0 sm:col-span-1 sm:col-start-2";
  return (
    <li className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] content-start gap-x-3 gap-y-2 sm:gap-y-0">
      <span className="bg-bg-tertiary text-text-primary grid h-10 w-10 place-items-center rounded-md sm:row-span-4">
        <Icon className="h-5 w-5" />
      </span>
      <h4 className="text-text-primary self-center text-base leading-snug font-bold sm:self-start">
        {title}
      </h4>
      <p id={id} className={`text-text-secondary text-base leading-snug ${wide}`}>
        {text}
      </p>
      {children ? <div className={`${wide} sm:mt-2`}>{children}</div> : null}
      {contact ? (
        <div className={`flex flex-wrap gap-2 sm:mt-2 ${wide}`}>
          <a
            href={contact.link}
            target="_blank"
            rel="noopener noreferrer"
            aria-describedby={id}
            className={`${CHIP_CLASS} py-2`}
          >
            {contact.name}
            <LinkOutIcon />
          </a>
          {contact.phone ? (
            <a
              href={`tel:${contact.phone.replaceAll(" ", "")}`}
              aria-label={`${contact.phone}, ${contact.name}`}
              className={`${CHIP_CLASS} tabular-nums`}
            >
              <PhoneIcon />
              {contact.phone}
            </a>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
