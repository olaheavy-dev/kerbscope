# Catch a colour change on one icon (#389)

1. In the pinned Linux browser, measure repeated pictures of the car part icons, then change the colour of one icon for a trial.
2. Check whether the current allowance hides the change. Compare a fixed pixel limit on the same pictures.
3. Restore the original colours and leave the approved pictures alone. Check light, dark and phone pictures before proposing a change.

## Trial on 29 December 2026

In the pinned Linux browser, all three approved sheets measured 412 by 936 pixels. The old ratio of 0.001 allowed 385 differing pixels. I set the first SVG to red in the test. The old check passed but a zero pixel allowance failed with 59 differing pixels in light and mobile, and 70 in dark. Two unmodified comparisons per view and the restored test passed. The [Playwright colour threshold](https://playwright.dev/docs/api/class-pageassertions#page-assertions-to-have-screenshot-1) still applies to each pixel.

Keep this change to the sheet of icons. The full pages also contain pictures and blur. They need their own measurements on both processor types before their allowance changes.
