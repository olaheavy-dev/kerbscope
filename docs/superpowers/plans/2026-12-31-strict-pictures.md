# Strict picture tests (#447)

## Measured in the Linux image (Playwright 1.66.1, 31 December 2026)

934 tests passed and 50 were skipped in the first run. Each later run compared the picture tests with its pictures.

| Comparison | Colour threshold | Result |
| --- | --- | --- |
| x86_64 against arm64 | 0.2 (Playwright's default) | 0 pixels differ |
| Two runs on arm64 | 0 (every change of colour counts) | 3 pictures differ: 2, 24 and 100 pixels |
| Home page with "Show me around" hidden | 0.2 | 418 pixels differ, in light, dark and on a phone |

So the allowance is `maxDiffPixels: 100`, with the default threshold. It is set once, in `playwright.config.ts`. No test
may set a share of a picture or a larger number (`pictures.test.ts`). The car part icons keep their own 0.

## Changes

1. `playwright.config.ts` holds the allowance. Every `maxDiffPixelRatio` is gone.
2. `make screenshots-frontend` passes `--update-snapshots=all`, so it writes every picture that differs at all.
3. `e2e/whole-window.ts` makes the window as tall as the page, so that the bars that stay on the screen lie across
   nothing. It is used for the report cards, the card of two cars, the answers, the rating and the pictures of
   `/#quote` and `/#rights`.

## Pictures remade

Only the pictures that the strict comparison refused (41).

- A bar lay across them (24): report cards of the red, white and black car (light, dark); card of two cars; rating;
  long answer; short answer; `/#quote`; `/#rights`.
- Text had moved by one pixel (10): the finance windows PCP, changed, halfway reached, missed payments and no car price
  (light, dark).
- The footer or header had gained the Guides link (6): page not found and "We could not show this page".
- The page behind the car window had changed (1): car window, light.

## Checks

The picture tests on arm64 and on x86_64, the unit tests, `make check-fast`.
