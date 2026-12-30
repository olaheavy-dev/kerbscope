import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DetailsDialog } from "@/components/DetailsDialog";
import { SpeechIcon, RetryIcon } from "@/components/Icons";
import { CHIP_CLASS } from "@/components/chat/cardClasses";
import type { Fault } from "@/lib/vehicles/faults";
import { comparisonFor, type ExamplePart } from "./partWords";
import { examples } from "./examples/copy";
import { placeOf } from "./place";

import disc from "./examples/disc.webp";
import tyre from "./examples/tyre.webp";
import spring from "./examples/spring.webp";
import bush from "./examples/bush.webp";

const stills = { disc, tyre, spring, bush };
const load = {
  disc: () => import("./examples/disc"),
  tyre: () => import("./examples/tyre"),
  spring: () => import("./examples/spring"),
  bush: () => import("./examples/bush"),
};
type Drawing = ReturnType<typeof import("./examples/draw").draw>;

export function PartComparison({ fault }: { fault: Fault }) {
  const part = comparisonFor(fault);
  if (!part) return null;
  const words = examples[part];
  const end = placeOf(fault.zone, fault.text).end;
  const question =
    part === "disc" && end !== "front"
      ? words.question.replace("front discs", end === "rear" ? "rear discs" : "discs")
      : words.question;
  return (
    <DetailsDialog
      title={words.title}
      isQuiet
      label="See what this looks like"
      notice="An example. This is not a photo of this car."
    >
      <section
        aria-label={words.title}
        className="bg-stage-bg border-border-primary overflow-hidden rounded-lg border"
      >
        <div className="grid grid-cols-2 pt-4 text-center sm:pt-5">
          {[
            [words.good, words.intact],
            [words.bad, words.damage],
          ].map(([title, caption]) => (
            <div key={title} className="px-1">
              <h3 className="text-lg font-bold sm:text-2xl">{title}</h3>
              <p className="text-text-secondary text-sm text-balance sm:text-base">{caption}</p>
            </div>
          ))}
        </div>
        <ComparisonViewer part={part} />
      </section>
      <div className="grid items-start gap-5 md:grid-cols-[1.2fr_1fr] md:gap-9">
        <div>
          <h3 className="mb-1 text-lg font-bold">What to look for</h3>
          <p className="text-text-secondary">{words.explanation}</p>
        </div>
        <div className="bg-accent-soft rounded-lg rounded-bl-sm p-4">
          <h3 className="text-accent-primary mb-1 flex items-center gap-2 text-lg font-bold">
            <SpeechIcon />
            Ask the seller
          </h3>
          <p>“{question}”</p>
        </div>
      </div>
    </DetailsDialog>
  );
}

const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-0.27, 0],
  ArrowRight: [0.27, 0],
  ArrowDown: [0, 0.2],
  ArrowUp: [0, -0.2],
};
const control =
  "border-border-secondary bg-bg-secondary hover:bg-surface-hover active:bg-bg-tertiary inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-full border px-2 text-sm font-semibold sm:px-4";
const ring =
  "pointer-events-none absolute top-1/2 aspect-square w-[9%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-stage-marker shadow-sm sm:w-[7.8%]";

function ComparisonViewer({ part }: { part: ExamplePart }) {
  const words = examples[part];
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<Drawing | null>(null);
  const retry = useRef<HTMLButtonElement>(null);
  // The drawing and the buttons under it. All of them go when the drawing fails (#442).
  const view = useRef<HTMLDivElement>(null);
  // The part with the focus goes away, on a retry and when a retry fails. The one that comes takes it.
  const movesFocus = useRef(false);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [zoom, setZoom] = useState(false);
  const failed = state === "failed";
  // In a layout effect, which runs before anyone can press the new button. A later one took the mark of
  // that press, and the focus was lost (#467).
  useLayoutEffect(() => {
    if (movesFocus.current) (failed ? retry : canvas).current?.focus({ preventScroll: true });
    movesFocus.current = false;
  }, [part, failed]);
  useEffect(() => {
    const element = canvas.current;
    if (!element || failed) return;
    let closed = false;
    let errored = false;
    const fail = () => {
      errored = true;
      if (closed) return;
      movesFocus.current = view.current?.contains(document.activeElement) ?? false;
      setState("failed");
    };
    void Promise.all([import("./examples/draw"), load[part]()])
      .then(([{ draw }, shape]) => {
        if (closed) return;
        drawing.current = draw(element, part, shape.default, fail);
        if (!errored) setState("ready");
      })
      .catch(fail);
    return () => {
      closed = true;
      drawing.current?.dispose();
      drawing.current = null;
    };
  }, [part, failed]);
  function magnify(value: boolean) {
    drawing.current?.zoom(value);
    setZoom(value);
  }
  if (failed)
    return (
      <div className="p-4 text-center">
        <Image src={stills[part]} alt="" unoptimized className="mx-auto mb-3 w-full" />
        <p role="status" className="text-text-secondary mb-2 text-sm">
          The 3D view is unavailable. You can still compare the{" "}
          {part === "bush" ? "bushes" : part + "s"} using the descriptions.
        </p>
        <button
          ref={retry}
          type="button"
          className={CHIP_CLASS}
          onClick={() => {
            movesFocus.current = true;
            setZoom(false);
            setState("loading");
          }}
        >
          <RetryIcon />
          Try 3D again
        </button>
      </div>
    );
  return (
    <div ref={view}>
      <div className="relative my-2 h-[44vw] sm:h-[clamp(260px,41dvh,451px)]">
        {!zoom && (
          <>
            <span className="bg-stage-shadow/25 absolute bottom-[4%] left-[12%] h-[5%] w-1/4 rounded-full blur-sm sm:blur-md" />
            <span className="bg-stage-shadow/25 absolute right-[12%] bottom-[4%] h-[5%] w-1/4 rounded-full blur-sm sm:blur-md" />
          </>
        )}
        <canvas
          ref={canvas}
          className="absolute inset-0 h-full w-full cursor-grab touch-none -outline-offset-4 active:cursor-grabbing"
          // A screen reader keeps the arrow keys for itself, except in an application.
          role="application"
          tabIndex={0}
          aria-label={words.title + ". Use the arrow keys to turn both parts."}
          onKeyDown={(e) => {
            const step = arrows[e.key];
            if (step) {
              e.preventDefault();
              drawing.current?.turn(...step);
            }
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            const last = drag.current;
            if (!last || last.id !== e.pointerId) return;
            drawing.current?.turn((e.clientX - last.x) * 0.012, (e.clientY - last.y) * 0.009);
            last.x = e.clientX;
            last.y = e.clientY;
          }}
          onLostPointerCapture={(e) => {
            if (drag.current?.id === e.pointerId) drag.current = null;
          }}
        />
        {zoom && part === "tyre" && (
          <>
            <span className={ring + " left-1/4"} />
            <span className={ring + " left-3/4"} />
          </>
        )}
      </div>
      {state === "loading" ? (
        <p role="status" className="p-4 text-center">
          Loading the 3D view
        </p>
      ) : (
        <>
          <p className="text-text-secondary px-2 text-center text-sm">
            {zoom ? words.detail : words.hint}
          </p>
          <div className="flex flex-wrap justify-center gap-1.5 px-1 pt-3 pb-4 sm:gap-2">
            {([-1, 1] as const).map((direction) => {
              const label = direction === -1 ? "Turn left" : "Turn right";
              return (
                <button
                  key={label}
                  type="button"
                  className={control}
                  aria-label={label}
                  onClick={() => drawing.current?.turn((direction * Math.PI) / 8, 0)}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className={direction === 1 ? "size-5 -scale-x-100" : "size-5"}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    aria-hidden="true"
                  >
                    <path d="M7 6 3 10l4 4M3 10h12a5 5 0 0 1 0 10h-3" />
                  </svg>
                  <span className="hidden sm:inline">{label}</span>
                </button>
              );
            })}
            <button type="button" className={control} onClick={() => magnify(!zoom)}>
              <svg
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="7" />
                <path d="m15 15 6 6M7 10h6" />
                {!zoom && <path d="M10 7v6" />}
              </svg>
              {zoom ? "Zoom out" : words.zoom}
            </button>
            <button
              type="button"
              className={control}
              aria-label="Reset view"
              onClick={() => magnify(false)}
            >
              <RetryIcon />
              <span className="hidden sm:inline">Reset view</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
