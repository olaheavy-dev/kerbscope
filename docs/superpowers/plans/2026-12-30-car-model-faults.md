# Repair small faults of the cars (#463, #471)

**Goal:** the SUV's pictures and the 3D view look clean, with no strip or torn panel. No words on a page change.

## What causes each fault

| Fault                                       | Cause                                                                                                                                                                             | Repair                                                                                                                                                                                                                |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| White slivers round the hatchback's wheels  | The inside of the wings has no colour in the file, and [glTF](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#reference-material-pbrmetallicroughness) then means white | Give that material a dark colour. It also lines the cabin, so the frame seen through the windows is dark too                                                                                                          |
| Grey strip above the SUV's roof             | The roof lining stands above the roof                                                                                                                                             | Lower the lining and make it a little smaller                                                                                                                                                                         |
| Speck and dent in the SUV's front bumper    | A dent in the body mesh                                                                                                                                                           | Smooth the points in the dent. The edge at the black trim stays                                                                                                                                                       |
| Magenta strip in the SUV's rear window      | The inside of the red tail lamp band shows through the glass                                                                                                                      | Cover it from the inside with bodywork, three millimetres further in. In the two saved pictures, paint the strip in the colour of the glass                                                                           |
| Torn patch over the van's front wheel       | Loose painted triangles in the wheel arch                                                                                                                                         | Make those in the arch dark, as in a real one, and smooth the torn edge                                                                                                                                               |
| Dark speck above the van's windscreen       | Nine triangles face the wrong way, so their light comes from behind                                                                                                               | Turn them round                                                                                                                                                                                                       |
| Dark line at the far edge of the van's roof | The light directions at the edge point away from the eye                                                                                                                          | Work them out again from the surface, for the flat top of the roof only (above 2.63 m). Lower down and at the back, the smooth light of the file hides uneven bodywork. New light there showed a line above the doors |
| Wrong handle on the van's front doors       | A torn lump in the body mesh                                                                                                                                                      | Smooth the lump, but not the edge of the door behind it, and put a plain handle there, on both sides                                                                                                                  |

## How

1. Write the tests first and see them fail on the present files.
2. [`repair-cars.mjs`](../../../frontend/scripts/repair-cars.mjs) repairs the three 3D files. It needs no download. The repairs that [`render-cars.mjs`](../../../frontend/scripts/render-cars.mjs) did for the pictures move there, so there is one copy.
3. It also joins corners that are the same in the file, and leaves out triangles with no surface. Nothing that shows changes, and each file gets smaller.
4. The two SUV pictures are repaired by hand with code. We do not render them again, because the light has changed since three.js 0.187 and the six cars would no longer match. The paint area file does not change.
5. Look at each repair before and after, in light and dark.

## The pale blue SUV stays

The last comment on #471 says that the general SUV is pale blue when DVLA records BLUE. This is not a fault of the model. The [register](../../decisions/README.md) records it: on 26 December 2026 the owner said "lighter blue okay" after finding the previous paint too dark, for this SUV only (`#679bc0`). An accepted decision changes only when the owner says so. The comment in `paint.ts` now says why. If the owner prefers the deep blue, remove that one line and change its test in `car3d.test.ts`. The picture, the saved card and the 3D view then follow.

## Criterion to test

| Criterion                                                  | Test in `frontend/`                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------- |
| The strip has the colour of the glass in both SUV pictures | `src/lib/vehicles/carPaint.test.ts`                           |
| The paint area does not change                             | `carPaint.test.ts`, and the file `paint/suv.webp` is the same |
| Each 3D fault is gone                                      | `src/components/car3d/modelFaults.test.ts`                    |
| Marks stand on the right parts of all six cars             | `src/components/car3d/realParts.test.ts` and `places.test.ts` |

The test of the SUV's profile measured the roof by the lining, which reached further back than the roof. It now measures the roof itself: 0.415 m from the back of the car, the same before and after the repair.

## File sizes

| File                        | Before (bytes) | After (bytes) |
| --------------------------- | -------------: | ------------: |
| `3d/hatchback.glb`          |      1,037,072 |     1,016,040 |
| `3d/suv.glb`                |        767,228 |       731,736 |
| `3d/van.glb`                |        950,292 |       883,216 |
| `vehicles/suv.webp`         |         56,606 |        54,734 |
| `vehicles/neutral/suv.webp` |         38,856 |        38,422 |
