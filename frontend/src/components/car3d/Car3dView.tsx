"use client";

import dynamic from "next/dynamic";
import {
  Component,
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { UnplacedPins } from "@/components/UnplacedPins";
import type { VehicleArchetype } from "@/lib/vehicles/vehicleAssets";
import type { CarPin } from "./Car3dCanvas";
import { MODELS } from "./shapes";
import { paintFor } from "./paint";
import { placeNotes, placeOf } from "./place";

/**
 * The 3D code is downloaded only when someone opens this view. React remembers a failed download for
 * good (https://react.dev/reference/react/lazy), so each failure leaves a new component to try with.
 */
const downloadCanvas = () =>
  dynamic(
    () =>
      import("./Car3dCanvas").catch((error: unknown) => {
        latestCanvas = downloadCanvas();
        throw error;
      }),
    {
      ssr: false,
      loading: () => (
        <p role="status" className="text-text-secondary p-6 text-center text-sm">
          Loading the 3D car
        </p>
      ),
    },
  );
let latestCanvas = downloadCanvas();

const COULD_NOT_OPEN = "The 3D view could not open, so this is the picture.";
const CREDIT_LINK =
  "inline-flex min-h-11 min-w-11 cursor-pointer items-center underline hover:no-underline focus-visible:outline-2 active:no-underline";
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
  { children: ReactNode; picture: ReactNode; onFailure: () => void },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    this.props.onFailure();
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

/** Whether the body shape came from the record, or the reader picked it under the car. */
export type ShapeSource = "record" | "unknown" | "chosen";

const SHAPE_NOTES: Record<ShapeSource, string> = {
  record: "",
  unknown: " The record does not say what body shape this car is.",
  chosen: " You chose this body shape.",
};

export function Car3dView({
  archetype,
  shapeSource,
  dvlaColour,
  items,
  selectedId,
  onSelect,
  picture,
}: {
  archetype: VehicleArchetype;
  shapeSource: ShapeSource;
  dvlaColour: string;
  items: readonly Omit<CarPin, "place">[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  picture: ReactNode;
}) {
  const view = useRef<HTMLDivElement>(null);
  const [canDraw] = useState(supportsWebGl);
  // Kept with its body shape: if one file fails, the other shapes still open.
  const [problem, setProblem] = useState<{ archetype: VehicleArchetype; text: string } | null>(
    null,
  );
  const lost = problem?.archetype === archetype ? problem : null;
  const [turns, setTurns] = useState(0);
  const onLost = useCallback(
    () => setProblem({ archetype, text: "The 3D view stopped working, so this is the picture." }),
    [archetype],
  );
  const onLoadFailure = useCallback(
    () => setProblem({ archetype, text: "The 3D car could not load, so this is the picture." }),
    [archetype],
  );
  const [Car3dCanvas, setCar3dCanvas] = useState(() => latestCanvas);
  const onOpenFailure = useCallback(() => {
    setCar3dCanvas(() => latestCanvas);
    setProblem({ archetype, text: COULD_NOT_OPEN });
  }, [archetype]);
  const reducedMotion = useReducedMotion();
  const paint = paintFor(dvlaColour, archetype);
  const numbered = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        place: placeOf(item.zone, item.label),
      })),
    [items],
  );
  const pins = useMemo(() => numbered.filter(({ zone }) => zone !== "general"), [numbered]);
  const notes = placeNotes(pins);

  const fallback = (
    <>
      {picture}
      <p role="status" className="text-text-secondary mt-3 text-center text-sm">
        {lost?.text ?? COULD_NOT_OPEN}
      </p>
      {lost ? (
        <button
          type="button"
          onClick={() => {
            // This button goes away, so the focus moves to what stays.
            view.current?.focus({ preventScroll: true });
            setProblem(null);
          }}
          className="border-border-primary bg-bg-tertiary text-text-secondary hover:text-text-primary mx-auto mt-2 block min-h-11 cursor-pointer rounded-full border px-3.5 text-xs font-semibold"
        >
          Try 3D again
        </button>
      ) : null}
    </>
  );
  const car = (
    <PictureOnFailure key={archetype} picture={fallback} onFailure={onOpenFailure}>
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
          onLoadFailure={onLoadFailure}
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
      <UnplacedPins
        title="Not placed on the car"
        items={numbered
          .filter(({ zone }) => zone === "general")
          .map(({ id, number, severity, label }) => ({
            id,
            number,
            severity,
            name: `MOT item ${number}, ${severity.toLowerCase()}: ${label}`,
          }))}
        selectedId={selectedId}
        onSelect={onSelect}
      />
      <p className="text-text-secondary mt-2 text-center text-xs">
        {paint
          ? `${SHAPE_NAMES[archetype]} in the colour DVLA records, not this exact model.`
          : `${SHAPE_NAMES[archetype]}, not this exact model. DVLA gives no colour we recognise, so it is shown in silver.`}
        {SHAPE_NOTES[shapeSource]}
        {pins.length > 0
          ? " A dashed circle marks an item you cannot see from this angle, or one the MOT text does not place."
          : ""}
        {notes.map((note) => ` ${note}`)}
      </p>
      <p className="text-text-secondary mt-1 text-center text-xs">
        3D car:{" "}
        {MODELS[archetype].bodySource && (
          <>
            &quot;{archetype === "Van" ? MODELS.Van.title : "Compact SUV"}&quot; by{" "}
            <a className={CREDIT_LINK} href={MODELS[archetype].bodySource}>
              Mint
            </a>
            ,{" "}
            <a className={CREDIT_LINK} href="https://creativecommons.org/publicdomain/zero/1.0/">
              CC0
            </a>
            , with parts from{" "}
          </>
        )}
        {MODELS[archetype].partsSource ? (
          <>
            <a className={CREDIT_LINK} href={MODELS[archetype].partsSource}>
              Tevy
            </a>{" "}
            (also CC0)
          </>
        ) : (
          <>
            &quot;{MODELS[archetype].title}&quot; by{" "}
            <a className={CREDIT_LINK} href="https://vinish.dev/free-3d-models/realistic-cars">
              vinish.dev
            </a>
            ,{" "}
            <a className={CREDIT_LINK} href="https://creativecommons.org/licenses/by/4.0/">
              CC BY 4.0
            </a>
          </>
        )}
        , changed by us.
      </p>
    </PictureOnFailure>
  );

  return (
    <div ref={view} tabIndex={-1} role="group" aria-label="3D car" className="outline-none">
      {!canDraw || lost ? fallback : car}
    </div>
  );
}
