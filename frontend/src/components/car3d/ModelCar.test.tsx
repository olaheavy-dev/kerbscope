import { render } from "@testing-library/react";
import { Group } from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ModelCar } from "./ModelCar";
import { placeOf } from "./place";
import { partGeometry } from "./realParts";

vi.mock("@react-three/fiber", () => ({
  useLoader: Object.assign(
    vi.fn(() => ({ scene: new Group() })),
    { clear: vi.fn() },
  ),
}));
vi.mock("./realParts", async (original) => ({
  ...(await original<typeof import("./realParts")>()),
  partGeometry: vi.fn(),
}));

const draw = (serious: boolean) => {
  const [zone, label] = ["front_left_brake", "Nearside front brake disc worn"];
  const pin = { id: "1", zone, label, serious, place: placeOf(zone, label) };
  return render(<ModelCar paint="#123456" selected={pin} onReady={vi.fn()} onFailure={vi.fn()} />);
};

describe("the lit part on the realistic hatchback", () => {
  beforeEach(() => {
    // These are 3D elements. The test page does not know them and says so.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("is drawn in the colour of its severity", async () => {
    const { BufferGeometry } = await import("three");
    vi.mocked(partGeometry).mockReturnValue(new BufferGeometry());
    const colour = (serious: boolean) => {
      const { container, unmount } = draw(serious);
      const value = container.querySelector("mesh meshstandardmaterial")?.getAttribute("color");
      unmount();
      return value;
    };
    expect(colour(true)).toBe("#f97066");
    expect(colour(false)).toBe("#fdb022");
  });

  it("is not drawn when the MOT text does not place it", () => {
    vi.mocked(partGeometry).mockReturnValue(null);
    expect(draw(true).container.querySelector("mesh")).toBeNull();
  });
});
