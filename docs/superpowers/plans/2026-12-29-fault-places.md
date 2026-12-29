# Mark an oil leak or an exhaust fault where the record says it is (#418)

**Goal:** a marker stands where the MOT record says the fault is, or the page says that the record does not give the place.

## What we build

- **Oil leak:** "Rear Oil leak" is marked under the rear, on the picture and in 3D. "Front Oil leak" stays at the engine. The engine is a place only when the text names it, as in "Engine MIL inoperative".
- **No front or rear:** an oil leak, a coolant leak, a battery or an exhaust fault goes under the middle of the car. The page says "We could not tell from the MOT text which end of the car item 3 is at. Those pins are in the middle." This is true also when we miss a wording. When the text names both ends, the page keeps the sentence "The MOT text does not say front or rear for item 3, or names both." A sub-frame or a floor gets that sentence in 3D. The picture lists it beside the car, as before.
- **The tailpipe:** a leak is marked at the rear only when the text gives the rear of the car, or names the tailpipe, the back box, the rear box or the rear silencer as the place. A rear converter or centre silencer goes under the rear axle, not on the tailpipe. A reading, such as carbon monoxide or smoke, is taken at the tailpipe, so it stays there with no note. Smoke from a holed, blowing or corroded exhaust is not a reading. A "centre" part at fault is marked in the middle, with no note.
- **Which words give a place:** these texts name many parts, so a word counts only where it clearly gives a place. We do not list exceptions.
  - **The end of the car:** "front" or "rear" counts in the first words ("Nearside Front ..."), in "rear of vehicle, car, system or underside", in "at the rear", and straight after the fault ("Exhaust leaking rear"). "Rear silencer" is the rear too. A text that names both ends gives none. So does one that joins two places, such as "front pipe and rear box" or "manifold and rear box": one pin cannot stand at both. "Rear of gearbox" and "gearbox rear" give no end of the car.
  - **The engine:** it is the place when it is the part at fault ("Engine rear mounting deteriorated") or follows "from", "at", "on" or "of" ("rear of engine"). A manifold counts as the engine, because it is bolted to it. The engine is under the bonnet of all our shapes. "Engine running" and "engine undertray fitted" are not a place.
  - **The tester's own words:** words after the rule number, as in "(6.1.2 (a)) rear silencer holed", are read as first words too. If they differ from the first words of the record, the record wins.
  - **The words on the card:** "Nearside Front Exhaust manifold leaking" still says "Front left". Only the pin goes to the engine.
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
| The rear of a part is not the rear of the car, with parts and remarks that the code does not know | `places.test.ts`, "the end of a part and the end of the car" |
| A guard or a cover lights no disc | `places.test.ts`, "lights no disc for the ... beside it" |
| Every part with front, rear, both and no end, and every side | `places.test.ts`, "a marker never says more than the record" |

## Left as it is

- "Rear Exhaust silencer leaking" and "Rear Catalytic converter insecure" stay at the rear. A first word "Rear" is the car's rear, unless the engine or the manifold is the part at fault.
- "Rocker cover" and "No 1 cylinder" are engine words that we do not read. "Centre and rear sections" names two places. These pins go under the middle, with the note.
- "Engine running" directly after a rule number would be read as the engine. We found no such record.
