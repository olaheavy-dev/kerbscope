# Paint the picture in the colour that DVLA records (#383)

**Goal:** the picture of a checked car has the colour in its DVLA record, so that a person with a red car does not see a light blue one.

The owner chose "A: paint the picture (Recommended)" on 29 December 2026, with these words beside the picture: "An illustration, not this car. The paint is close to the colour that DVLA records."

## How it works

Each of the 21 pictures has two files, made from the light blue picture by [`neutral-cars.mjs`](../../../frontend/scripts/neutral-cars.mjs) with no image generator:

1. **A grey picture.** On average, its paint is the middle grey. Lighter and darker greys are the light and the shadow.
2. **A paint area.** It is clear everywhere except on the bodywork. Glass, lamps, tyres, wheels, plates, grilles, black trim and the white roofs of the two MINIs are not in it.

`PaintedCar` lays one flat colour over the grey picture, cut to the paint area by a [CSS mask](https://developer.mozilla.org/en-US/docs/Web/CSS/mask-image). The [blend mode](https://developer.mozilla.org/en-US/docs/Web/CSS/mix-blend-mode) "overlay" turns the middle grey into that colour and keeps the light and the shadow. The saved picture and the PDF use the same formula on a [canvas](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/globalCompositeOperation).

The shades are those of the 3D car, in `components/car3d/paint.ts`. That file is the one source for the picture, the saved card and the 3D view.

## Why this way

| Way | Why or why not |
| --- | --- |
| **CSS mask and blend (chosen)** | No code reads pixels. If the paint area does not load, CSS hides the whole colour, so the car stays grey and is never half painted. |
| A canvas for each picture on the page | More code, and the picture would need script to show at all. Some privacy browsers change what a canvas reads. |
| One finished picture for each colour | 21 cars in 18 colours is 378 files. |

**Size and time:** the 21 grey pictures are 48 KB each on average, close to the light blue ones. A paint area adds 9 KB on average, and 11 KB at most. We measured a phone in the browser's test mode, with a slow connection (1.6 Mbit/s, 150 ms delay) and a processor slowed four times. The picture took 33 KB and the paint 10 KB. When the paint started to load only after the picture, the car was grey for 0.23 seconds. `PaintedCar` therefore asks for both files together. The paint then arrived about 0.1 seconds before the picture, so the first picture that shows is already painted.

## Rules

- **Colour not known:** when DVLA's colour is unknown, missing or "multi-colour", the car is a flat neutral grey. The words are then only "An illustration, not this car.", because there is no recorded colour to be close to. The 3D view shows the same grey in place of silver.
- **No wrong colour first:** the picture is grey until it is painted.
- **A file does not load:** the car stays grey, or does not show. The words are then only "An illustration, not this car.", on the page, on the saved picture and in the PDF. CSS does not tell when a mask fails, so `PaintedCar` also asks for the paint area as an image.
- **Thin edge:** dark paint has a thin light line round the car on a dark page. Pale paint has a thin dark line on a light page.
- **Numbered marks:** each has a thin outer line. A mark then always has a light and a dark part, and one of them has a contrast of 3:1 or more with every paint. The colour of a mark alone did not reach that.
- **Not a checked car:** the example on the home page, About, Pricing and Privacy keep the light blue car.
- **MINI:** the roof stays white when the record names one colour.

## Criterion to test

| Criterion | Test |
| --- | --- |
| Every colour name has its shade, and every other name gives grey | `src/lib/vehicles/carPaint.test.ts` |
| Each of the 21 paint areas is on the bodywork, and not on glass, wheels, tyres, lamps or plates | `src/lib/vehicles/carPaint.test.ts` reads the pixels |
| The mean painted colour is close to the shade, with light and shadow | `src/lib/vehicles/carPaint.test.ts` |
| No colour before the picture, and none without it | `src/components/PaintedCar.test.tsx`, `e2e/car-colour.spec.ts` |
| Without the paint area, the car is whole and grey, on the page and on the saved card | `e2e/car-colour.spec.ts` |
| White, black, silver, yellow, red, green and unknown look right in light, in dark and on a phone | pictures in `e2e/car-colour.spec.ts` |
| When a file does not load, the words say nothing of the paint | `src/components/PaintedCar.test.tsx`, `src/lib/reportCard/draw.test.ts`, `e2e/car-colour.spec.ts` |
| The words fit at 360 px with letters of 200% | `e2e/car-colour.spec.ts` |
| Marks have a contrast of 3:1 or more on every paint | `src/styles/pinContrast.test.ts` |
| Forced colours and print keep the paint | `e2e/car-colour.spec.ts` |
| The saved card has the same paint | pictures in `e2e/car-colour.spec.ts` |
| The words speak of the paint only when there is a recorded colour | `src/components/PaintedCar.test.tsx`, `e2e/car-colour.spec.ts` |
| Safari's engine paints the car too | `e2e/car-colour.spec.ts` in `playwright.safari.config.ts` |
| The whole journey, with the real API | `journeys/car-colour.spec.ts`: NK25 ZTI (red) and MK15 CLI (black) |

Reduced motion needs nothing, because nothing moves.
