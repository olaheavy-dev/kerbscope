# Our own family of car part icons (#385)

**Goal:** every car part that a card or a window names has one icon of our own, in one line style. The owner saw two options and said "You choose, I review (Recommended)" on 29 December 2026. Option A, "Clear lines", was chosen because the icons on our buttons are lines too.

## What we build

- `components/partDrawings.ts` holds the drawings: one path each, on a 24 by 24 grid.
- `components/PartIcon.tsx` draws every one with the same line of 1.75. `IconTile` takes a part and uses it too.
- `lib/vehicles/carParts.ts` is the only place that says which part has which icon.
- The 14 icons that these replace are gone from `Icons.tsx`.
- An MOT item's part comes from its place on the car. Some places hold more than one part, so there the tester's words choose the icon. A track rod has the steering wheel, a wheel nut has the road wheel, and a seat belt has the person with a belt.
- **Damage to the body itself** has the car body, whatever part the text also names. DVSA describes it by what it can harm: "Vehicle structure corroded to the extent that steering or braking is likely to be adversely affected" ([inspection manual, 6.1.1](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/6-body-structure-and-attachments)). So the text must name damage, such as rust, and the first stretch of words that names a part decides: before "to the extent", "within" or "near". The similar cars card now counts that text as body too. It was steering before. Damage within 30cm of a seat belt or suspension mounting stays with that part there, as DVSA counts it (5.3.6 and 7.1.1).

## The table

"MOT items" means the result card, the failed tests, the car window and the price points.

| Part or group                                               | Icon                                   | Where it shows                                                                            |
| ----------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------- |
| Brakes                                                      | A disc with its caliper                | MOT items, similar cars                                                                   |
| Tyres                                                       | A tyre from the front                  | MOT items, similar cars                                                                   |
| Road wheels, wheel nuts                                     | A wheel from the side                  | MOT items, similar cars                                                                   |
| Suspension, springs, wheel bearings                         | A coil spring                          | MOT items, similar cars                                                                   |
| Steering, track rods                                        | A steering wheel                       | MOT items, similar cars                                                                   |
| Drive shafts                                                | Two wheels with the shaft between them | MOT items, similar cars                                                                   |
| Lights and electrics                                        | A headlight with its beam              | MOT items, similar cars                                                                   |
| Windscreen, wipers, washers, rear window                    | A windscreen with a wiper              | MOT items; similar cars, where the group also has mirrors                                 |
| Mirrors                                                     | A door mirror                          | MOT items                                                                                 |
| Engine, oil leak                                            | An engine                              | MOT items, the answer about a fault code                                                  |
| Exhaust, emissions                                          | A pipe with a cloud                    | MOT items; similar cars, where the group also has leaks                                   |
| Body, sills, underneath, doors, bumpers                     | A car from the side                    | MOT items, similar cars                                                                   |
| Seat belts                                                  | A person with a belt                   | MOT items; similar cars, where the group also has airbags                                 |
| Battery                                                     | A battery                              | MOT items                                                                                 |
| Horn                                                        | A horn                                 | MOT items                                                                                 |
| Fuel                                                        | A fuel pump                            | MOT items                                                                                 |
| Airbag light, seat, number plate, wiring, and anything else | A nut, the one neutral icon            | MOT items. No fair picture: a person with a belt would say the wrong part about an airbag |

These name parts in words and show no part icon, so nothing changes there:

- **Pins on the car:** a number, and the name of the chosen part.
- **Garage quote:** the icon on a line says if it matches the MOT, not which part it is.
- **Recalls:** DVSA's own words. We do not guess a part from them.
- **Compare, report card, viewing checklist and "See what this looks like":** results, checks or drawings.

## Tests

| Criterion                                                                   | Test                                                                                                                                             |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Every part that the code can name has an icon                               | `PartIcon.test.tsx`, "one icon for each part": from `FAULT_PARTS`, `PART_NAMES` and the quote's `PARTS`, so a new part without an icon fails     |
| One grid, one line, one thickness                                           | `PartIcon.test.tsx`, "sits on the same grid, with the same line"                                                                                 |
| Readable at each size in use                                                | `similar-cars.spec.ts`, "the family of car part icons, at each size in use": 20, 22 and 24 px, and the blue, red and amber tiles, light and dark |
| A person can tell the parts apart                                           | `PartIcon.test.tsx`, "gives no two parts the same drawing", and the picture of the family, looked at                                             |
| The right icon for the tester's words                                       | `carParts.test.ts`, with a generated test for damage to the body                                                                                 |
| The word stands beside the icon, and a screen reader does not hear the icon | `PartIcon.test.tsx`, "a screen reader does not hear", and the journeys, which find each icon by the name beside it                               |
| Our own drawings, no new package, old icons removed                         | Read in review: `Icons.tsx` has no car part left                                                                                                 |
| Contrast, targets, large text, 360 px                                       | The access tests of `similar-cars.spec.ts` and `car-window.spec.ts`. Colours and sizes did not change                                            |
| A journey                                                                   | `journeys/similar-cars.spec.ts` (sample car YP17 KRI) and `journeys/car-card.spec.ts`                                                            |
