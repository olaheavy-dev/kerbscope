# Strict picture tests (#447)

## Measured in the Linux image (Playwright 1.66.1, 31 December 2026)

The picture tests ran against fresh pictures made on arm64, with no pixel allowed to differ.

| Comparison | Colour threshold | Result |
| --- | --- | --- |
| Two runs on arm64 | 0.05 | 0 pixels differ |
| x86_64 (emulated) against arm64 | 0.05 | 0 pixels differ |
| Two runs on arm64 | 0 (every change of colour counts) | 3 pictures differ: 2, 24 and 100 pixels |
| Home page with "Show me around" hidden | 0.2 | 418 pixels differ, in light, dark and on a phone |

So the settings are `threshold: 0.05` and `maxDiffPixels: 10`, set once in `playwright.config.ts`. Playwright's own
threshold, 0.2, counts no pixel when the brand blue turns green or purple, or white turns pale blue. The smallest
icon that we measured changes 12 pixels, so it fails. A change of 10 pixels or less still passes.

`pictures.test.ts` holds this with Playwright's own comparison. No test may set a threshold, a share of a picture or a
number of pixels other than 0. No project may set its own allowance.

## Changes

1. `playwright.config.ts` holds the allowance. Every `maxDiffPixelRatio` is gone.
2. `make screenshots-frontend` passes `--update-snapshots=all`, so it writes every picture that differs at all.
3. `e2e/whole-window.ts` makes the window as tall as the page, so that the bars that stay on the screen lie across
   nothing. It is used for the report cards, the card of two cars, the answers, the rating and the pictures of
   `/#quote` and `/#rights`.

## Pictures remade

Only the pictures that a strict comparison refused (43).

- A bar lay across them (24): report cards of the red, white and black car (light, dark); card of two cars; rating;
  long answer; short answer; `/#quote`; `/#rights`.
- Text had moved by one pixel (10): the finance windows PCP, changed, halfway reached, missed payments and no car price
  (light, dark).
- The footer or header had gained the Guides link (6): page not found and "We could not show this page".
- The page behind the car window had changed (2): car window, light and dark.
- A bar lay across the bottom edge of the card (1): the rights card on a phone.

## Checks

The picture tests on arm64 and on x86_64, the unit tests, `make check-fast`.
