import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Car3dView } from "./Car3dView";

const canvas = vi.hoisted(() => ({ breaks: true }));
vi.mock("./Car3dCanvas", () => ({
  default: () => {
    if (canvas.breaks) throw new Error("The drawing failed");
    return <p>The 3D car</p>;
  },
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    getExtension: () => null,
  } as unknown as RenderingContext);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("shows the picture when drawing fails, and tries again when asked", async () => {
  render(
    <Car3dView
      archetype="Hatchback"
      shapeSource="record"
      dvlaColour="BLUE"
      items={[]}
      selectedId={null}
      onSelect={vi.fn()}
      picture={<p>The picture</p>}
    />,
  );
  const retry = await screen.findByRole("button", { name: "Try 3D again" });
  expect(screen.getByText("The picture")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent(
    "The 3D view could not open, so this is the picture.",
  );

  // Still broken: the picture and the button come back.
  retry.focus();
  fireEvent.click(retry);
  // The button goes away. The focus stays on the car, not at the top of the page.
  expect(screen.getByRole("group", { name: "3D car" })).toHaveFocus();
  expect(await screen.findByRole("button", { name: "Try 3D again" })).toBeVisible();

  canvas.breaks = false;
  fireEvent.click(screen.getByRole("button", { name: "Try 3D again" }));
  expect(await screen.findByText("The 3D car")).toBeVisible();
  expect(screen.queryByText("The picture")).toBeNull();
});
