import Link from "next/link";
import type { ComponentType, ReactNode } from "react";

import { SpeechIcon } from "@/components/Icons";
import { PAGE_TITLE_CLASS, PageFrame, SECTION_TITLE_CLASS } from "@/components/PageParts";
import { type Guide, GUIDES_PAGE } from "@/lib/guides/guides";

/** Parts that every guide uses. */

/** The day that a person last read every source again. Change it only after doing so. */
export const CHECKED = "29 December 2026";

export const GUIDE_TEXT_CLASS = "max-w-[68ch] text-base leading-normal";

/**
 * Each line is as high as its links, so on a phone two links on two lines do not lie over each other. Small text needs
 * 3.1 px, not 3: Safari on a Mac does not round the height of the letters (17.85 px), and the link must be 24 px high.
 */
export const SENTENCE_LINK_CLASS =
  "text-text-link py-[3.1px] font-semibold underline underline-offset-4 hover:decoration-2";

/** A link to an official page. It opens beside the guide, like the other outside links of the site. */
export function OfficialLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={SENTENCE_LINK_CLASS}>
      {children}
    </a>
  );
}

/** Where a fact comes from, and the day that we checked it. */
export function Source({ checked = CHECKED, children }: { checked?: string; children: ReactNode }) {
  return (
    <p className="text-text-secondary max-w-[68ch] text-sm leading-6">
      Source: {children}, checked {checked}.
    </p>
  );
}

export const GUIDE_CARD_CLASS =
  "border-border-primary bg-bg-secondary flex min-w-0 flex-col gap-2 rounded-lg border p-4 sm:p-6";

/** The parts of the guide, beside the article on a wide screen. */
export function OnThisPage({ parts }: { parts: readonly { id: string; name: string }[] }) {
  return (
    <nav
      aria-labelledby="on-this-page"
      className="sticky top-7 hidden max-h-[calc(100dvh-3.5rem)] overflow-y-auto pt-1.5 pl-1 min-[1080px]:block"
    >
      <h2 id="on-this-page" className="text-text-primary mb-1.5 text-base font-semibold">
        On this page
      </h2>
      <ul>
        {parts.map(({ id, name }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="text-text-secondary hover:text-text-primary block py-[11px] text-base leading-snug underline-offset-4 -outline-offset-2 hover:underline"
            >
              {name}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export interface GuidePart {
  id: string;
  name: string;
}

/** The page around a guide: its title, the article, the contents list and the licence. */
export function GuideFrame({
  guide,
  parts,
  intro,
  checked = CHECKED,
  children,
}: {
  guide: Guide;
  parts: readonly GuidePart[];
  /** Who the guide is for. */
  intro: ReactNode;
  /** The days on which we checked its sources. */
  checked?: string;
  children: ReactNode;
}) {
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
              <h1 className={PAGE_TITLE_CLASS}>{guide.title}</h1>
              <p className="text-text-secondary mt-2 max-w-[68ch] text-base leading-7">{intro}</p>
              <p className="text-text-secondary mt-2 text-base">Sources checked on {checked}.</p>
            </header>
            {children}
          </article>
          <OnThisPage parts={parts} />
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

/** The answer in a few lines, before everything else. */
export function ShortAnswer({ children }: { children: ReactNode }) {
  return (
    <section
      id="short"
      aria-labelledby="short-title"
      className="bg-accent-soft flex scroll-mt-5 flex-col gap-2 rounded-lg p-4 sm:p-6"
    >
      <h2 id="short-title" className="text-lg font-semibold text-balance">
        Short answer
      </h2>
      {children}
    </section>
  );
}

export const SHORT_ANSWER_CLASS =
  "max-w-[68ch] text-base leading-normal text-pretty sm:max-w-[60ch] sm:text-lg sm:leading-relaxed";

export function GuideSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex scroll-mt-5 flex-col gap-4">
      <h2 id={`${id}-title`} className={SECTION_TITLE_CLASS}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** The way from the guide to the tool, in the blue band. */
export function EndBox({
  id,
  title,
  text,
  children,
}: {
  id: string;
  title: string;
  /** One paragraph for each text. */
  text: readonly string[];
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="dark-panel brand-band bg-bg-primary text-text-primary flex scroll-mt-5 flex-col gap-4 rounded-lg p-4 sm:p-6"
    >
      <h2 id={`${id}-title`} className={SECTION_TITLE_CLASS}>
        {title}
      </h2>
      {text.map((words) => (
        <p key={words} className="text-text-secondary max-w-[68ch] text-base leading-normal">
          {words}
        </p>
      ))}
      {children}
    </section>
  );
}

/** The button at the end of a guide. */
export const END_BUTTON_CLASS =
  "bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex min-h-15 cursor-pointer items-center justify-center self-start rounded-full px-7 text-center text-base font-bold transition-colors active:scale-[0.98] motion-reduce:transition-none";

/** To the car check on the home page. */
export function CheckACarLink() {
  return (
    <Link href="/" className={END_BUTTON_CLASS}>
      Check a car
    </Link>
  );
}

type Icon = ComponentType<{ className?: string }>;

/** A card with a title. `mark` is its icon, or its number in the drawing. */
export function GuideCard({
  mark,
  title,
  children,
}: {
  mark: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className={GUIDE_CARD_CLASS}>
      <h3 className="flex items-center gap-3 text-lg leading-snug font-semibold text-balance">
        {mark}
        <span className="min-w-0">{title}</span>
      </h3>
      {children}
    </div>
  );
}

/** Short facts, one beside the other where there is room, with an icon to find each one again. */
export function FactList({
  facts,
  children,
}: {
  facts: readonly { Icon: Icon; lead?: string; text?: ReactNode }[];
  /** The Source line. */
  children: ReactNode;
}) {
  // Words with a link need higher lines, so that two links on two lines do not lie over each other. The other facts
  // follow, so that the lines beside each other stay level.
  const hasLink = facts.some(({ text }) => typeof text === "object");
  return (
    <div className={`${GUIDE_CARD_CLASS} gap-4`}>
      <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {facts.map(({ Icon, lead, text }, index) => (
          <li
            key={index}
            className={`flex min-w-0 gap-3 text-base ${hasLink ? "leading-7" : "leading-normal"}`}
          >
            <Icon
              className={`text-accent-primary h-5.5 w-5.5 shrink-0 ${hasLink ? "mt-0.75" : "mt-px"}`}
            />
            <span className="min-w-0">
              {lead ? <strong className="font-semibold">{lead}</strong> : null}
              {lead && text ? " " : null}
              {text}
            </span>
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}

/** Words to say to a seller or a garage. */
export function Say({ children }: { children: ReactNode }) {
  return (
    <span className="flex gap-2.5 font-medium">
      <SpeechIcon className="text-accent-primary mt-0.5 h-5 w-5 shrink-0" />
      <span className="min-w-0">{children}</span>
    </span>
  );
}

/** A phone number that a phone can call. It stays in one piece, unless it is wider than its card. */
export function PhoneLink({ number }: { number: string }) {
  return (
    <span className="inline-block">
      <a href={`tel:${number.replaceAll(" ", "")}`} className={SENTENCE_LINK_CLASS}>
        {number}
      </a>
    </span>
  );
}

/** A number that leads from a drawing to its words. The words say everything, so a screen reader skips it. */
export function DrawingNumber({ children }: { children: number }) {
  return (
    <span
      aria-hidden="true"
      className="bg-cta-bg text-cta-ink grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold forced-colors:border"
    >
      {children}
    </span>
  );
}

/** A drawing. `label` says all of it in words, for a person who cannot see it. */
export function GuideDrawing({
  label,
  caption,
  children,
}: {
  label: string;
  caption?: string;
  children: ReactNode;
}) {
  return (
    <figure
      aria-label={label}
      className="border-border-primary bg-bg-secondary flex min-w-0 flex-col gap-4 rounded-lg border p-4 sm:p-6"
    >
      {children}
      {caption ? <figcaption className="text-text-secondary text-sm">{caption}</figcaption> : null}
    </figure>
  );
}
