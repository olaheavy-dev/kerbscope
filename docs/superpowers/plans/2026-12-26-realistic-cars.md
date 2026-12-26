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

## Before and after

[Phone](../../assets/301/301-phone.png), [tablet](../../assets/301/301-tablet.png) and [desktop](../../assets/301/301-desktop.png) show the same made-up MOT item in light and dark themes. The browser used Chromium with reduced motion and viewports of 390 × 844, 820 × 1120 and 1440 × 1000 pixels.

The pictures show the modified Sport Sedan, Luxury SUV and Grand Tourer by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [file credits](../../../frontend/src/assets/vehicles/3d/LICENCE.md) list the changes.
