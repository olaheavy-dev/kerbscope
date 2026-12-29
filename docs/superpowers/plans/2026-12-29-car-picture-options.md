# One hatchback, two pictures (#248 and #240)

The owner asked “For #240 and #248, show me the picture options before you make the full set.”

1. With the same car, camera and paint, render a plain view and a quiet cutaway. Use the [existing hatchback](../../../frontend/src/assets/vehicles/3d/LICENCE.md) by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Use the existing right hand drive conversion and blank plates. Light it locally, with no painted floor, dots or warning glow.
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

Measured from the original file and the two local preview exports. Both exports had a transparent margin on every side. In Chromium, the sample car window with each preview swapped in fitted at 390 and 1440 pixels in light and dark, with no horizontal overflow. The separate example marker used the projected front wheel centre. This preview covered one car. The comparison shows the site colours at the time of the choice.

## Choice and rollout

The owner said “let's go with A and continue with #240 and #248”. The general hatchback is the exact 59,060 byte file from A. We checked it beside the Fiesta before making the other cars. The [sources, licences and image brief](../../../frontend/src/assets/LICENCE.md) cover the six body shapes and fifteen model pictures. Compare [all 21 on light](../../assets/248/cars-light.webp) and [on dark](../../assets/248/cars-dark.webp).

1. Replace the 21 shared pictures once. The chat, car window and saved report use the same library. The vehicle and MOT data stay the same. Changing the 3D view is outside this work.
2. Measure the positions on each picture. Use the hub for brakes, the rubber for tyres and each front lamp's own position. The far front tyre is obscured by the bumper. Show its marker as hidden. Check the positions against the picture, including the mirrors and the sill.
3. Check the two sample cars at 390 and 1440 pixels, light and dark. In the built app, the Picanto had no pins and the Fiesta had two, with the brake at 50.5% across and 82% down. Both fitted without horizontal scrolling. Inspect the chat, the car window and the saved PNG. The saved picture keeps the report's light paper in both themes.

| What this proves | Check in `frontend/` |
| --- | --- |
| The old hatchback floor is gone and each measured point falls on the car | `e2e/car-pictures.spec.ts` reads the actual WebP pixels. The old hatchback failed under its doors. Allow one step out of 255 for near transparent pixels left by encoding. |
| The hub stays neutral | The same test samples the centre of the front wheel. At half percentage point intervals, the largest difference between red, green and blue was 20 across the new files and 48 on the old Fiesta. The test allows 32 to leave room for small colour changes. The two full sheets above also check the whole car by eye. |
| Each MOT item uses its own part, with the far tyre hidden | `src/lib/vehicles/defectZones.test.ts`, including the projected hatchback hub and the Fiesta lamps. The old hatchback marker was at 50%, 74%. The new one is at 46%, 81.7%. |
| Empty history and a brake advisory from the sample API | `journeys/sample-cars.spec.ts` checks NK25 ZTI and YP17 KRI. `e2e/car-window.spec.ts` captures both an unmarked hatchback and a Fiesta with a brake marker. |
| The report opens and saves | `journeys/report-card.spec.ts` and `e2e/report-card-chat.spec.ts` check downloads. Inspect the two saved sample pictures alongside the window. |

## Review

The report now carries the same dashed ring and explanation as the car window when a part is hidden. The test for BD18 KMI checks that the hidden brake hose and visible tyre have different rings and the PDF includes the explanation. The drawing test checks that a dashed ring never carries over to the next visible part.

The [creator asks for credit](https://vinish.dev/free-3d-models/realistic-cars) and a note about changes. Include the picture source on the site and in both file formats. [CC BY 4.0, section 3](https://creativecommons.org/licenses/by/4.0/legalcode.en#s3a) describes how to link to credits. Check the chosen placement on a narrow phone and verify that a downloaded card carries its credit without a visit to the 3D view.
