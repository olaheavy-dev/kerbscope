import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";

import { coatFor, PAINT_NAMES } from "@/components/car3d/paint";
import { PaintedCar } from "@/components/PaintedCar";
import { pictureWords } from "@/lib/vehicles/pictureWords";

const car = (colour: string, src = "/grey.webp") => (
  <PaintedCar
    picture={{ src, width: 960, height: 540 }}
    paintArea="/area.webp"
    coat={coatFor(colour)}
    alt="A car"
  />
);
const paint = () => screen.queryByTestId("car-paint");

it("puts the colour on only when the grey picture is there", async () => {
  render(car("RED"));
  expect(paint()).not.toBeVisible();
  fireEvent.load(screen.getByRole("img"));
  await waitFor(() => expect(paint()).toBeVisible());
  expect(paint()).toHaveStyle({ backgroundColor: coatFor("RED").shade, mixBlendMode: "overlay" });
  expect(paint()!.style.maskImage).toContain("/area.webp");
});

it("has no colour without the picture", () => {
  render(car("RED"));
  fireEvent.error(screen.getByRole("img"));
  expect(paint()).not.toBeVisible();
});

it("waits again when the picture changes", async () => {
  const { rerender } = render(car("RED"));
  fireEvent.load(screen.getByRole("img"));
  await waitFor(() => expect(paint()).toBeVisible());
  rerender(car("RED", "/other.webp"));
  expect(paint()).not.toBeVisible();
});

it.each(["UNKNOWN", "MULTI-COLOUR", ""])("is a flat grey for %s", async (colour) => {
  render(car(colour));
  fireEvent.load(screen.getByRole("img"));
  await waitFor(() => expect(paint()).toBeVisible());
  expect(paint()).toHaveStyle({ mixBlendMode: "normal", opacity: "0.5" });
});

it("speaks of the paint only when DVLA has a colour that we know", () => {
  for (const colour of PAINT_NAMES)
    expect(pictureWords(colour)).toBe(
      "An illustration, not this car. The paint is close to the colour that DVLA records.",
    );
  for (const colour of ["UNKNOWN", "MULTI-COLOUR", "", null, undefined])
    expect(pictureWords(colour)).toBe("An illustration, not this car.");
});
