# The picture after a 3D failure (#633)

The device without WebGL, missing model and missing code tests all found one “Show the picture” button while the picture was already visible. The button belongs to the car window, outside the 3D view that shows the fallback.

1. Check the button in all three failure cases in `frontend/e2e/car-window.spec.ts`.
2. Hide the switch while the fallback picture is mounted. If the switch has keyboard focus, move focus to the car section, which stays when a failed script replaces the picture. Keep the pins and retry action available.
3. Check that a successful retry brings the switch back. Check the normal picture and 3D views in `frontend/journeys/car-card.spec.ts` with the sample Fiesta YP17 KRI.

Both pictures use the same sample in Chromium with WebGL unavailable.

| Before | After |
| --- | --- |
| ![A button offers the picture already shown](../../reviews/car-fallback/fallback-before.png) | ![Focus on the car section and no redundant button](../../reviews/car-fallback/fallback-after.png) |
