import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { AskCar } from "@/components/chat/AskCar";

// The light and the car are both pale, so without an edge nobody can see that the light came on.
it.each([
  [true, "fill-logo-beam stroke-cta-bg"],
  [false, "fill-cta-bg"],
])("draws the light of the car, on: %s", (isLit, look) => {
  const { container } = render(<AskCar isLit={isLit} isMoving={false} className="" />);
  const colours = container
    .querySelector("circle")!
    .getAttribute("class")!
    .match(/(?:fill|stroke)-\S+/g);
  expect(colours!.join(" ")).toBe(look);
});
