"use client";

import dynamic from "next/dynamic";
import { Component, useState, useSyncExternalStore, type ReactNode } from "react";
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

export function Car3dView({
  dvlaColour,
  pins,
  selectedId,
  onSelect,
  picture,
}: {
  dvlaColour: string;
  pins: readonly CarPin[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  picture: ReactNode;
}) {
  const [canDraw] = useState(supportsWebGl);
  const [turns, setTurns] = useState(0);
  const reducedMotion = useReducedMotion();
  const paint = paintFor(dvlaColour);

  const fallback = (
    <>
      {picture}
      <p role="status" className="text-text-secondary mt-3 text-center text-sm">
        The 3D view does not work on this device, so this is the picture.
      </p>
    </>
  );
  if (!canDraw) return fallback;

  return (
    <PictureOnFailure picture={fallback}>
      <div className="h-[260px] w-full sm:h-[400px]">
        <Car3dCanvas
          paint={paint ?? NEUTRAL_PAINT}
          pins={pins}
          selectedId={selectedId}
          onSelect={onSelect}
          reducedMotion={reducedMotion}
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
          ? "A general hatchback in the colour DVLA records, not this exact model."
          : "A general hatchback, not this exact model. DVLA gives no colour we recognise, so it is shown in silver."}
        {pins.length > 0 ? " A dashed circle marks an item on the far side." : ""}
      </p>
    </PictureOnFailure>
  );
}
