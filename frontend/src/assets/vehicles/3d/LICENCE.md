# hatchback.glb

"Hot Hatchback" by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It is an original design, not a real make or model.

**Changes we made:** replaced the textures with plain colours; removed the dashboard screens, seat belts and other parts nobody can see; made the number plates blank (white in front, yellow behind); made the windscreen and a strip on the nose parts of their own; and used fewer triangles to make the file smaller. In the page we also mirror it to make it right-hand drive, and change the paint colour.

# Saloon, SUV and coupe

These original designs are by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The links below open the original files.

| File       | Original                                                                  |
| ---------- | ------------------------------------------------------------------------- |
| saloon.glb | [Sport Sedan](https://models.vinish.dev/realistic-cars/sport-sedan.glb)   |
| suv.glb    | [Luxury SUV](https://models.vinish.dev/realistic-cars/luxury-suv.glb)     |
| coupe.glb  | [Grand Tourer](https://models.vinish.dev/realistic-cars/grand-tourer.glb) |

**Changes to all three:** We replaced textures with plain colours and gave the wheel spokes the hatchback's silver finish. We removed the dashboard screens, seat belts and hidden detail. We separated the windscreen and left both number plates blank, white at the front and yellow at the rear. We reduced the triangle count and used smaller numbers for the coordinates and surface directions. The viewer mirrors the car for right-hand drive and changes the paint and brake calliper colours.

**SUV:** We shortened the body and wheelbase, lowered the bonnet and curved the roof down towards a more sloping rear window. We sculpted the doors and rear panels, reduced the rear side windows, moved the windscreen forward, changed the roof and mirror finish, and added wheel arch trim, grille details, running lights and a rear light strip. The [Nissan UK Qashqai dimensions](https://www.nissan.co.uk/vehicles/new/qashqai/dimensions.html) guided the proportions. The 3D car remains a general crossover based on Luxury SUV.

## Make the three files again

Read the licence on the [source page](https://vinish.dev/free-3d-models/realistic-cars) before downloading. Save the three original files above in one folder with their original names. Keep that folder outside the repository.

From `frontend`, with the locked dependencies installed, run the following commands. Replace `/path/to/originals` with that folder. The script checks each original against its recorded SHA-256 hash before processing it. It uses the [simplifier](https://github.com/zeux/meshoptimizer/blob/v1.1/js/README.md) included in Three.js and writes [quantised glTF](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_mesh_quantization/README.md). The browser needs no extra decoder.

```sh
node scripts/prepare-cars.mjs /path/to/originals
pnpm test src/components/car3d
```
