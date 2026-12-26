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
| B. [Mint Compact SUV](https://mint.gg/free-3d-models/compact-suv) | Compact profile. A single mesh and material with no separate brake or steering parts. Uneven headlamps and a mark on the bonnet. |
| C. [Mint Silver Crossover](https://mint.gg/free-3d-models/silver-crossover-suv) | Longer side glass. A single mesh and material, a badge-like grille detail and indistinct rear lights. |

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
