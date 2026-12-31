import type { ReactNode } from "react";

import { Car, ScenePanel } from "@/components/BeamPictures";
import { dashAt, Dates, Quote, ROAD } from "@/components/chat/TourPictures";

// The tour's drawings of the quote and of the dates, for the cards that start those checks (#514), and one of the
// same family for the reply to a hello (#515). The marks on the
// road are plain here: they show no progress.

/** From far left to far right of a wide card. */
const MARKS = Array.from({ length: 27 }, (_, index) => dashAt(index - 9));

const LIGHT = "M199 -1000V-60L34 142H306L249 -60V-1000Z";
/** For a tall card, which has more sky: this light becomes narrow more slowly. */
const TALL_LIGHT = "M225 -1000V-290L34 142H306L262 -290V-1000Z";

const TourScene = ({
  carAt,
  isTall = false,
  children,
}: {
  carAt: number;
  isTall?: boolean;
  children: ReactNode;
}) => (
  <ScenePanel
    band="-20 -2 380 176"
    side="24 -6 288 180"
    road={ROAD}
    beam={LIGHT}
    sideBeam={isTall ? TALL_LIGHT : LIGHT}
    behind={MARKS.map((x) => (
      <rect key={x} x={x} y="157" width="40" height="4" rx="2" className="fill-scene-sign" />
    ))}
  >
    {children}
    <Car x={carAt} scale={2} road={ROAD} />
  </ScenePanel>
);

export const QuotePanel = () => (
  <TourScene carAt={136} isTall>
    <Quote />
  </TourScene>
);

export const RightsPanel = () => (
  <TourScene carAt={192} isTall>
    <Dates />
  </TourScene>
);

/** A number plate with no letters, and a question: the two things that a person can type. */
export const HelloPanel = () => (
  <TourScene carAt={70} isTall>
    <g transform="translate(150 34)">
      <rect width="104" height="30" rx="6" className="fill-plate-bg" />
      <path d="M6 0H22V30H6A6 6 0 0 1 0 24V6A6 6 0 0 1 6 0Z" className="fill-scene-sky" />
      <text
        x="11.5"
        y="18.8"
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="700"
        className="fill-white font-sans"
      >
        UK
      </text>
      {[0, 1, 2, 3, 4, 5, 6].map((place) => (
        <rect
          key={place}
          x={29 + place * 9.4 + (place > 3 ? 5 : 0)}
          y="10"
          width="7"
          height="10"
          rx="1.5"
          className="fill-plate-ink"
        />
      ))}
    </g>
    <g transform="translate(176 76)">
      <path
        d="M8 0H70a8 8 0 0 1 8 8V24a8 8 0 0 1 -8 8H26L14 42V32H8a8 8 0 0 1 -8 -8V8a8 8 0 0 1 8 -8Z"
        className="fill-white"
      />
      <rect x="14" y="10" width="50" height="4" rx="2" className="fill-scene-sky" />
      <rect x="14" y="19" width="34" height="4" rx="2" className="fill-scene-road/25" />
    </g>
  </TourScene>
);
