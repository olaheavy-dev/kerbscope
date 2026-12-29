# Mark an oil leak or an exhaust fault where the record says it is (#418)

**Goal:** a marker stands where the MOT record says the fault is, or the page says that the record does not give the place.

## What we build

- **Oil leak:** "Rear Oil leak" is marked under the rear, on the picture and in 3D. "Front Oil leak" stays at the engine. The engine is a place only when the text names it, as in "Engine MIL inoperative".
- **No front or rear:** an oil leak, a coolant leak, a battery or an exhaust fault goes under the middle of the car. The page says "The MOT text does not say front or rear for item 3, or names both. Those pins are in the middle." Both sentences are already in use. A sub-frame or a floor gets the same note in 3D. The picture lists it beside the car, as before.
- **The tailpipe:** only a text with "rear", "back box" or "tailpipe" is marked at the rear. A rear converter or centre silencer goes under the rear axle, not on the tailpipe. A reading, such as carbon monoxide or smoke, is taken at the tailpipe, so it stays there with no note. A text that says "centre" is marked in the middle, with no note.
- **The rear of a part:** "rear of engine", "Engine rear mounting" and "rear of manifold" describe a part and not the car, so the pin stays at the engine. The engine is under the bonnet of all our shapes, and the manifold is bolted to it. For a part that can be anywhere, such as a gearbox or a silencer, the pin goes under the middle, and the page says "The MOT text does not say which end of the car item 3 is at." This reading is only for leaks and exhausts.
- **An engine cover:** "Oil leak, engine undertray fitted" does not say that the leak is at the engine.
- **The offside:** the picture cannot show an offside fault under the middle, because its place is behind the front wheel. The page says "Item 3 is on the offside, which this picture hides."
- **Lit parts:** a guard or a cover beside the disc lights no disc, and a manifold lights no pipe. "Exhaust leaking" still lights the pipe, because the pipe in the models runs along the car.
- **The word beside a marker:** oil at the rear, or with no end, says "Underneath" and not "Engine bay". A battery says "Battery", and a coolant leak says "Coolant".

The points in `picturePoints.ts` stay as they are, because the plain pictures measure new ones. The change is in `place.ts`, `anchors.ts`, `realParts.ts`, `partWords.ts` and `defectZones.ts`.

## Tests

| Criterion | Test |
| --- | --- |
| A rear oil leak is at the rear, on every picture | `places.test.ts`, "puts every MOT example at its end of the ... picture" |
| The same, on the six 3D shapes | `places.test.ts`, "on the 3D ...", and `realParts.test.ts`, "reads ..." |
| With no end, the page says so | `places.test.ts`, "a marker never says more than the record" |
| A manifold, a converter and a centre silencer are not at the tailpipe | `places.test.ts`, "keeps parts ahead of the tailpipe off the tailpipe" |
| The rear of a part is not the rear of the car: front, rear and back, in four forms, for each part | `places.test.ts`, "an end that belongs to a part" |
| A guard or a cover lights no disc | `places.test.ts`, "lights no disc for the ... beside it" |
| Every part with front, rear, both and no end, and every side | `places.test.ts`, "a marker never says more than the record" |

## Left as it is

- "Rear Exhaust silencer leaking" and "Rear Catalytic converter insecure" stay at the rear. A first word "Rear" is the car's rear, unless the text names the engine or the manifold.
- "Rocker cover" and "No 1 cylinder" are engine words that we do not read. The pin goes under the middle, with the note.
