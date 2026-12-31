# Narrow guides with larger text (#632)

1. Measure both guides at 320 pixels with double size text. Check the drawing labels as well as the page width. A single letter can fit even when the word breaks.
2. Use the space in the card to decide when to stack icons, labels and amounts. Keep the words, numbers and wide layout.
3. Run the width test at 320, 340, 360 and 390 pixels in Chromium and WebKit. Check the usual page pictures and the two journeys from guide to chat.

## What changed

The browser test failed before the change. “New front brake discs” took 18 lines at 320 pixels. Both pages now fit the 320 pixel window. These pictures use Chromium with the root font size set to 200%.

| Before | After |
| --- | --- |
| ![Brake disc label squeezed between two icons](../../reviews/guide-layout/quote-before.png) | ![Brake disc label on its own lines](../../reviews/guide-layout/quote-after.png) |
| ![Amounts run outside the card](../../reviews/guide-layout/bill-before.png) | ![Amounts below the labels](../../reviews/guide-layout/bill-after.png) |
| ![Days split into fragments beside the branch line](../../reviews/guide-layout/rights-before.png) | ![The stages have the full width](../../reviews/guide-layout/rights-after.png) |
