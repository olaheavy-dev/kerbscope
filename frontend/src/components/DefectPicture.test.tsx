import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DefectPicture } from "./DefectPicture";
import type { FlattenedDefect } from "./VehicleShowroomStage";

const item = (id: string, zone: string, text: string): FlattenedDefect => ({
  id,
  zone,
  text,
  severity: "ADVISORY",
  completedDate: "2026-03-14",
  testResult: "PASSED",
});

function show(
  defects: FlattenedDefect[],
  view: "hero" | "front-axle" = "hero",
  onSelect: (id: string) => void = () => {},
) {
  render(
    <DefectPicture
      pictureKey="ford-fiesta"
      view={view}
      heightOverWidth={0.5}
      defects={defects}
      selectedId={null}
      onSelect={onSelect}
    >
      <span>car</span>
    </DefectPicture>,
  );
}

const pin = (number: number) =>
  screen.getByRole("button", { name: new RegExp(`Inspect MOT defect ${number},`) });

describe("DefectPicture", () => {
  it("lists an item with no place under the picture, with its own number", () => {
    const onSelect = vi.fn();
    show(
      [
        item("a", "front_left_brake", "Nearside front brake disc worn"),
        item("b", "general", "Nearside front seat belt frayed"),
      ],
      "hero",
      onSelect,
    );
    const list = screen.getByRole("group", { name: "Not placed on the picture" });
    expect(list).toHaveTextContent("Not placed on the picture:2");
    fireEvent.click(within(list).getByRole("button"));
    expect(onSelect).toHaveBeenCalledWith("b");
    expect(pin(1).style.left).toBe("52%");
  });

  it("says when the MOT text gives no side, or names both", () => {
    show([
      item("a", "front_brakes", "Front brake disc worn"),
      item("b", "rear_tyres", "Rear tyre worn close to legal limit both (5.2.3 (e))"),
    ]);
    expect(screen.getByText(/does not give the side for item 1/)).toHaveTextContent(
      "names both sides for item 2",
    );
  });

  it("makes a pin dashed, and explains it, only when the car hides the part", () => {
    show([
      item("a", "rear_right_brake", "Offside rear brake disc worn"),
      item("b", "rear_left_brake", "Nearside rear brake disc worn"),
    ]);
    expect(pin(1)).toHaveAttribute("data-hidden", "true");
    expect(pin(1)).toHaveAccessibleName(/hidden in this picture$/);
    expect(pin(2)).toHaveAttribute("data-hidden", "false");
    expect(screen.getByText(/A dashed pin marks a part/)).toBeInTheDocument();
  });

  it("leaves parts out of a drawing that does not show them", () => {
    show(
      [
        item("a", "front_left_brake", "Nearside front brake disc worn"),
        item("b", "windscreen", "Windscreen chipped"),
      ],
      "front-axle",
    );
    expect(screen.getByRole("group", { name: "Not part of this drawing" })).toHaveTextContent(
      "Not part of this drawing:2",
    );
  });

  it("does not ask for a side when the car has only one of the part", () => {
    show([
      item("a", "mirrors", "Interior mirror insecure"),
      item("b", "rear_lights", "Centre Stop lamp not working"),
      item("c", "rear_lights", "Number plate lamp not working"),
    ]);
    expect(screen.queryByText(/does not give the side/)).toBeNull();
  });
});
