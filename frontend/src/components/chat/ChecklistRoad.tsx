import { useLayoutEffect, useRef, useState } from "react";

import { LOGO_CAR_BODY } from "@/components/Logo";

/** The room that one post needs, in the size of the text. */
const ROOM_REM = 2.5;

/**
 * How far a checklist is (#515): one post for each check, ticked from the left as checks are done, and the car after the
 * last ticked one. It counts, and does not say which checks are done. The words say the same, so a screen reader skips
 * the drawing. Without room for the posts there is a simple mark on the road for each check.
 */
export function ChecklistRoad({ done, total }: { done: number; total: number }) {
  // The car stands between two posts, before the first one or after the last one.
  const places = total + 1;
  const road = useRef<HTMLDivElement>(null);
  /** Null until the road has a width: a window that is still closed has none. */
  const [measured, setMeasured] = useState<"posts" | "marks" | null>(null);
  const hasRoom = measured !== "marks";
  useLayoutEffect(() => {
    const element = road.current;
    if (!element) return;
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      if (element.clientWidth > 0)
        setMeasured(element.clientWidth >= places * ROOM_REM * rem ? "posts" : "marks");
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    // The road's height follows the size of the text, so this sees larger text too.
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [places]);

  // The first measure can change the size and the place of the car, which is no progress. So the car goes there at once,
  // and only what comes after it is a drive.
  const car = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    if (measured === null || !car.current) return;
    // Reading its place makes the browser put it there now, before it has a transition.
    car.current.getBoundingClientRect();
    car.current.dataset.drives = "";
  }, [measured]);

  const checks = Array.from({ length: total }, (_, index) => ({
    isDone: index < done,
    left: `${((index + 1) / places) * 100}%`,
  }));
  const carWidth = hasRoom ? `min(3.75rem, ${80 / places}%)` : "2.25rem";
  return (
    <div
      ref={road}
      data-road={hasRoom ? "posts" : "marks"}
      aria-hidden="true"
      // The sky is here and not only behind the words, because forced colours would take it from under the posts.
      className={`bg-scene-sky relative overflow-hidden forced-color-adjust-none ${hasRoom ? "h-24" : "h-16"}`}
    >
      <div className="bg-scene-road absolute inset-x-0 bottom-0 h-6">
        {hasRoom ? (
          <svg className="h-full w-full">
            <line
              x1="0.5rem"
              x2="100%"
              y1="50%"
              y2="50%"
              strokeWidth="4"
              strokeDasharray="34 18"
              className="stroke-scene-sign"
            />
          </svg>
        ) : (
          checks.map(({ isDone, left }) => (
            <span
              key={left}
              data-check={isDone ? "done" : "open"}
              style={{ left, width: `min(0.75rem, ${60 / places}%)` }}
              className={`absolute top-1/2 h-2 -translate-1/2 rounded-full ${isDone ? "bg-white" : "bg-scene-sign"}`}
            />
          ))
        )}
      </div>
      <svg
        ref={car}
        data-car
        viewBox="5 16.4 28.8 13"
        style={{
          width: carWidth,
          left: `clamp(0%, ${((done + 0.5) / places) * 100}% - ${carWidth} / 2, 100% - ${carWidth})`,
        }}
        className="absolute bottom-6 h-auto overflow-visible motion-safe:data-drives:transition-[left] motion-safe:data-drives:duration-700 motion-safe:data-drives:ease-out"
      >
        <path d="M33 24L86 17.500V29.400H33Z" className="fill-logo-beam/80" />
        <g className="fill-logo-car">
          <path fillRule="evenodd" d={LOGO_CAR_BODY} />
          <circle cx="12" cy="27.2" r="2.2" />
          <circle cx="26.3" cy="27.2" r="2.2" />
        </g>
      </svg>
      {hasRoom
        ? checks.map(({ isDone, left }) => (
            <svg
              key={left}
              data-check={isDone ? "done" : "open"}
              viewBox="0 0 24 56"
              style={{ left }}
              className={`absolute bottom-6 h-14 w-6 -translate-x-1/2 ${isDone ? "stroke-white" : "stroke-logo-beam/60"}`}
            >
              <path d="M12 24V56" strokeWidth="3" />
              <circle
                cx="12"
                cy="13"
                r="10.500"
                strokeWidth="2.5"
                className={isDone ? "fill-white" : "fill-scene-sky"}
              />
              {isDone ? (
                <path
                  d="M7 13.500l3.500 3.500L17 9.500"
                  fill="none"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="stroke-scene-sky"
                />
              ) : null}
            </svg>
          ))
        : null}
    </div>
  );
}
