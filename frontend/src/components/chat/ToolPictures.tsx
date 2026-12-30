import type { ReactNode } from "react";

import { Car, ScenePanel } from "@/components/BeamPictures";
import { BEAM, dashAt, Dates, Quote, ROAD } from "@/components/chat/TourPictures";

// The tour's drawings of the quote and of the dates, for the cards that start those checks (#514). The marks on the
// road are plain here: they show no progress.

/** From far left to far right of a wide card. */
const MARKS = Array.from({ length: 27 }, (_, index) => dashAt(index - 9));

const TourScene = ({ carAt, children }: { carAt: number; children: ReactNode }) => (
  <ScenePanel
    band="-20 -2 380 176"
    side="24 -6 288 180"
    road={ROAD}
    beam={BEAM}
    behind={MARKS.map((x) => (
      <rect key={x} x={x} y="157" width="40" height="4" rx="2" className="fill-scene-sign" />
    ))}
  >
    {children}
    <Car x={carAt} scale={2} road={ROAD} />
  </ScenePanel>
);

export const QuotePanel = () => (
  <TourScene carAt={136}>
    <Quote />
  </TourScene>
);

export const RightsPanel = () => (
  <TourScene carAt={192}>
    <Dates />
  </TourScene>
);
