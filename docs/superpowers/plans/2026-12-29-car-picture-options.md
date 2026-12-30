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

The owner said “let's go with A and continue with #240 and #248”. We checked the hatchback beside the Fiesta before making the other cars. The [sources, licences and image brief](../../../frontend/src/assets/LICENCE.md) cover the six body shapes and fifteen model pictures. Compare [all 21 on light](../../assets/248/cars-light.webp) and [on dark](../../assets/248/cars-dark.webp).

1. Replace the 21 shared pictures once. The chat, car window and saved report use the same library. The vehicle and MOT data stay the same. Changing the 3D view is outside this work.
2. Measure the positions on each picture. Use the hub for brakes, the rubber for tyres and each front lamp's own position. The far front tyre is obscured by the bumper. Show its marker as hidden. Check the positions against the picture, including the mirrors and the sill.
3. Check the two sample cars at 390 and 1440 pixels, light and dark. In the built app, the Picanto had no pins and the Fiesta had two, with the brake at 50.5% across and 82% down. Both fitted without horizontal scrolling. Inspect the chat, the car window and the saved PNG. The saved picture keeps the report's light paper in both themes.

| What this proves | Check in `frontend/` |
| --- | --- |
| The floor is gone, no tyre or side is cut flat, and every marker falls on the car | `src/lib/vehicles/carPictures.test.ts` reads the pixels of all 21 files. It asks for the marker of each part on each side and end, and checks that wheels, tyres, lamps, sills and exhausts are near the right part. Before the repairs, 73 of its checks failed. It allows one step out of 255 for near transparent pixels left by encoding. |
| The hub stays neutral | The same test samples the centre of the front wheel at half percentage point intervals. The largest difference between red, green and blue was 48 on the old Fiesta, and the test allows 32. The two full sheets above also check the whole car by eye. |
| Each MOT item uses its own part, with the far tyre hidden | `src/lib/vehicles/defectZones.test.ts`, including the projected hatchback hub and the Fiesta lamps. The old hatchback marker was at 50%, 74%. The new one is at 45.6%, 80.5%. |
| Empty history and a brake advisory from the sample API | `journeys/sample-cars.spec.ts` checks NK25 ZTI and YP17 KRI. `e2e/car-window.spec.ts` captures both an unmarked hatchback and a Fiesta with a brake marker. |
| The report opens and saves | `journeys/report-card.spec.ts` and `e2e/report-card-chat.spec.ts` check downloads. Inspect the two saved sample pictures alongside the window. |

## Review

The report now carries the same dashed ring and explanation as the car window when a part is hidden. The test for BD18 KMI checks that the hidden brake hose and visible tyre have different rings and the PDF includes the explanation. The drawing test checks that a dashed ring never carries over to the next visible part.

The [creator asks for credit](https://vinish.dev/free-3d-models/realistic-cars) and a note about changes. The owner chose where it goes on 29 December 2026: "Credits window (Recommended)", a window in the chat with the full credits, built in its own change. The page shows no credit beside the cars. The saved report card leaves our site, so its last line says "Car picture: vinish.dev, CC BY 4.0", in the PNG and in the PDF. The owner chose the short line on 29 December 2026: "do we need to change it just normal shor credit". The licence allows [any reasonable manner](https://creativecommons.org/licenses/by/4.0/legalcode.en#s3a2) (section 3(a)(2)), and the Credits window lists what we changed. The van has no such line, because nothing in it comes from vinish.dev. `ShortReportCard.test.tsx` checks both files, and `journeys/report-card.spec.ts` checks a real download.

## Repairs after the review

- **Six general shapes:** made again with [`render-cars.mjs`](../../../frontend/scripts/render-cars.mjs), which keeps the scene in the repository. The hatchback has no white slivers round its wheels. The SUV has no grey strip above its roof and no speck or dent in its front bumper. The van has no torn patch over its front wheel, a smooth roof edge and a plain front door handle. At first these changes were in the picture only. Since #463 they are in the [3D models](2026-12-30-car-model-faults.md) too.
- **Five illustrations:** repaired by hand, with no image generator. The front tyre of the Peugeot 3008 is round again. The marks on the wheel caps of the Golf, Corsa, Countryman, C-HR and 3008 are plain.
- **Exhaust and far rear wheel:** each picture has its own points for them. On the six general shapes they come from the 3D model. On the 15 illustrations they are an estimate: the same distance from the rear wheel on every car. All are out of sight, so their markers are dashed.
- **No sage green car is left on the site:** the example on the home page comes from the new Fiesta, and the small car on the Pricing and Privacy pictures is light blue. The picture at the top of the README changed too. Old mock-ups keep their colours, because they show what was approved at the time.
