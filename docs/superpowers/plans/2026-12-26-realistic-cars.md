# Realistic saloon, SUV and coupe (#301)

The owner picked Sport Sedan, Luxury SUV and Grand Tourer from six previews. Use the hatchback as the reference. Keep the picture first and draw the van and estate as before.

1. Extend the tests for real files before building. Measure the wheels, glass and body, and check steering, blank plates, credit, paint and the size limit. Test correct and missing locations, nearby parts, gas readings and missing geometry.
2. Prepare the three licensed files with a local script. Use the simplifier shipped in Three.js. Keep the glass for the windscreen separate. Store model details together and remove the three drawings.
3. Check one download per chosen shape, a failed file, retry and switching cars in the case file browser tests. Use YP17KRI in journeys/sample-cars.spec.ts to change the shape with the sample API.
4. Compare screenshots before and after in both themes on phone, tablet and desktop. Turn each car, inspect the pins, reopen on a phone viewport and measure the transfers. Update the credits, product direction and handover. Run make check, then get an independent review before pushing.

## Docs checked

- [Models and terms](https://vinish.dev/free-3d-models/realistic-cars) and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [glTF binary format](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html), [smaller coordinates](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_mesh_quantization/README.md) and [Meshoptimizer 1.1](https://github.com/zeux/meshoptimizer/blob/v1.1/js/README.md)
- [Three.js GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), [React Three Fiber 9.8.2 loader cache](https://github.com/pmndrs/react-three-fiber/blob/v9.8.2/docs/API/hooks.mdx) and the installed Next.js 16.5.3 lazy loading guide

## SUV revision

The owner asked for a shorter crossover after seeing the first build. Use the [UK Qashqai dimensions](https://www.nissan.co.uk/vehicles/new/qashqai/dimensions.html) as a reference for length, height and wheelbase. Reshape the licensed SUV and measure the parts again. After the first revision the owner asked for a more realistic Kia or Toyota style. Change the front and back, roof and wheel arches, keeping a general shape. Test the rear slope, axle positions and pin locations against the finished file.

After comparing the profiles, the owner asked for sculpted doors, smaller rear side windows and a rounded roof and boot like the [Toyota C-HR](https://www.toyota.co.uk/content/dam/toyota/nmsc/united-kingdom/brochure-downloads/Toyota-C-HR-Brochure-February-2024.pdf). Check the rear glass pin against each file. Check the grille for matching light on each side and that the bumpers stay in view through a turn at 600 × 400 pixels.

## Replacement search

The owner rejected the rounded SUV. The measurements and screenshots below cover that prototype. Keep it off the live site. Compare the next candidates in their original form before any changes.

All three sources below list [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The following observations come from inspecting the downloaded files and rendering them from five angles. No alternative has been added to the viewer.

| Source | Fit for the viewer |
| --- | --- |
| A. [Tevy Mid-Size SUV](https://tevy.dev/models/suv) | Separate wheels, brake discs, callipers, windscreen and steering wheel. The roof is long and the rear is upright. The file is left-hand drive and uses compressed geometry and textures. |
| B. [Mint Compact SUV](https://mint.gg/free-3d-models/compact-suv) | Compact profile. One mesh with four detachable wheels. No separate brake or steering parts. Uneven headlamps and a mark on the bonnet. |
| C. [Mint Silver Crossover](https://mint.gg/free-3d-models/silver-crossover-suv) | Longer side glass. A single mesh and material, a badge-like grille detail and indistinct rear lights. |

### Checking parts against B

The owner chose B as the shape reference. To check what can come apart, group triangles that share vertex positions in the original Mint file. Rendering each group separately shows a body and four wheels. There is no independent brake disc. On A, the front left disc and calliper can each be shown alone. The original [Luxury SUV](https://models.vinish.dev/realistic-cars/luxury-suv.glb) also has a front left wheel with separately selectable tyre and disc.

The standalone preview keeps B’s body and replaces all four wheels. Scale the Luxury SUV wheel assemblies to B’s tyre diameter and move the pads and callipers with their matching discs. A clearance check against the body triangles found room at all four arches with the wheels straight. The preview lets the owner compare the models at the same angle and hide the front left wheel to see its brake. The owner chose to keep these wheels and brakes.

The standalone lighting preview adds separate lamp housings and lenses, grille trim and tinted window surfaces over B’s original body. After comparing the previous paint, lighter blue and silver, the owner chose the preview’s lighter blue (`#679bc0`). The first version used opaque, reflective windows.

The owner requested another preview. Keep both versions in lighter blue for comparison. The revised headlights use three recessed units per side. The windows combine reflections with a separate view of the adapted Luxury SUV cabin, including right-hand steering. A second render adds work for the device. Measure performance and file size before using this approach in the viewer. The standalone preview omits MOT pins and UK plates. The owner accepted the revised headlights and windows.

The standalone bodywork comparison keeps the approved parts and lighter blue paint in both views. The smoothed version changes the door and bonnet surfaces, replaces the distorted handles, defines the panel gaps and evens out the lower bumper colours. A geometry check found clearance at all four tyres with the wheels straight. Review the bodywork before integrating the replacement SUV.

| Other source | Result |
| --- | --- |
| [Miami Everyday Traffic](https://willitblender.dev/assets/27ca406a-2af4-41b8-bfdd-f48db4186a80) | The compact SUV has separate wheels, lights and glass. The roof looks squarer than B’s. No individually named brake discs in the file. |
| [3Dassets vehicle fleet](https://3dassets.dev/packs/car-park-and-road-vehicle-fleet) and [showroom crossover](https://3dassets.dev/assets/road-car-showroom-lineup-compact-crossover-2cce77af) | The fleet’s compact crossover has separate doors, bonnet, steering and wheels. The five renders look too angular beside B. |
| [MMC Generic Small SUV Car by MMC Works](https://sketchfab.com/3d-models/mmc-generic-small-suv-car-5db696c6ed5d4bdc87905c1040fa072a) | The public preview shows a more upright boot and basic axles. Download requires sign-in. Separate brakes are unverified. |

## Measurements

The file sizes come from the prepared files. The download column counts the compressed model alone in Chromium on a local production build. It excludes the viewer code. The first triangle count adds each mesh once. The second counts every use, including repeated wheels.

| Shape | File (bytes) | Download (bytes) | Triangles stored | Triangles on the car |
| --- | ---: | ---: | ---: | ---: |
| Saloon | 939,936 | 513,931 | 48,121 | 63,784 |
| SUV | 1,009,488 | 585,274 | 52,329 | 63,108 |
| Coupe | 930,644 | 489,571 | 46,816 | 56,961 |

## Before and after

[Phone](../../assets/301/301-phone.png), [tablet](../../assets/301/301-tablet.png) and [desktop](../../assets/301/301-desktop.png) show the same made-up MOT item in light and dark themes. The browser used Chromium with reduced motion and viewports of 390 × 844, 820 × 1120 and 1440 × 1000 pixels.

The pictures show the modified Sport Sedan, Luxury SUV and Grand Tourer by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [file credits](../../../frontend/src/assets/vehicles/3d/LICENCE.md) list the changes.
