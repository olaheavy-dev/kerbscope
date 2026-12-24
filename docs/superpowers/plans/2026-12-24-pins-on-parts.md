# Pins on the right parts plan (issue #94)

**Goal:** a numbered pin always points to the part that the MOT item names, on every car picture.

**Cause:** all 21 pictures shared one set of positions, measured on the first hatchback picture. On most cars the rear wheel pins sat on a door. The two drawings on the case page used the photo's positions too.

## Changes

1. **`picturePoints.ts`:** 13 measured points for each picture. The cars face left, so the visible side is the nearside.
2. **`defectZones.ts`:** picks the point from the zone and the tester's words, with the same `placeOf` as the 3D car. This tells nearside and offside lamps and mirrors apart.
3. **`DefectPicture.tsx`:** one component for both pages. A pin that moves to avoid another pin gets a line back to its part. A part that the car hides gets a dashed pin. An item with no single place is listed under the picture.
4. **`ClassifyZone` in the API:** matches whole words in a fixed order. It knows more parts, reads short codes such as N/S/F, and gives "general" when the text names no one part.
5. **The 3D car:** items with no single place are listed under it too, not pinned to a door.

## Cases and tests

| Case | Test |
|---|---|
| Every picture has its own points | `defectZones.test.ts`, "has measured points for the ... picture" |
| Nearside brakes are on the wheels of every car | same file, "puts nearside brakes on the wheels of the ..." |
| Nearside and offside lamps and mirrors differ | same file, "tells the two headlamps and the two mirrors apart" |
| A hidden part (edge) | same file, "marks parts the car hides" |
| An item with no place (empty) | same file, "gives no place to an item that has none"; `DefectPicture.test.tsx` |
| Side not given, or both sides named | `DefectPicture.test.tsx` |
| Six items on one part (edge) | `defectZones.test.ts`, "keeps six pins on one part tappable at 270px" |
| Zones from the tester's words | `DvsaMotZoneClassifierTests.cs` |

A person checks the measured points by eye, with each point drawn on its picture. No new packages.
