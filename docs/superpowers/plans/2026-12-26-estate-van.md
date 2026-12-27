# Estate and van for [#304](https://github.com/olaheavy-dev/kerbscope/issues/304)

Use [estate A](../../assets/304/estate-a.png) with the revised roof, side glass and tailgate and [Mint’s van](../../assets/304/tail.png) with the approved Tevy parts and panel, bumper, grille and lamp changes. Both designs are ready together.

1. Extend the file and viewer tests to both shapes. Check the wheel centres, steering side, plates, camera limits and real parts. A missing part keeps its pin and lights up nothing.
2. Reproduce the previews as small, self-contained model files. Record the inputs, changes and credits. Measure the finished vehicles.
3. Use the file viewer for all six shapes and delete the two remaining drawings. Check the credits, loading on demand, failure, switching shape and retry in the browser.
4. Capture the case file on phone, tablet and desktop in both themes. Inspect the pins from different angles, repeat opening and closing, run the project checks and get an independent review.

## Docs checked

[Three.js GLTFLoader](https://threejs.org/docs/#GLTFLoader), [quantised coordinates](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_mesh_quantization/README.md), [Sport Sedan](https://vinish.dev/free-3d-models/realistic-cars), [Mint](https://mint.gg/free-3d-models/white-delivery-van) and [Tevy](https://tevy.dev/models/delivery-van).

## Whole journey

In `frontend/journeys/sample-cars.spec.ts`, “a buyer can inspect the sample van’s rear tyre and switch to an estate” opens WN16VDI against the API’s made-up data. Check that the same offside rear tyre item stays available when the buyer switches shape.

## Measurements

The preparation script reports the file size and triangles drawn. The stored count adds each mesh once. The estate uses one wheel mesh four times. The download is the compressed file alone, measured in Chromium on a local production build.

| Shape | File (bytes) | Download (bytes) | Triangles stored | Triangles drawn |
| --- | ---: | ---: | ---: | ---: |
| Estate | 1,033,308 | 565,328 | 53,898 | 69,561 |
| Van | 950,292 | 539,448 | 60,984 | 60,984 |

## Before and after

The [phone](../../assets/304/304-phone.png), [tablet](../../assets/304/304-tablet.png) and [desktop](../../assets/304/304-desktop.png) comparisons use Chromium with reduced motion at 390 × 844, 820 × 1120 and 1440 × 1000 pixels. Both themes use the same made-up MOT item. [Eight angles](../../assets/304/304-angles.png) follow the nearside front disc through a turn. At phone width, each model reopened five times.

The pictures show our modified Sport Sedan by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and our modified [Mint](https://mint.gg/free-3d-models/white-delivery-van) and [Tevy](https://tevy.dev/models/delivery-van) van under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). See the [file credits and changes](../../../frontend/src/assets/vehicles/3d/LICENCE.md).
