# Mark an oil leak or an exhaust fault where the record says it is (#418)

**Goal:** a marker stands where the MOT record says the fault is, or the page says that the record does not give the place.

## What we build

- **Oil leak:** "Rear Oil leak" is marked under the rear, on the picture and in 3D. "Front Oil leak" stays at the engine. The engine is a place only when the text names it, as in "Engine MIL inoperative".
- **No front or rear:** an oil leak, a coolant leak, a battery or an exhaust fault goes under the middle of the car. The page says "The MOT text does not say front or rear for item 3, or names both. Those pins are in the middle." Both sentences are already in use. A sub-frame or a floor gets the same note in 3D. The picture lists it beside the car, as before.
- **The tailpipe:** only a text with "rear", "back box" or "tailpipe" is marked at the rear. A rear manifold, converter or centre silencer goes under the rear axle, not on the tailpipe. A text that says "centre" is marked in the middle, with no note.
- **Lit parts:** a guard or a cover beside the disc lights no disc, and a manifold lights no pipe. "Exhaust leaking" still lights the pipe, because the pipe in the models runs along the car.
- **The word beside a marker:** oil at the rear, or with no end, says "Underneath" and not "Engine bay".

The points in `picturePoints.ts` stay as they are, because the plain pictures measure new ones. The change is in `place.ts`, `anchors.ts`, `realParts.ts`, `partWords.ts` and `defectZones.ts`.

## Tests

| Criterion | Test |
| --- | --- |
| A rear oil leak is at the rear, on every picture | `places.test.ts`, "puts every MOT example at its end of the ... picture" |
| The same, on the six 3D shapes | `places.test.ts`, "on the 3D ...", and `realParts.test.ts`, "reads ..." |
| With no end, the page says so | `places.test.ts`, "a marker never says more than the record" |
| A manifold, a converter and a centre silencer are not at the tailpipe | `places.test.ts`, "keeps parts ahead of the tailpipe off the tailpipe" |
| A guard or a cover lights no disc | `places.test.ts`, "lights no disc for the ... beside it" |
| Every part with front, rear, both and no end, and every side | `places.test.ts`, "a marker never says more than the record" |

## Left as it is

- "Rear engine mounting" is marked under the rear of the car, because "rear" in an MOT text is the car's rear. A tester can mean the mounting at the back of the engine.
