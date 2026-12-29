import { vi } from "vitest";

// jsdom has no canvas, so this one keeps a list of what was drawn.

export interface Drawn {
  kind: "fill" | "stroke" | "text";
  colour: string;
  width: number;
  isDashed: boolean;
  /** The first point of the shape, or where the words start. */
  from: number[];
  text?: string;
  /** Words only: how wide they are, and the size of the letters. */
  across?: number;
  size?: number;
}

/** A letter of Onest is a little over half as wide as it is tall. This is on the wide side. */
const widthOf = (text: string, size: number) => text.length * size * 0.56;

export function recordCanvas(): { drawn: () => Drawn[]; reset: () => void } {
  /** The drawing on the newest canvas. The card is the last one that the code makes. */
  let all: Drawn[] = [];
  function recorder(): CanvasRenderingContext2D {
    const mine: Drawn[] = [];
    all = mine;
    let dash: number[] = [];
    let from: number[] = [];
    const pen = { fillStyle: "", strokeStyle: "", lineWidth: 1, font: "" } as Record<
      string,
      unknown
    >;
    const size = () => Number(/(\d+(?:\.\d+)?)px/.exec(String(pen.font))?.[1] ?? 12);
    const add = (kind: Drawn["kind"], colour: unknown, more: Partial<Drawn> = {}) =>
      mine.push({
        kind,
        colour: String(colour).toLowerCase(),
        width: Number(pen.lineWidth),
        isDashed: dash.length > 0,
        from,
        ...more,
      });
    const calls: Record<string, (...values: never[]) => unknown> = {
      measureText: (text: string) => ({ width: widthOf(text, size()) }),
      setLineDash: (value: number[]) => (dash = value),
      beginPath: () => (from = []),
      moveTo: (x: number, y: number) => (from = [x, y]),
      arc: (x: number, y: number) => (from = [x, y]),
      fill: () => add("fill", pen.fillStyle),
      fillRect: (x: number, y: number) => add("fill", pen.fillStyle, { from: [x, y] }),
      stroke: () => add("stroke", pen.strokeStyle),
      fillText: (text: string, x: number, y: number) =>
        add("text", pen.fillStyle, {
          text,
          from: [x, y],
          across: widthOf(text, size()),
          size: size(),
        }),
    };
    return new Proxy(pen, {
      get: (target, name: string) => calls[name] ?? target[name] ?? (() => {}),
    }) as unknown as CanvasRenderingContext2D;
  }
  vi.stubGlobal("Path2D", class {});
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => recorder() as never);
  HTMLImageElement.prototype.decode = async () => {};
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: async () => [] } });
  return {
    drawn: () => all,
    reset: () => (all = []),
  };
}
