import { PANEL_CLASS } from "@/components/chat/cardClasses";
import { NotKnownIcon, ShieldAlertIcon, ShieldCheckIcon } from "@/components/Icons";
import { LOGO_BEAM, LogoSymbol } from "@/components/Logo";
import { PaintedCar } from "@/components/PaintedCar";
import { NumberPlate } from "@/components/NumberPlate";
import type { CardPin, ReportCard, ShortList } from "@/lib/reportCard/card";
import { BEAM, BEAM_ALONE, CAR, CAR_EDGE, isLongName, NAME_RIGHT } from "@/lib/reportCard/hero";
import { ANSWER_ICON_CLASS, type AnswerTone } from "@/lib/vehicles/buyerAnswer";

// The top of the report card: the car in the light of our logo, then the answer. The saved picture and the PDF draw
// the same (src/lib/reportCard/draw.ts).

export const BADGE_CLASS =
  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.8125rem] font-bold";

const ANSWER_ICON: Record<AnswerTone, typeof ShieldCheckIcon> = {
  clear: ShieldCheckIcon,
  attention: ShieldAlertIcon,
  warning: ShieldAlertIcon,
  neutral: NotKnownIcon,
};

/** The beam of the logo, as large as the box that it stands in. */
function Beam({ shape, className }: { shape: readonly number[]; className: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`absolute inset-0 h-full w-full ${className}`}
    >
      <path d={LOGO_BEAM} transform={`matrix(${shape.join(" ")})`} className="fill-logo-beam" />
    </svg>
  );
}

function Car({
  picture,
  pins,
  onUnpainted,
}: {
  picture: ReportCard["picture"];
  pins: readonly CardPin[];
  onUnpainted: (src: string) => void;
}) {
  return (
    <div
      className="relative"
      style={
        {
          "--color-edge-dark-paint": CAR_EDGE.light,
          "--color-edge-pale-paint": CAR_EDGE.dark,
        } as React.CSSProperties
      }
    >
      <PaintedCar
        picture={picture}
        paintArea={picture.paintArea}
        coat={picture.coat}
        onUnpainted={onUnpainted}
        alt=""
        loading="eager"
        sizes="(min-width: 640px) 320px, 80vw"
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="text-logo-car absolute inset-0 h-full w-full overflow-visible"
      >
        {pins.map(({ number, x, y, partX, partY }) => (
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
      {pins.map(({ number, x, y, hidden }) => (
        <span
          key={number}
          aria-hidden="true"
          data-testid="card-pin"
          data-hidden={hidden}
          style={{ left: `${x}%`, top: `${y}%` }}
          className={`${BADGE_CLASS} bg-logo-car absolute -translate-x-1/2 -translate-y-1/2 border-2 border-white text-white data-[hidden=true]:border-dashed`}
        >
          {number}
        </span>
      ))}
    </div>
  );
}

/**
 * The name stands in the upper half, where the blue is wide, and the halves grow together. So white words never reach
 * the light, however long the name is. On a very narrow card, or with very large letters, the car goes under the words.
 */
export function CarInTheLight({
  card,
  pins,
  showPlate,
  onUnpainted,
}: {
  card: ReportCard;
  pins: readonly CardPin[];
  showPlate: boolean;
  onUnpainted: (src: string) => void;
}) {
  return (
    <div className="@container">
      <div
        data-testid="card-top"
        className="bg-logo-badge relative overflow-hidden text-white @min-[17rem]:grid @min-[17rem]:min-h-[51.4cqi] @min-[17rem]:grid-rows-[1fr_1fr]"
      >
        <Beam shape={BEAM} className="hidden @min-[17rem]:block" />
        <div
          style={{ "--name-right": `${NAME_RIGHT}cqi` } as React.CSSProperties}
          className="relative flex min-w-0 flex-col justify-between gap-3 px-[5cqi] pt-[4cqi] @min-[17rem]:max-w-(--name-right) @min-[17rem]:pr-0"
        >
          <p className="flex items-center gap-2 text-[min(1rem,9cqi)] leading-none font-bold">
            <LogoSymbol className="h-7 w-auto shrink-0 [--color-logo-badge:var(--color-logo-car)]" />
            Kerbscope
          </p>
          <h3
            className={`leading-[1.15] font-bold text-balance break-words ${
              isLongName(card.name)
                ? "text-[max(1rem,4cqi)]"
                : "text-[max(min(1.1875rem,13cqi),5.1cqi)] tracking-tight"
            }`}
          >
            {card.name}
          </h3>
        </div>
        <div className="relative flex min-w-0 flex-col items-start gap-2.5 px-[5cqi] pt-1.5 pb-4 @min-[17rem]:max-w-[43cqi] @min-[17rem]:pr-0">
          {card.details ? (
            <p className="text-[max(0.875rem,2.9cqi)] leading-snug break-words">{card.details}</p>
          ) : null}
          {showPlate ? (
            // The blue part has the colour of the panel, so a thin white edge shows where the plate starts.
            <span className="flex rounded-sm ring-1 ring-white">
              <NumberPlate plate={card.plate} size="card" />
            </span>
          ) : null}
        </div>
        <div className="relative @min-[17rem]:contents">
          <Beam shape={BEAM_ALONE} className="@min-[17rem]:hidden" />
          <div
            style={
              {
                "--across": `${CAR.width}%`,
                "--right": `${CAR.right}cqi`,
                "--bottom": `${CAR.bottom}cqi`,
              } as React.CSSProperties
            }
            className="relative mx-auto w-[92%] pb-3 @min-[17rem]:absolute @min-[17rem]:right-(--right) @min-[17rem]:bottom-(--bottom) @min-[17rem]:w-(--across) @min-[17rem]:pb-0"
          >
            <Car picture={card.picture} pins={pins} onUnpainted={onUnpainted} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** The items by their short names, the worst first. The last line says how many are not here. */
export function ShortItems({ list, className }: { list: ShortList; className: string }) {
  return (
    <div className={className}>
      <ul className="flex flex-col gap-1.5">
        {list.items.map(({ number, name, grade, isSerious }, index) => (
          <li key={index} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5">
            {number === null ? (
              <span
                aria-hidden="true"
                className="bg-text-secondary mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full @min-[13rem]:mx-2"
              />
            ) : (
              <span className={`${BADGE_CLASS} bg-text-primary text-text-inverse`}>{number}</span>
            )}
            <span className="text-text-primary min-w-0 text-[0.9375rem] leading-normal break-words">
              {name}
            </span>
            {/* On a very narrow card the grade has the full width, so that "Dangerous" is never cut in two. */}
            {grade ? (
              <strong
                className={`col-span-full text-sm leading-snug @min-[13rem]:col-span-1 @min-[13rem]:col-start-2 ${isSerious ? "text-status-danger" : "text-text-secondary"}`}
              >
                {grade}
              </strong>
            ) : null}
          </li>
        ))}
      </ul>
      {list.more ? (
        <p className="text-text-primary mt-2 text-sm leading-snug font-semibold">{list.more}</p>
      ) : null}
    </div>
  );
}

export function CardAnswer({ card, list }: { card: ReportCard; list: ShortList | null }) {
  const Icon = ANSWER_ICON[card.tone];
  return (
    <div
      data-testid="card-answer"
      // The border shows only in forced colours, where the tint is gone.
      className={`@container border-y border-transparent ${PANEL_CLASS[card.tone]}`}
    >
      {/* With very large letters the icon stands above the words, so that no word is cut. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-3 px-[min(1.125rem,5cqi)] py-3.5 sm:px-6 @min-[13rem]:grid-cols-[auto_minmax(0,1fr)]">
        <Icon className={`h-7 w-7 shrink-0 ${ANSWER_ICON_CLASS[card.tone]}`} />
        <p className="text-text-primary text-lg leading-snug font-bold text-balance sm:text-xl sm:leading-snug">
          {card.headline}
        </p>
        {list ? <ShortItems list={list} className="mt-2.5 @min-[13rem]:col-start-2" /> : null}
      </div>
    </div>
  );
}
