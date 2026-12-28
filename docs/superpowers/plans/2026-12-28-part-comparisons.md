# Compare a good part with a damaged one (#303)

The owner approved the brake discs, tyres, coil springs and suspension bushes with their wording. Keep the car location and the comparison separate. An example cannot tell us the condition of this particular car.

1. Test the original MOT words in `partWords.test.ts`. Share part names with the car. Show a comparison only when both the part and damage fit. Include real anonymised phrases, empty input, neighbouring parts, ambiguous wording, a lower grade and an item fixed during the test.
2. Use the existing details window. Keep the example label above the scrolling area. Give both sides a description and retain the explanation, seller question and a retry after graphics failure.
3. Draw the approved parts from our own shapes in one canvas. Download the renderer and selected part on request. Link the rotation and zoom, with no automatic movement. Release the canvas resources on close.
4. In `home-workspace.spec.ts`, open the four examples, turn and zoom, check the label, keyboard, reduced motion, fallback and focus. In `car-card.spec.ts`, “a buyer can compare brake discs from the MOT answer” uses the made-up YP17 KRI. Check sizes and screenshots on a production build.

## Docs checked

- DVSA inspection manual [1.1.14, brake discs](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/1-brakes#section-1-1-14) and [5.2.3, 5.3.1 and 5.3.4, tyres, springs and bushes](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/5-axles-wheels-tyres-and-suspension). Use the grade given by the record. No inference from the image.
- [Disc operation](https://www.akebono-brake.com/english/product_technology/product/automotive/disc/), [wear lip](https://www.ferodo.com/support/light-vehicles/technical-tips/Brake-Noise.html), [wear bars](https://www.michelin.co.uk/auto/advice/tyre-basics/tyre-tread-depth), [water clearance](https://www.continental-tyres.co.uk/tyre-knowledge/tyre-inspection-guide/), [coil springs](https://kyb-europe.com/safety/) and [rubber bushes](https://www.delphiautoparts.com/en-gb/mom/how-to/article/understanding-suspension-bushes).
- [On-demand imports](https://nextjs.org/docs/app/guides/lazy-loading), [React effect cleanup](https://react.dev/reference/react/useEffect), [Three.js geometry](https://threejs.org/docs/#api/en/core/BufferGeometry) and [releasing resources](https://threejs.org/manual/en/how-to-dispose-of-objects.html).

## What opens from an answer

| View | Phone, light | Desktop, dark |
| --- | --- | --- |
| Before | [Answer](../../assets/303/before-390.png) | [Answer](../../assets/303/before-1440.png) |
| After | [Answer](../../assets/303/after-390.png) | [Answer](../../assets/303/after-1440.png) |
| Brake discs | [Phone](../../assets/303/disc-390.png) | [Desktop](../../assets/303/disc-1440.png) |
| Tyres | [Phone](../../assets/303/tyre-390.png) | [Desktop](../../assets/303/tyre-1440.png) |
| Springs | [Phone](../../assets/303/spring-390.png) | [Desktop](../../assets/303/spring-1440.png) |
| Bushes | [Phone](../../assets/303/bush-390.png) | [Desktop](../../assets/303/bush-1440.png) |

Chromium, production build, cold chat, reduced motion. Read the new scripts’ encoded body sizes in the resource timing entries after pressing the button. The shared drawing code and Three.js took 187,943 bytes. The extra script was 1,944 bytes for the discs, 3,084 for the tyres, 2,542 for the springs or 2,484 for the bushes. Each part makes both models. The fallback pictures are stills from our own canvas and load only on failure.
