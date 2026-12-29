# One hatchback, two pictures (#248 and #240)

The owner asked “For #240 and #248, show me the picture options before you make the full set.”

1. With the same car, camera and paint, render a plain view and a quiet cutaway. Use the [existing hatchback](../../frontend/src/assets/vehicles/3d/LICENCE.md) by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Use the existing right hand drive conversion and blank plates. Light it locally, with no painted floor, dots or warning glow.
2. Check each transparent WebP against the current hatchback size. Show the sample Kia Picanto NK25 ZTI with no MOT tests, at 390 and 1440 pixels, in light and dark. Check the front brake marker against the wheel on the same car with an illustrative fault. Keep the number out of the image itself.
3. Stop for the owner's choice. Only then prepare the rest. Before shipping, check every marker position, the chat, the car window and the saved report in light and dark. The existing sample journey is NK25ZTI in `frontend/journeys/sample-cars.spec.ts`. Add a marked example and visual tests for the chosen pictures. Check the first two cars side by side before continuing to the other shapes and models.

[Three.js studio lighting](https://threejs.org/docs/#RoomEnvironment) and [transparent rendering](https://threejs.org/manual/en/tips.html) use the project's installed renderer. No paid picture service or new package is needed for the preview.

## Preview checks on 29 December 2026

[Light comparison](../../assets/248/compare-light.png) and [dark comparison](../../assets/248/compare-dark.png). Both stills show the same model, paint, lights and camera. The plain picture keeps the doors solid. The cutaway lets the seats show through the doors.

| Picture | WebP bytes at 1078 × 566 |
| --- | ---: |
| Current hatchback | 72,834 |
| A, plain | 59,060 |
| B, quiet cutaway | 61,230 |

Measured from the original file and the two local preview exports. Both exports had a transparent margin on every side. In Chromium, the sample car window with each preview swapped in fitted at 390 and 1440 pixels in light and dark, with no horizontal overflow. The separate example marker used the projected front wheel centre. Production pins and saved reports still need checking once the owner chooses. No other car was made.
