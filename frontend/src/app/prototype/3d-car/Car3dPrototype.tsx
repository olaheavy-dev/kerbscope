"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useState, useSyncExternalStore } from "react";
import type { CarPin } from "@/components/car3d/Car3dCanvas";
import fallbackCar from "@/assets/hero-car-cutout.webp";
import { PAINT_NAMES, paintFor } from "@/components/car3d/paint";

const Car3dCanvas = dynamic(() => import("@/components/car3d/Car3dCanvas"), {
  ssr: false,
  loading: () => <p className="text-text-secondary p-6 text-sm">Loading the 3D car</p>,
});

interface PrototypePin extends CarPin {
  meaning: string;
}

// Invented MOT items, only to try the pins. The real page will use the DVSA record.
const PINS: readonly PrototypePin[] = [
  {
    id: "brake",
    zone: "front_left_brake",
    label: "Nearside front brake disc worn",
    serious: false,
    meaning: "The metal disc the brake pads grip on the front passenger side is wearing thin.",
  },
  {
    id: "tyre",
    zone: "rear_right_tyre",
    label: "Offside rear tyre worn close to the legal limit",
    serious: false,
    meaning: "The back tyre on the driver's side has little tread left.",
  },
  {
    id: "exhaust",
    zone: "exhaust_emissions",
    label: "Exhaust leaking gases",
    serious: true,
    meaning: "The exhaust has a hole or a loose joint, so gases escape before the tailpipe.",
  },
];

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

let webGlWorks: boolean | null = null;

function supportsWebGl(): boolean {
  if (webGlWorks === null) {
    const context = document.createElement("canvas").getContext("webgl2");
    webGlWorks = context !== null;
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return webGlWorks;
}

const neverChanges = () => () => {};

export function Car3dPrototype() {
  const canDraw = useSyncExternalStore(neverChanges, supportsWebGl, () => true);
  const [colour, setColour] = useState("BLUE");
  const [selectedId, setSelectedId] = useState<string | null>("brake");
  const reducedMotion = useReducedMotion();
  const selected = PINS.find((pin) => pin.id === selectedId) ?? null;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4">
      <h1 className="text-text-primary text-2xl font-bold">3D car prototype</h1>
      <p className="text-text-secondary text-sm">
        A general hatchback shape, not a real make or model. The MOT items are made up for this
        test. Drag the car to turn it.
      </p>
      <div className="border-border-primary bg-stage-bg h-[300px] overflow-hidden rounded-lg border sm:h-[460px]">
        {canDraw ? (
          <Car3dCanvas
            paint={paintFor(colour) ?? "#b9bfc4"}
            pins={PINS}
            selectedId={selectedId}
            onSelect={setSelectedId}
            reducedMotion={reducedMotion}
          />
        ) : (
          <Image
            src={fallbackCar}
            alt="Picture of a general hatchback"
            className="mx-auto h-full w-auto object-contain p-4"
          />
        )}
      </div>
      <div
        aria-live="polite"
        className="border-border-primary bg-bg-secondary rounded-lg border p-4"
      >
        {selected ? (
          <>
            <p className="text-text-primary text-sm font-semibold">{selected.label}</p>
            <p className="text-text-secondary mt-1 text-sm">{selected.meaning}</p>
          </>
        ) : null}
      </div>
      <label className="flex max-w-xs flex-col gap-1 text-sm">
        <span className="text-text-secondary">Colour on the DVLA record</span>
        <select
          value={colour}
          onChange={(event) => setColour(event.target.value)}
          className="border-border-primary bg-bg-secondary text-text-primary min-h-11 rounded-md border px-2.5"
        >
          {PAINT_NAMES.map((name) => (
            <option key={name} value={name}>
              {name.charAt(0) + name.slice(1).toLowerCase()}
            </option>
          ))}
        </select>
      </label>
    </main>
  );
}
