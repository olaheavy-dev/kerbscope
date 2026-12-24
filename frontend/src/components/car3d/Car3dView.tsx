"use client";

import dynamic from "next/dynamic";
import {
  Component,
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { VehicleArchetype } from "@/lib/vehicles/vehicleAssets";
import { hasTwoSides, sideOf } from "./anchors";
import type { CarPin } from "./Car3dCanvas";
import { paintFor } from "./paint";

// The 3D code is downloaded only when someone opens this view.
const Car3dCanvas = dynamic(() => import("./Car3dCanvas"), {
  ssr: false,
  loading: () => (
    <p role="status" className="text-text-secondary p-6 text-center text-sm">
      Loading the 3D car
    </p>
  ),
});

const NEUTRAL_PAINT = "#b9bfc4";
const MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(MOTION_QUERY);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia(MOTION_QUERY).matches,
    () => true,
  );
}

function supportsWebGl(): boolean {
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
}

/** If the 3D view cannot load or draw, the page shows the picture instead. */
class PictureOnFailure extends Component<
  { children: ReactNode; picture: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? this.props.picture : this.props.children;
  }
}

const SHAPE_NAMES: Record<VehicleArchetype, string> = {
  Hatchback: "A general hatchback",
  Saloon: "A general saloon",
  SUV: "A general SUV",
  Estate: "A general estate",
  Coupe: "A general coupe",
  Van: "A general van",
};

export function Car3dView({
  archetype,
  shapeKnown,
  dvlaColour,
  items,
  selectedId,
  onSelect,
  picture,
}: {
  archetype: VehicleArchetype;
  /** False when the record did not say what kind of car this is. */
  shapeKnown: boolean;
  dvlaColour: string;
  items: readonly Omit<CarPin, "side">[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  picture: ReactNode;
}) {
  const [canDraw] = useState(supportsWebGl);
  const [lost, setLost] = useState(false);
  const [turns, setTurns] = useState(0);
  const onLost = useCallback(() => setLost(true), []);
  const reducedMotion = useReducedMotion();
  const paint = paintFor(dvlaColour);
  const pins = useMemo(
    () => items.map((item) => ({ ...item, side: sideOf(item.zone, item.label) })),
    [items],
  );
  const noSide = pins.flatMap((pin, index) =>
    pin.side === null && hasTwoSides(pin.zone) ? [String(index + 1)] : [],
  );

  const fallback = (
    <>
      {picture}
      <p role="status" className="text-text-secondary mt-3 text-center text-sm">
        The 3D view could not open, so this is the picture.
      </p>
    </>
  );
  if (!canDraw || lost) return fallback;

  return (
    <PictureOnFailure picture={fallback}>
      <div className="h-[260px] w-full sm:h-[400px]">
        <Car3dCanvas
          key={archetype}
          archetype={archetype}
          paint={paint ?? NEUTRAL_PAINT}
          pins={pins}
          selectedId={selectedId}
          onSelect={onSelect}
          reducedMotion={reducedMotion}
          onLost={onLost}
          turns={turns}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        {(
          [
            ["Turn left", -1],
            ["Turn right", 1],
          ] as const
        ).map(([label, step]) => (
          <button
            key={label}
            type="button"
            onClick={() => setTurns((current) => current + step)}
            className="border-border-primary bg-bg-tertiary text-text-secondary hover:text-text-primary min-h-11 cursor-pointer rounded-full border px-3.5 text-xs font-semibold"
          >
            {label}
          </button>
        ))}
      </div>
      <p className="text-text-secondary mt-2 text-center text-xs">
        {paint
          ? `${SHAPE_NAMES[archetype]} in the colour DVLA records, not this exact model.`
          : `${SHAPE_NAMES[archetype]}, not this exact model. DVLA gives no colour we recognise, so it is shown in silver.`}
        {shapeKnown ? "" : " The record does not say what body shape this car is."}
        {pins.length > 0 ? " A dashed circle marks an item behind the car." : ""}
        {noSide.length > 0
          ? ` The MOT text gives no clear side for item ${new Intl.ListFormat("en-GB").format(noSide)}, so the pin is in the middle.`
          : ""}
      </p>
    </PictureOnFailure>
  );
}
