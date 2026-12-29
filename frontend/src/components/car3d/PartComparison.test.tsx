import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Fault } from "@/lib/vehicles/faults";
import { PartComparison } from "./PartComparison";

const turn = vi.hoisted(() => vi.fn());
const drawing = vi.hoisted(() => ({ breaks: false }));
// A picture that a test imports has no size.
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("./examples/draw", () => ({
  draw: () => {
    if (drawing.breaks) throw new Error("The drawing failed");
    return { turn, zoom: vi.fn(), dispose: vi.fn() };
  },
}));
const WORN_DISC = {
  zone: "rear_brakes",
  text: "Rear brake discs worn",
  severity: "MAJOR",
} as unknown as Fault;
afterEach(cleanup);

it("moves the focus to the drawing when someone tries again", async () => {
  drawing.breaks = true;
  render(<PartComparison fault={WORN_DISC} />);
  fireEvent.click(screen.getByRole("button", { name: "See what this looks like" }));
  const retry = await screen.findByRole("button", { name: "Try 3D again" });

  // It fails again: the drawing goes away, so the focus comes back to the button.
  retry.focus();
  fireEvent.click(retry);
  expect(screen.getByRole("application")).toHaveFocus();
  const again = await screen.findByRole("button", { name: "Try 3D again" });
  expect(again).toHaveFocus();

  drawing.breaks = false;
  fireEvent.click(again);
  expect(screen.getByRole("application")).toHaveFocus();
  expect(await screen.findByRole("button", { name: "Turn left" })).toBeVisible();
});

it("gives the drawing that takes the arrow keys a role and a name", async () => {
  render(<PartComparison fault={WORN_DISC} />);
  fireEvent.click(screen.getByRole("button", { name: "See what this looks like" }));
  await screen.findByRole("button", { name: "Turn left" });
  const canvas = screen.getByRole("application", {
    name: /Use the arrow keys to turn both parts/,
  });
  expect(canvas.tagName).toBe("CANVAS");
  expect(canvas).toHaveAttribute("tabindex", "0");
  fireEvent.keyDown(canvas, { key: "ArrowLeft" });
  expect(turn).toHaveBeenCalledOnce();
});
