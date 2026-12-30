# hatchback.glb

"Hot Hatchback" by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It is an original design, not a real make or model.

**Changes we made:** replaced the textures with plain colours; removed the dashboard screens, seat belts and other parts nobody can see; made the number plates blank (white in front, yellow behind); made the windscreen and a strip on the nose parts of their own; gave the inside of the wings a dark colour; and used fewer triangles to make the file smaller. In the page we also mirror it to make it right-hand drive, and change the paint colour.

# Saloon, SUV and coupe

The three cars use original designs by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The SUV also uses the [Compact SUV](https://mint.gg/free-3d-models/compact-suv) body by Mint under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).

| File       | Original                                                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| saloon.glb | [Sport Sedan](https://models.vinish.dev/realistic-cars/sport-sedan.glb)                                                                         |
| suv.glb    | [Compact SUV](https://mint.gg/free-3d-models/compact-suv) with parts from [Luxury SUV](https://models.vinish.dev/realistic-cars/luxury-suv.glb) |
| coupe.glb  | [Grand Tourer](https://models.vinish.dev/realistic-cars/grand-tourer.glb)                                                                       |

**Changes to all three:** We replaced textures with plain colours and gave the wheel spokes the hatchback's silver finish. We removed the dashboard screens, seat belts and hidden detail. We separated the windscreen and left both number plates blank, white at the front and yellow at the rear. We reduced the triangle count and used smaller numbers for the coordinates and surface directions. The viewer mirrors the car for right-hand drive and changes the paint and brake calliper colours.

**SUV:** We kept Mint’s body, removed its wheels and textures, smoothed the bonnet and doors and cut openings for the windows. We added glass, lights, a grille, trim, door handles and blank plates. We fitted the Luxury SUV interior, steering wheel, wheels, brakes, suspension and exhaust to the new body. Later we lowered the roof lining, smoothed a dent in the front bumper and covered the inside of the tail lamps.

## Make the three files again

Check the terms on the [vinish.dev collection](https://vinish.dev/free-3d-models/realistic-cars) and the [Mint download page](https://mint.gg/free-3d-models/compact-suv). Save the four original GLB files together outside the repository as `sport-sedan.glb`, `luxury-suv.glb`, `compact-suv.glb` and `grand-tourer.glb`.

From `frontend`, with the locked dependencies installed, run the following commands. Replace `/path/to/originals` with that folder. The script checks each original against its recorded SHA-256 hash before processing it. It uses the [simplifier](https://github.com/zeux/meshoptimizer/blob/v1.1/js/README.md) included in Three.js and writes [quantised glTF](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_mesh_quantization/README.md). The browser needs no extra decoder.

```sh
node scripts/prepare-cars.mjs /path/to/originals
pnpm test src/components/car3d
```

# Estate and van

- **estate.glb** adapts the [Sport Sedan](https://models.vinish.dev/realistic-cars/sport-sedan.glb) by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Starting with our modified saloon above, we extended the roof, added rails and replaced the rear side windows, pillars and boot with estate bodywork, a glazed tailgate, wiper and spoiler. It retains the saloon’s wheels, brakes, suspension, lights, mirrors and blank plates.
- **van.glb** combines [White Delivery Van by Mint](https://mint.gg/free-3d-models/white-delivery-van) and [High-Roof Delivery Van by Tevy](https://tevy.dev/models/delivery-van), both under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). We removed Mint’s wheels and the textures, fitted Tevy’s wheels, discs, callipers and cab without the screens, smoothed the body and cut openings for the glass. We made new windows, lamps, sliding door, grille, bumpers, rear door panels and blank plates. The front plate is white and the rear one yellow. Later we made the torn edges round the front wheels smooth, corrected how the top of the roof takes the light, and gave the front doors plain handles.

Both files use plain materials and the same compact coordinate format as the saloon. The viewer mirrors them for right-hand drive and changes the body and calliper colours.

## Make the estate and van again

Use the checked-in saloon or rebuild it above first. Check the two van source pages above and save their original GLBs outside the repository as `white-delivery-van.glb` (Mint) and `delivery-van.glb` (Tevy). From `frontend` with the locked dependencies installed, run

```sh
node scripts/prepare-estate-van.mjs /path/to/originals
pnpm test src/components/car3d
```

The script checks all three input hashes. It decodes the Tevy geometry during preparation with the decoder bundled in Three.js. Only the selected finished file goes to the browser. The script prints each file’s byte count and the triangles drawn, counting shared wheels at each position.

## Repair small faults

The checked-in hatchback, SUV and van are already repaired (#463, #471). After you make the SUV or the van again, repair it from `frontend`. The script checks that the file is the unrepaired one. It needs no download.

```sh
node scripts/repair-cars.mjs suv van
pnpm test src/components/car3d
```
