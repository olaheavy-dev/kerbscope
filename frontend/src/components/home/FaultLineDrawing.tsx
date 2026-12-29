"use client";

import { useEffect, useRef, useState } from "react";

import { type Box, faultLine, type LineBoxes, type LinePiece } from "./faultLinePath";

const PLACES = [
  "title",
  "slip",
  "rules",
  "grades",
  "advisory",
  "ask",
  "question",
  "band",
  "limits",
  "checked",
] as const;

/** Measures the cards inside `root`. Null when one of them is not on the page. */
function measure(root: HTMLElement): LineBoxes | null {
  const { left, top, width } = root.getBoundingClientRect();
  const boxOf = (element: Element): Box => {
    const box = element.getBoundingClientRect();
    return {
      left: box.left - left,
      top: box.top - top,
      right: box.right - left,
      bottom: box.bottom - top,
    };
  };
  const find = (name: string) => root.querySelector(`[data-line="${name}"]`);
  const found = PLACES.map((name) => [name, find(name)] as const);
  if (found.some(([, element]) => !element)) return null;
  const car = find("car");
  return {
    ...(Object.fromEntries(found.map(([name, element]) => [name, boxOf(element!)])) as Record<
      (typeof PLACES)[number],
      Box
    >),
    width,
    car: car && boxOf(car),
    obstacles: [...root.querySelectorAll("[data-line-clear]")].map(boxOf),
  };
}

/**
 * Every box that can move a card. A card moves when something above or beside it changes size, and the card and the
 * page can keep their own size, because empty space takes the change. So this goes from each card up to `root`, and
 * takes everything beside each step.
 */
function boxesThatMoveCards(root: HTMLElement): Set<Element> {
  const boxes = new Set<Element>([root]);
  for (const place of root.querySelectorAll("[data-line], [data-line-clear]")) {
    for (let at = place; at !== root; at = at.parentElement!)
      for (const beside of at.parentElement!.children) boxes.add(beside);
  }
  return boxes;
}

/** Each piece appears once, when the person has read as far as its end. All of it is there without movement. */
export function FaultLineDrawing() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [pieces, setPieces] = useState<LinePiece[] | null>(null);
  const [readTo, setReadTo] = useState(0);

  useEffect(() => {
    const root = svgRef.current?.closest("main");
    // An old browser has no ResizeObserver, so it has no line.
    if (!root || typeof ResizeObserver === "undefined") return;
    const onScroll = () => {
      const y = window.innerHeight * 0.92 - root.getBoundingClientRect().top;
      setReadTo((before) => Math.max(before, y));
    };
    const draw = () => {
      const boxes = measure(root);
      setPieces(boxes && faultLine(boxes));
      onScroll();
    };
    // It also runs once at the start.
    const watcher = new ResizeObserver(draw);
    for (const box of boxesThatMoveCards(root)) watcher.observe(box);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      watcher.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <svg
      ref={svgRef}
      data-fault-line={pieces ? "drawn" : "none"}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-1 h-full w-full overflow-visible"
    >
      {pieces?.map(({ d, end, isInBand }, index) => (
        <g
          key={isInBand ? "band" : pieces.length - index}
          className={`transition-opacity duration-400 ease-out motion-reduce:opacity-100 motion-reduce:transition-none ${isInBand ? "dark-panel brand-band" : ""} ${end.y <= readTo ? "opacity-100" : "opacity-0"}`}
        >
          <path d={d} fill="none" strokeWidth={2.5} className="stroke-status-warning" />
          {isInBand ? <circle cx={end.x} cy={end.y} r={5} className="fill-status-warning" /> : null}
        </g>
      ))}
    </svg>
  );
}
