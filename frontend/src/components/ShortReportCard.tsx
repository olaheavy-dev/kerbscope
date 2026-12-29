import { NotKnownIcon } from "@/components/Icons";
import { usePaintWords } from "@/components/PaintedCar";
import { CardAnswer, CarInTheLight, ShortItems } from "@/components/ReportCardTop";
import { StatusLabel } from "@/components/ReportCardView";
import {
  NOT_CHECKED_LEAD,
  NOT_CHECKED_REST,
  type ReportCard,
  type ShortFact,
} from "@/lib/reportCard/card";

function Fact({ fact }: { fact: ShortFact }) {
  const { title, status, text, source, list } = fact;
  return (
    <li
      data-status={status}
      className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 @min-[27rem]:grid-cols-[7.25rem_minmax(0,1fr)_auto]"
    >
      {/* When they do not fit on one line, the result goes under the name. */}
      <div className="col-span-full flex flex-wrap items-start justify-between gap-x-3 @min-[27rem]:contents">
        <span className="text-text-primary text-[0.9375rem] leading-snug font-bold">{title}</span>
        <div className="@min-[27rem]:col-start-3">
          <StatusLabel status={status} />
        </div>
      </div>
      <div className="text-text-primary col-span-full min-w-0 text-[0.9375rem] leading-snug text-pretty break-words @min-[27rem]:col-span-1 @min-[27rem]:col-start-2 @min-[27rem]:row-start-1">
        {text}
      </div>
      {list ? (
        <ShortItems
          list={list}
          className="col-span-full py-1 @min-[27rem]:col-span-2 @min-[27rem]:col-start-2"
        />
      ) : null}
      {source ? (
        <p className="text-text-secondary col-span-full text-[0.8125rem] leading-snug text-pretty @min-[27rem]:col-span-2 @min-[27rem]:col-start-2">
          {source}
        </p>
      ) : null}
    </li>
  );
}

/** The card that a person sends to somebody. "Save as a picture" draws the same one (src/lib/reportCard/draw.ts). */
export function ShortReportCard({ card, showPlate }: { card: ReportCard; showPlate: boolean }) {
  const { list, facts, pins, source } = card.short;
  const { onUnpainted, paintWords } = usePaintWords(card.picture.src);
  return (
    <section
      aria-label="The card"
      className="border-border-primary bg-bg-secondary @container w-full max-w-120 min-w-0 shrink-0 overflow-hidden rounded-lg border"
    >
      <CarInTheLight card={card} pins={pins} showPlate={showPlate} onUnpainted={onUnpainted} />
      <CardAnswer card={card} list={list} />
      <div className="@container flex flex-col gap-4 px-[min(1.125rem,5cqi)] pt-4 pb-4.5 sm:px-6">
        <ul aria-label="On the card" className="flex flex-col gap-3">
          {facts.map((fact) => (
            <Fact key={fact.title} fact={fact} />
          ))}
        </ul>
        <p className="text-text-secondary grid grid-cols-[auto_minmax(0,1fr)] gap-2 text-sm leading-snug">
          <NotKnownIcon className="h-5 w-5" />
          <span className="text-pretty">
            <strong className="text-text-primary">{NOT_CHECKED_LEAD}</strong> {NOT_CHECKED_REST}
          </span>
        </p>
        <p className="text-text-secondary text-xs leading-normal">
          <strong className="text-text-primary">Checked on {card.checkedOn}.</strong>{" "}
          {paintWords(source)}
        </p>
      </div>
    </section>
  );
}
