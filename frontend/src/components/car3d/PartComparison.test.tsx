import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Fault } from "@/lib/vehicles/faults";
import { PartComparison } from "./PartComparison";

const turn = vi.hoisted(() => vi.fn());
vi.mock("./examples/draw", () => ({
  draw: () => ({ turn, zoom: vi.fn(), dispose: vi.fn() }),
}));
afterEach(cleanup);

it("gives the drawing that takes the arrow keys a role and a name", async () => {
  render(
    <PartComparison
      fault={
        {
          zone: "rear_brakes",
          text: "Rear brake discs worn",
          severity: "MAJOR",
        } as unknown as Fault
      }
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "See what this looks like" }));
  await screen.findByRole("button", { name: "Turn left" });
  const drawing = screen.getByRole("application", {
    name: /Use the arrow keys to turn both parts/,
  });
  expect(drawing.tagName).toBe("CANVAS");
  expect(drawing).toHaveAttribute("tabindex", "0");
  fireEvent.keyDown(drawing, { key: "ArrowLeft" });
  expect(turn).toHaveBeenCalledOnce();
});
