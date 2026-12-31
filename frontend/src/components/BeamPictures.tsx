import type { ReactNode } from "react";

import { LOGO_CAR_BODY } from "@/components/Logo";

// The car of our logo in its beam of light, for the pages that say that something is not there. Drawn here, so a
// page can show them with no network. The words beside them say what happened, so a screen reader skips them.

/** The logo's car with an open bonnet: the same body, with a lower edge where the bonnet was. */
const OPEN_CAR_BODY =
  "M6.8 23.2L10.6 18.2C11.4 17.1 12.7 16.5 14.1 16.5H22.2C23.5 16.5 24.7 17.1 25.6 18.1L28.4 22.4H31.8C32.7 22.4 33.4 22.9 33.4 23.8V25.8C33.4 26.5 32.8 27 32.1 27H30.5C30.1 25 28.4 23.5 26.3 23.5C24.2 23.5 22.5 25 22.1 27H16.2C15.8 25 14.1 23.5 12 23.5C9.9 23.5 8.2 25 7.8 27H6.5C5.8 27 5.3 26.5 5.3 25.8V24.2C5.3 23.7 5.6 23.3 6.1 23.2H6.8ZM13.9 18.9L11.7 21.6H23.2L21.1 18.9H13.9Z";

function Scene({ beam, children }: { beam: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 320 150"
      className="mb-1 h-auto w-full max-w-85 rounded-lg sm:mb-2 sm:max-w-100"
      aria-hidden="true"
    >
      <rect width="320" height="150" className="fill-scene-sky" />
      <path d={beam} className="fill-logo-beam" />
      <rect y="121" width="320" height="29" className="fill-scene-road" />
      {children}
    </svg>
  );
}

/** The top of the road in a scene, in the same units as `x`. */
const ROAD = 121;

/** Stands on the road, with its back wheel near `x`. The tour in the chat has a smaller one. */
export function Car({
  x,
  body = LOGO_CAR_BODY,
  scale = 4.7,
  road = ROAD,
  isPale = false,
  children,
}: {
  x: number;
  body?: string;
  scale?: number;
  road?: number;
  /** For a night, where the dark car would not show. */
  isPale?: boolean;
  children?: ReactNode;
}) {
  return (
    <g
      transform={`translate(${x - 5.32 * scale} ${road + 0.98 - 29.4 * scale}) scale(${scale})`}
      className={isPale ? "fill-logo-beam stroke-logo-beam" : "fill-logo-car stroke-logo-car"}
      strokeLinecap="round"
    >
      <g stroke="none">
        <path fillRule="evenodd" d={body} />
        <circle cx="12" cy="27.2" r="2.2" />
        <circle cx="26.3" cy="27.2" r="2.2" />
      </g>
      {children}
    </g>
  );
}

/** For a wrong address: the road sign for "no through road". */
export function DeadEndPicture() {
  return (
    <Scene beam="M196 0H241L206 121H22Z">
      <Car x={46} />
      <g transform="translate(250 42) scale(0.92)">
        <path d="M22 46V88" strokeWidth="4" strokeLinecap="round" className="stroke-white" />
        <rect
          width="44"
          height="46"
          rx="6"
          strokeWidth="3"
          className="fill-scene-sign stroke-white"
        />
        <path d="M18.5 14H25.5V38H18.5ZM10 8.5H34V19.5H10Z" className="fill-white" />
        <path d="M12 10.5H32V17.5H12Z" className="fill-scene-red" />
      </g>
    </Scene>
  );
}

/** The car with its bonnet open, behind a warning triangle. */
function BrokenDownCar() {
  return (
    <>
      <Car x={120} body={OPEN_CAR_BODY}>
        <path d="M31.5 17.8V22.6" strokeWidth="0.45" />
        <path
          d="M27.3 21L31.9 15.9C32.3 15.4 33 15.4 33.4 15.8L33.9 16.3C34.2 16.6 34.2 17 33.9 17.3L33.5 17.6L32.8 17.1L28.2 21.9Z"
          strokeWidth="0.3"
          strokeLinejoin="round"
        />
      </Car>
      <path
        d="M78 87L96 118H60Z"
        strokeWidth="6"
        strokeLinejoin="round"
        className="stroke-scene-red fill-white"
      />
    </>
  );
}

/** For an error that takes the whole page. */
export function BonnetUpPicture() {
  return (
    <Scene beam="M214 0H281L284 121H6Z">
      <BrokenDownCar />
    </Scene>
  );
}

/**
 * A picture for a card, which must be a `@container`: beside the words where the card is wide, and a band above them
 * where it is not. What is in `children` always fits the width, and stands at the bottom. The sky and the road go on
 * past the edges of the picture, so they fill whatever room the words make. It needs nothing from the page. With forced
 * colours an SVG keeps its own colours, so the sky behind it does too.
 */
export function ScenePanel({
  band,
  side,
  road = ROAD,
  beam,
  sideBeam = beam,
  behind,
  children,
}: {
  /** The part of the drawing that shows above the words, and beside them. */
  band: string;
  side: string;
  /** The top of the road. */
  road?: number;
  /** The light, which goes on far above the picture. A night has none. */
  beam?: string;
  sideBeam?: string;
  /** What may go on past the edges. */
  behind?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      data-drawing
      aria-hidden="true"
      className="bg-scene-sky relative h-33 shrink-0 overflow-hidden rounded-t-[calc(var(--radius-lg)-1px)] forced-color-adjust-none @xl:h-auto @xl:min-h-37 @xl:w-67 @xl:rounded-l-[calc(var(--radius-lg)-1px)] @xl:rounded-tr-none"
    >
      {[
        [band, "@xl:hidden", beam],
        [side, "hidden @xl:block", sideBeam],
      ].map(([viewBox, shown, light]) => (
        <svg
          key={shown}
          viewBox={viewBox}
          preserveAspectRatio="xMidYMax meet"
          className={`absolute inset-x-0 bottom-0 max-h-full w-full overflow-visible ${shown}`}
        >
          {light ? <path d={light} className="fill-logo-beam" /> : null}
          <rect x="-1000" y={road} width="2320" height="1000" className="fill-scene-road" />
          {behind}
          <g data-whole>{children}</g>
        </svg>
      ))}
    </div>
  );
}

/** For something that Kerbscope could not do. */
export function BonnetUpPanel() {
  return (
    <ScenePanel
      band="-32 8 380 134"
      side="52 -52 246 196"
      beam="M244 -1000V-58L6 121H284L280 -58V-1000Z"
    >
      <BrokenDownCar />
    </ScenePanel>
  );
}

/** For "wait a moment": the car stands at an amber light. */
export function AmberLightPanel() {
  return (
    <ScenePanel
      band="-32 8 380 134"
      side="16 -6 288 152"
      beam="M196 -1000V-60L36 121H286L262 -60V-1000Z"
    >
      <Car x={74} scale={4.2} />
      <path d="M254 80V121" strokeWidth="5" className="stroke-logo-car" />
      <rect x="240" y="22" width="28" height="64" rx="8" className="fill-logo-car" />
      {[36, 54, 72].map((y) => (
        <circle
          key={y}
          cx="254"
          cy={y}
          r="7"
          className={y === 54 ? "fill-plate-bg" : "fill-logo-beam/25"}
        />
      ))}
    </ScenePanel>
  );
}

const STARS = [
  [40, 34, 1.6],
  [84, 18, 1.2],
  [120, 50, 1.4],
  [170, 24, 1.7],
  [206, 60, 1.1],
  [292, 22, 1.3],
  [24, 72, 1.1],
] as const;

/** For a limit that ends at midnight: the car is parked for the night. */
export function NightPanel() {
  return (
    <ScenePanel
      band="-32 8 380 134"
      side="16 -6 288 152"
      behind={STARS.map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} className="fill-logo-beam" />
      ))}
    >
      <path d="M250 26a17 17 0 1 0 14 26a14 14 0 0 1 -14 -26Z" className="fill-logo-beam" />
      <Car x={100} scale={4.2} isPale />
    </ScenePanel>
  );
}

const DASHED = { fill: "none", strokeDasharray: "1.1 0.9", strokeWidth: 0.42 } as const;

/** The outline of the logo's car: a car that is not here. */
const CarOutline = () => (
  <g strokeLinejoin="round" strokeLinecap="round">
    <path d={LOGO_CAR_BODY} {...DASHED} />
    <circle cx="12" cy="27.2" r="2.2" {...DASHED} />
    <circle cx="26.3" cy="27.2" r="2.2" {...DASHED} />
  </g>
);

/** For My cars with nothing saved: an empty place under the light, with the sign for "saved". */
export function EmptyPlacePicture() {
  return (
    <Scene beam="M192 0H254L250 121H56Z">
      <g
        transform={`translate(${98 - 5.32 * 4.7} ${ROAD + 0.98 - 29.4 * 4.7}) scale(4.7)`}
        className="stroke-logo-car"
      >
        <CarOutline />
      </g>
      <path d="M272 78V121" strokeWidth="4" strokeLinecap="round" className="stroke-white" />
      <rect
        x="250"
        y="34"
        width="44"
        height="46"
        rx="6"
        strokeWidth="3"
        className="fill-scene-sign stroke-white"
      />
      <path d="M264 46a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v23l-8-6-8 6Z" className="fill-white" />
    </Scene>
  );
}

/** In place of a picture, for a car whose make and shape are not saved. */
export function OutlinePicture({ className }: { className: string }) {
  return (
    <svg
      viewBox="4 15.5 31 14.5"
      className={`stroke-text-secondary ${className}`}
      aria-hidden="true"
    >
      <CarOutline />
    </svg>
  );
}
