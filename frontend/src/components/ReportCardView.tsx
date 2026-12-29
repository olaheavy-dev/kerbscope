import Image from "next/image";
import type { ReactNode } from "react";
import { NotKnownIcon, ShieldAlertIcon, ShieldCheckIcon } from "@/components/Icons";
import { LogoSymbol } from "@/components/Logo";
import { NumberPlate } from "@/components/NumberPlate";
import {
  dropsLast,
  NOT_CHECKED_TEXT,
  STATUS_WORDS,
  type CardRow,
  type CardStatus,
  type ReportCard,
} from "@/lib/reportCard/card";
import { ANSWER_ICON_CLASS, type AnswerTone } from "@/lib/vehicles/buyerAnswer";

const STATUS_CLASS: Record<CardStatus, string> = {
  good: "text-status-success",
  ask: "text-status-warning",
  cost: "text-status-warning",
  problem: "text-status-danger",
  unknown: "text-text-secondary",
};
const STATUS_ICON = {
  good: ShieldCheckIcon,
  ask: ShieldAlertIcon,
  cost: ShieldAlertIcon,
  problem: ShieldAlertIcon,
  unknown: NotKnownIcon,
};
export const ANSWER_CLASS: Record<AnswerTone, string> = {
  clear: "bg-status-success-soft",
  attention: "bg-status-warning/10",
  warning: "bg-status-danger/10",
  neutral: "bg-bg-tertiary",
};
const BADGE_CLASS =
  "bg-text-primary text-text-inverse flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.8125rem] font-bold";
const HEADING_CLASS = "text-text-primary text-[1.0625rem] leading-snug font-bold";

const CHART_WIDTH = 460;
const CHART_HEIGHT = 76;

function MileageLine({ readings }: { readings: NonNullable<CardRow["readings"]> }) {
  const first = readings[0]!;
  const last = readings.at(-1)!;
  const dots = readings.map(({ x, y, isDrop }) => ({
    x: 10 + x * (CHART_WIDTH - 20),
    y: CHART_HEIGHT - 10 - y * (CHART_HEIGHT - 20),
    // The line only shows the readings. The words of the row say if they are good.
    colour: isDrop ? "var(--color-status-danger)" : "var(--color-accent-primary)",
    isDrop,
  }));
  return (
    <div className="mt-3 max-w-lg">
      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        role="img"
        aria-label={`Mileage from ${first.miles} to ${last.miles} miles across ${readings.length} readings`}
        className="h-auto w-full"
      >
        {dots.slice(1).map(({ x, y, colour, isDrop }, index) => (
          <line
            key={index}
            x1={dots[index]!.x}
            y1={dots[index]!.y}
            x2={x}
            y2={y}
            stroke={colour}
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray={isDrop ? "7 7" : undefined}
          />
        ))}
        {dropsLast(dots).map(({ x, y, colour }, index) => (
          <circle key={index} cx={x} cy={y} r={5} fill={colour} />
        ))}
      </svg>
      <div aria-hidden="true" className="flex flex-wrap justify-between gap-x-6 text-sm">
        {[first, last].map(({ date, miles }, index) => (
          <p key={index} className={index === 1 ? "text-right" : ""}>
            <span className="text-text-primary block font-semibold">{miles} miles</span>
            <span className="text-text-secondary block">{date}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

export function StatusLabel({ status }: { status: CardStatus }) {
  const Icon = STATUS_ICON[status];
  return (
    <p className={`flex items-center gap-1.5 text-[0.9375rem] font-bold ${STATUS_CLASS[status]}`}>
      <Icon className="h-5 w-5 shrink-0" />
      {STATUS_WORDS[status]}
    </p>
  );
}

export function ItemList({
  items,
  showNumbers = true,
}: {
  items: CardRow["items"];
  /** The numbers are the pins on the car, so a page with no pins leaves them out. */
  showNumbers?: boolean;
}) {
  if (!items || items.length === 0) return null;
  return (
    <ul className="mt-2 flex flex-col gap-2.5">
      {items.map(({ number, text: words, seenBefore }, index) => (
        <li key={index} className="flex gap-2.5">
          {number === null || !showNumbers ? (
            <span
              aria-hidden="true"
              className={`bg-text-secondary mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full ${showNumbers ? "mx-2" : ""}`}
            />
          ) : (
            <span className={BADGE_CLASS}>{number}</span>
          )}
          <span className="min-w-0 break-words">
            {words}
            {seenBefore ? (
              <strong className="text-text-primary font-semibold"> {seenBefore}</strong>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Row({ row }: { row: CardRow }) {
  const { title, status, text, items, readings } = row;
  return (
    <section
      data-status={status}
      className="border-border-primary text-text-secondary border-b py-4 text-base leading-normal first:pt-0 last:border-b-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className={HEADING_CLASS}>{title}</h3>
        <StatusLabel status={status} />
      </div>
      <p className="mt-1">{text}</p>
      <ItemList items={items} />
      {readings ? <MileageLine readings={readings} /> : null}
    </section>
  );
}

function CarPicture({ card }: { card: ReportCard }) {
  const { src, width, height } = card.picture;
  return (
    <figure className="bg-stage-bg rounded-lg px-4 pt-5 pb-3">
      <div className="relative mx-auto max-w-[520px]">
        <Image
          src={src}
          width={width}
          height={height}
          alt=""
          loading="eager"
          sizes="(min-width: 640px) 520px, 90vw"
          className="h-auto w-full"
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="text-text-primary absolute inset-0 h-full w-full overflow-visible"
        >
          {card.pins.map(({ number, x, y, partX, partY }) => (
            <line
              key={number}
              x1={partX}
              y1={partY}
              x2={x}
              y2={y}
              stroke="currentColor"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {card.pins.map(({ number, x, y }) => (
          <span
            key={number}
            aria-hidden="true"
            data-testid="card-pin"
            style={{ left: `${x}%`, top: `${y}%` }}
            className={`${BADGE_CLASS} border-bg-secondary absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 border-2`}
          >
            {number}
          </span>
        ))}
      </div>
      <figcaption className="text-text-secondary mt-2.5 text-center text-[0.8125rem]">
        {card.caption}
      </figcaption>
    </figure>
  );
}

const Panel = ({ children, className }: { children: ReactNode; className: string }) => (
  <div className={`rounded-lg px-4.5 py-4 ${className}`}>{children}</div>
);

/** The whole card, on its page and in the chat's window. The picture and the PDF show the same words (src/lib/reportCard/draw.ts). */
export function ReportCardView({ card, showPlate }: { card: ReportCard; showPlate: boolean }) {
  const AnswerIcon = card.tone === "clear" ? ShieldCheckIcon : ShieldAlertIcon;
  return (
    <article
      aria-label="Report card"
      className="border-border-primary bg-bg-secondary text-text-primary flex flex-col gap-5 rounded-lg border p-4.5 text-base sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="flex items-center gap-2.5 text-lg font-bold">
          <LogoSymbol className="h-7 w-auto shrink-0" />
          Kerbscope
        </p>
        <p className="text-text-secondary text-sm">Checked on {card.checkedOn}</p>
      </div>
      {/* On a laptop the questions stand under the headline, beside the results. The order to read stays. */}
      <div className="grid gap-x-9 gap-y-5 min-[900px]:grid-cols-2 min-[900px]:grid-rows-[auto_1fr]">
        <div className="flex min-w-0 flex-col gap-4">
          <CarPicture card={card} />
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
            <div className="min-w-0">
              <h2 className="text-2xl leading-tight font-bold tracking-tight break-words sm:text-3xl">
                {card.name}
              </h2>
              {card.details ? <p className="text-text-secondary mt-1">{card.details}</p> : null}
            </div>
            {showPlate ? <NumberPlate plate={card.plate} /> : null}
          </div>
          <Panel className={ANSWER_CLASS[card.tone]}>
            <div className="flex items-start gap-3">
              <AnswerIcon className={`h-7 w-7 shrink-0 ${ANSWER_ICON_CLASS[card.tone]}`} />
              <p className="text-xl leading-tight font-bold sm:text-2xl">{card.headline}</p>
            </div>
          </Panel>
        </div>
        <div className="min-w-0 min-[900px]:col-start-2 min-[900px]:row-span-2 min-[900px]:row-start-1">
          {card.rows.map((row) => (
            <Row key={row.title} row={row} />
          ))}
        </div>
        <section className="min-w-0">
          <h3 className={HEADING_CLASS}>Ask the seller</h3>
          <ul className="mt-2 flex list-disc flex-col gap-2 pl-5 break-words">
            {card.questions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </section>
        <section className="min-w-0 min-[900px]:col-span-2">
          <Panel className="bg-bg-tertiary">
            <h3 className={`${HEADING_CLASS} flex items-center gap-2`}>
              <NotKnownIcon className="text-text-secondary h-5 w-5 shrink-0" />
              Not checked
            </h3>
            <p className="text-text-secondary mt-1.5">{NOT_CHECKED_TEXT}</p>
          </Panel>
        </section>
      </div>
      <p className="text-text-secondary text-[0.8125rem] leading-normal">{card.source}</p>
    </article>
  );
}
