import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { PlateInput } from "@/components/PlateInput";

const sources = Object.entries(
  import.meta.glob<string>("/src/**/*.tsx", { query: "?raw", import: "default", eager: true }),
).filter(([file]) => !file.endsWith(".test.tsx"));

it("has a red border while something is wrong with the plate", () => {
  const box = (problemId?: string) => {
    const { unmount } = render(
      <PlateInput id="plate" value="" onChange={() => {}} problemId={problemId} />,
    );
    const { className } = screen.getByRole("textbox").parentElement!;
    unmount();
    return className;
  };
  expect(box("problem")).toMatch(/\bborder-status-danger\b/);
  expect(box()).not.toMatch(/\bborder-status-danger\b/);
});

// Forced colours paint a transparent outline, so a box that keeps one always looks chosen.
it("draws an outline only while a box has the focus", () => {
  expect(
    sources.filter(([, code]) => /outline-transparent/.test(code)).map(([file]) => file),
  ).toEqual([]);
});
