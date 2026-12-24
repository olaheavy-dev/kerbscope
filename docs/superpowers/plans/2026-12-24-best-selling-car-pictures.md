# Best-selling car pictures plan (issues #95 and #92)

**Goal:** Add dedicated studio X-ray illustrations for the seven missing UK top-10 best-selling used cars of 2025 (starting with the Ford Fiesta, our main sample car `YP17 KRB`), label every car picture as an illustration, fix DVLA/DVSA model matching edge cases, and recolour the yellow front plates on all 14 existing car pictures (#92).

**How:** Work on branch `feat/best-selling-car-pictures`. Generate and test the Ford Fiesta end-to-end first before generating the other six. Process images with local tools (`dwebp`, `cwebp`, `sips`, `ffmpeg`, `python3`) with zero new repository dependencies.

## Phases

1. **Ford Fiesta vertical slice (first).**
   - Generate `ford-fiesta` matching `frontend/src/assets/vehicles/models/ford-focus.webp` for angle, satin sage green-grey paint, studio lighting, and pale-blue front-wheel X-ray — with a blank white UK front plate, RHD, no badges, and pure white background.
   - Remove the white background, tight-crop, resize to 800 px wide, and save as `frontend/src/assets/vehicles/models/ford-fiesta.webp`.
   - Wire into `VEHICLE_MODEL_LIBRARY` and verify on `/cases/YP17KRB` before generating the remaining six.
2. **Remaining six best sellers.**
   - Generate, visually inspect against the checklist, remove background, resize to 800 px wide, and save as `.webp`:
     - `volkswagen-golf.webp` (2018 Volkswagen Golf Mk7.5, 5-door hatchback)
     - `bmw-3-series.webp` (2017 BMW 3 Series F30, 4-door saloon)
     - `mini-cooper.webp` (2018 MINI Cooper, 3-door hatchback)
     - `volkswagen-polo.webp` (2019 Volkswagen Polo Mk6, 5-door hatchback)
     - `vauxhall-astra.webp` (2018 Vauxhall Astra K, 5-door hatchback)
     - `nissan-qashqai.webp` (2018 Nissan Qashqai J11, 5-door SUV)
3. **Recolour yellow front plates on all 14 existing pictures (#92).**
   - Flood-fill the yellow front-left number plate pixels to studio off-white (preserving edge anti-aliasing and lighting, leaving amber indicators/reflectors untouched) across `hero-car-cutout.webp`, the 5 archetype cutouts in `frontend/src/assets/vehicles/`, and all 8 existing model cutouts in `frontend/src/assets/vehicles/models/`.
   - Visually inspect every updated image.
4. **DVLA/DVSA matching, illustration label, and tests (test-first).**
   - **Backend (`VehicleArchetypeClassifier.cs` + `VehicleArchetypeClassifierTests.cs`):** classify BMW 3 Series DVSA variant codes (`316d/i`, `318d/i`, `320d/i`, `325d/i`, `328i`, `330d/e/i`, `335d/i`, `340i`, `m340d/i`) as `saloon` (while `TOURING`/`ESTATE` still resolves to `estate` and `COUPE`/`CONVERTIBLE` to `coupe`); classify `ASTRAVAN` as `van`.
   - **Frontend (`vehicleAssets.ts` + `vehicleAssets.test.ts`):** add all 7 models to `VEHICLE_MODEL_LIBRARY` with `excludeModelTokens` to prevent cross-variant collisions (`MINI COOPER COUNTRYMAN`, `MINI COOPER CLUBMAN`, `GOLF ESTATE`, `ASTRA ESTATE`, `320D TOURING`, `FIESTA VAN`); test all 7 cars, body-shape fallbacks, non-collisions, and uncovered fallback (`HYUNDAI TUCSON`).
   - **UI (`CaseFileShowroomStage.tsx`, `VehicleShowroomStage.tsx`, `case-file.spec.ts`, `page.test.tsx`):** display a WCAG 2.2 AA accessible illustration label on every car picture on both the home and car pages, and assert it in `case-file.spec.ts`.
5. **Verification and handover.**
   - Run `make check`, capture before/after screenshots for the PR, and update `docs/planning/status.md`.

## Decisions

1. **Image generation (decided 24 December 2026):** The agent generates all 7 pictures using the built-in image generator (matching `ford-focus.webp`), starting with the Ford Fiesta for verification before the remaining six.
