import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { coatFor, PAINT_NAMES } from "@/components/car3d/paint";
import { PaintedCar, usePaintWords } from "@/components/PaintedCar";
import { pictureWords } from "@/lib/vehicles/pictureWords";

const car = (colour: string, src = "/grey.webp") => (
  <PaintedCar
    picture={{ src, width: 960, height: 540 }}
    paintArea="/area.webp"
    coat={coatFor(colour)}
    alt="A car"
  />
);
/** The images that ask for a paint area, in the order that they were made. */
function watchPaintAreas() {
  const asked: { src?: string; crossOrigin?: string; onerror?: (() => void) | null }[] = [];
  vi.stubGlobal("Image", function (this: (typeof asked)[number]) {
    asked.push(this);
  });
  return asked;
}
afterEach(() => vi.unstubAllGlobals());

function CarAndWords({ src = "/grey.webp" }: { src?: string }) {
  const { onUnpainted, paintWords } = usePaintWords(src);
  return (
    <figure>
      <PaintedCar
        picture={{ src, width: 960, height: 540 }}
        paintArea={`/area-of${src}`}
        coat={coatFor("RED")}
        onUnpainted={onUnpainted}
        alt="A car"
      />
      <figcaption>{paintWords(pictureWords("RED"))}</figcaption>
    </figure>
  );
}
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

it("says nothing of the paint when the paint area does not load", () => {
  const asked = watchPaintAreas();
  const { rerender } = render(<CarAndWords />);
  expect(screen.getByText(/The paint is close/)).toBeVisible();
  expect(asked[0]).toMatchObject({ src: "/area-of/grey.webp", crossOrigin: "anonymous" });
  act(() => asked[0]!.onerror!());
  expect(screen.getByText("An illustration, not this car.")).toBeVisible();

  // Another picture has its own paint area.
  rerender(<CarAndWords src="/other.webp" />);
  expect(screen.getByText(/The paint is close/)).toBeVisible();
  expect(asked[0]!.onerror).toBeNull();
});

it("says nothing of the paint when the grey picture does not load", () => {
  render(<CarAndWords />);
  fireEvent.error(screen.getByRole("img"));
  expect(screen.getByText("An illustration, not this car.")).toBeVisible();
});
