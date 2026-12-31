import type { ComponentType } from "react";

import { PANEL_CLASS } from "@/components/chat/cardClasses";
import { GuideText } from "@/components/chat/GuideText";
import {
  CalendarCheckIcon,
  CarIcon,
  GaugeIcon,
  LeafIcon,
  RecordIcon,
  ScalesIcon,
  ShieldAlertIcon,
  WrenchIcon,
} from "@/components/Icons";
import { PartIcon } from "@/components/PartIcon";
import type { AnswerCard, AnswerLine } from "@/lib/assistant/answerCard";
import type { GuidePassage } from "@/lib/vehicles/auditClient";
import type { AnswerTone } from "@/lib/vehicles/buyerAnswer";

const LINE_ICON: Record<string, ComponentType<{ className?: string }>> = {
  "mot.defects": WrenchIcon,
  "mot.latest": CalendarCheckIcon,
  "mot.recall": ShieldAlertIcon,
  "mot.progression": GaugeIcon,
  "vehicle.mileage": GaugeIcon,
  "vehicle.identity": CarIcon,
  "vehicle.ulez": LeafIcon,
  "obd.code": (props) => <PartIcon part="engine" {...props} />,
  "rights.window": ScalesIcon,
  "rights.lender": ScalesIcon,
};

const ICON_CLASS: Record<AnswerTone, string> = {
  clear: "text-status-success",
  attention: "text-status-warning",
  warning: "text-status-danger",
  neutral: "text-text-secondary",
};
const toneOf = (tone: string): AnswerTone =>
  Object.hasOwn(ICON_CLASS, tone) ? (tone as AnswerTone) : "neutral";

/** The facts of an answer about a car: one line each, with an icon, and where they come from once. */
export function CarAnswer({ card, guides = [] }: { card: AnswerCard; guides?: GuidePassage[] }) {
  return (
    <>
      {card.intro ? (
        <p className="text-text-primary text-base leading-relaxed">{card.intro}</p>
      ) : null}
      <ul aria-label="What the records say" className="flex flex-col gap-4">
        {card.lines.map((line) => (
          <Line key={line.id} line={line} guide={guides.find(({ factId }) => factId === line.id)} />
        ))}
      </ul>
      {card.sources ? (
        <p className="text-text-secondary text-sm leading-relaxed">{card.sources}</p>
      ) : null}
    </>
  );
}

/** Our own words about an MOT item, never the tester's. A dangerous or major grade stands out. */
function Graded({ words }: { words: string }) {
  return words.split(/\b(dangerous|major)\b/i).map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} className="text-status-danger font-bold">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

function Line({
  line: { id, tone, title, text, items },
  guide,
}: {
  line: AnswerLine;
  /** The passage that this line shows, with its full text and its link. */
  guide?: GuidePassage;
}) {
  const Icon = LINE_ICON[id] ?? RecordIcon;
  const look = toneOf(tone);
  // One short line sits level with its icon.
  const isOneLine = !guide && (!title || (!text && items.length === 0));
  return (
    <li className="flex min-w-0 gap-3">
      <span
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-md forced-colors:border ${PANEL_CLASS[look]} ${ICON_CLASS[look]}`}
      >
        <Icon className="h-5 w-5" />
      </span>
      <div className={`min-w-0 flex-1 text-base break-words ${isOneLine ? "self-center" : ""}`}>
        {title ? (
          <p className="text-text-primary leading-snug font-bold">
            <Graded words={title} />
          </p>
        ) : null}
        {items.length > 0 ? (
          <ul className="text-text-primary marker:text-text-secondary mt-1 flex list-disc flex-col gap-1.5 pl-4.5 leading-relaxed">
            {items.map((item) => (
              <li key={item.text}>
                <span>{item.text}</span>
                {item.note ? (
                  <span className="text-text-secondary block text-sm">
                    <Graded words={item.note} />
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {guide ? (
          <GuideText guide={guide} />
        ) : text ? (
          <p
            className={`leading-relaxed ${title ? "text-text-secondary mt-0.5" : "text-text-primary"}`}
          >
            {text}
          </p>
        ) : null}
      </div>
    </li>
  );
}
