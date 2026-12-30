import type { ComponentType, ReactNode } from "react";

import { Car } from "@/components/BeamPictures";
import {
  CalendarCheckIcon,
  GaugeIcon,
  LeafIcon,
  ShieldAlertIcon,
  WrenchIcon,
} from "@/components/Icons";
import { TOUR_STEPS, type TourStepId } from "@/lib/help/tour";

// The car of our logo drives down one road and stops at each step of the tour. In the light stands a small piece of
// the real feature. The pictures hold no plate, no price and no result. The words beside them say the same, so a
// screen reader skips them.

export const ROAD = 142;
/** How far the sky and the road go on above and below the picture. */
const BEYOND = 1000;
const DASH = 40;
const GAP = 16;
/** The place of a mark on the road. */
export const dashAt = (index: number) => 28 + index * (DASH + GAP);

export const BEAM = `M236.4 -105.6L306 ${ROAD}H34Z`;

export function TourPicture({ at }: { at: number }) {
  const { id } = TOUR_STEPS[at]!;
  const Piece = PIECES[id];
  return (
    // Beside tall words, the picture is as high as they are. Its sky, light and road go on past the 176 lines, so
    // the scene fills that height, and the car and the marks are never cut off at the sides.
    <svg viewBox="0 0 320 176" className="h-auto w-full rounded-md @2xl:h-full" aria-hidden="true">
      <rect y={-BEYOND} width="320" height={ROAD + BEYOND} className="fill-scene-sky" />
      {/* The two edges of the light meet at the top. */}
      <path d={BEAM} className="fill-logo-beam" />
      <rect y={ROAD} width="320" height={176 - ROAD + BEYOND} className="fill-scene-road" />
      {TOUR_STEPS.map((step, index) => (
        <rect
          key={step.id}
          x={dashAt(index)}
          y="157"
          width={DASH}
          height="4"
          rx="2"
          className={index <= at ? "fill-white" : "fill-scene-sign"}
        />
      ))}
      <g key={id} className="animate-tour-piece motion-reduce:animate-none">
        <Piece />
      </g>
      <g key={`car-${id}`} className="animate-tour-car motion-reduce:animate-none">
        <Car x={dashAt(at) - 4} scale={2} road={ROAD} />
      </g>
    </svg>
  );
}

const PIECES: Record<TourStepId, ComponentType> = {
  check: PlateBox,
  card: CarCard,
  quote: Quote,
  rights: Dates,
  compare: TwoCars,
};

/** An icon of the site at a place in the picture. */
function At({
  Icon,
  x,
  y,
  size = 16,
}: {
  Icon: ComponentType<{ className?: string }>;
  x: number;
  y: number;
  size?: number;
}) {
  return (
    <svg x={x} y={y} width={size} height={size} className="text-scene-sky">
      {/* The icon has no size of its own here, so it fills this place. */}
      <Icon className="" />
    </svg>
  );
}

const Sheet = ({
  x,
  y,
  width,
  height,
  children,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  children?: ReactNode;
}) => (
  <g transform={`translate(${x} ${y})`}>
    <rect width={width} height={height} rx="7" className="fill-white" />
    {children}
  </g>
);

/** A line of writing. */
const Line = ({
  x,
  y,
  width,
  isStrong,
}: {
  x: number;
  y: number;
  width: number;
  isStrong?: boolean;
}) => (
  <rect
    x={x}
    y={y}
    width={width}
    height="4"
    rx="2"
    className={isStrong ? "fill-scene-sky" : "fill-scene-road/25"}
  />
);

/** The box of the home page, before anybody types in it. */
function PlateBox() {
  return (
    <>
      <rect x="96" y="44" width="126" height="38" rx="6" className="fill-plate-bg" />
      <path
        d="M102 44H120V82H102A6 6 0 0 1 96 76V50A6 6 0 0 1 102 44Z"
        className="fill-scene-sky"
      />
      <text
        x="108"
        y="66.5"
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="700"
        className="fill-white font-sans"
      >
        UK
      </text>
      <rect x="130" y="53" width="2.5" height="20" rx="1.25" className="fill-plate-ink" />
      <rect x="228" y="44" width="38" height="38" rx="6" className="fill-scene-sky" />
      <text
        x="247"
        y="67.5"
        textAnchor="middle"
        fontSize="13"
        fontWeight="700"
        className="fill-white font-sans"
      >
        Go
      </text>
    </>
  );
}

/** The car's answer on top, and the four facts at a glance. */
function CarCard() {
  return (
    <Sheet x={114} y={12} width={136} height={92}>
      <rect x="7" y="7" width="122" height="42" rx="5" className="fill-logo-beam" />
      <Car x={16} scale={1.3} road={39} />
      <Line x={66} y={20} width={52} isStrong />
      <Line x={66} y={30} width={36} />
      {[CalendarCheckIcon, GaugeIcon, ShieldAlertIcon, LeafIcon].map((Icon, index) => (
        <g key={index} transform={`translate(${7 + index * 31.3} 55)`}>
          <rect width="28" height="30" rx="5" className="fill-logo-beam/60" />
          <At Icon={Icon} x={6} y={7} />
        </g>
      ))}
    </Sheet>
  );
}

/** A quote with its lines, the VAT and the total. */
export function Quote() {
  return (
    <Sheet x={130} y={10} width={108} height={96}>
      <At Icon={WrenchIcon} x={9} y={8} size={15} />
      <Line x={29} y={13.5} width={34} isStrong />
      {[31, 42].map((y, index) => (
        <g key={y}>
          <Line x={10} y={y} width={[46, 36][index]!} />
          <Line x={80} y={y} width={18} />
        </g>
      ))}
      <path d="M10 53.5H98" strokeWidth="1.2" className="stroke-scene-road/30" />
      {["VAT", "Total"].map((name, index) => (
        <g key={name}>
          <text
            x="10"
            y={68.5 + index * 16}
            fontSize="10.5"
            fontWeight="700"
            className="fill-scene-road font-sans"
          >
            {name}
          </text>
          <Line x={[74, 66][index]!} y={63 + index * 16} width={[24, 32][index]!} isStrong />
        </g>
      ))}
    </Sheet>
  );
}

/** A month with one day marked, and the letter. */
export function Dates() {
  return (
    <>
      <Sheet x={118} y={10} width={100} height={94}>
        <path d="M7 0H93A7 7 0 0 1 100 7V21H0V7A7 7 0 0 1 7 0Z" className="fill-scene-sky" />
        <path
          d="M26 -4V7M74 -4V7"
          strokeWidth="4"
          strokeLinecap="round"
          className="stroke-scene-road"
        />
        {[0, 1, 2, 3].flatMap((row) =>
          [0, 1, 2, 3, 4].map((column) => (
            <circle
              key={`${row}.${column}`}
              cx={16 + column * 17}
              cy={34 + row * 16}
              r="3"
              className={row === 2 && column === 1 ? "fill-scene-sky" : "fill-scene-road/25"}
            />
          )),
        )}
        <circle cx="33" cy="66" r="8" fill="none" strokeWidth="2.4" className="stroke-scene-sky" />
      </Sheet>
      <g transform="translate(196 62)">
        <rect
          width="66"
          height="44"
          rx="6"
          strokeWidth="3"
          className="stroke-logo-beam fill-white"
        />
        <path
          d="M8 10L33 28L58 10"
          fill="none"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-scene-sky"
        />
      </g>
    </>
  );
}

/** Two cars, with the same checks in line. */
function TwoCars() {
  return [100, 186].map((x, index) => (
    <Sheet key={x} x={x} y={14} width={78} height={88}>
      <rect x="6" y="6" width="66" height="38" rx="5" className="fill-logo-beam" />
      <Car x={16} scale={1.3} road={36} />
      {[52, 63, 74].map((y, row) => (
        <Line
          key={y}
          x={10}
          y={y}
          width={
            [
              [48, 34, 42],
              [38, 50, 28],
            ][index]![row]!
          }
          isStrong={row === 0}
        />
      ))}
    </Sheet>
  ));
}
