# Speed, accessibility and Firefox 3D check

The first review on 31 December 2026 used a production build at `dc755def`, Next.js 16.5.3 standalone and the local API in Testing mode. The car result check below used `31f4c0ff` the same day. Both used made-up sample cars and no paid AI calls.

## First review settings

- **Lighthouse:** run from outside the project (`npx --yes lighthouse`, not added to `package.json`), Google Chrome headless, default mobile throttling preset, 3 runs per page, median score reported below.
- **Accessibility and responsive layout:** Playwright Chromium with `@axe-core/playwright` (WCAG 2.0 A/AA, 2.1 A/AA, 2.2 AA), 5 widths (`320`, `390`, `768`, `1024`, `1440` px), light and dark colour schemes, keyboard-only Tab and Escape navigation, `prefers-reduced-motion: reduce`, and 200% root text size (`html { font-size: 200% }`) at `320`, `390` and `1280` px.
- **Firefox (#421):** Playwright Firefox in `mcr.microsoft.com/playwright:v1.66.1-noble` (Linux), tested both with software WebGL2 (`xvfb-run` with `LIBGL_ALWAYS_SOFTWARE=1`) and with WebGL unavailable (fallback check). The physical phone and screen reader checks in #421 still need a person.

## First review Lighthouse scores (median of 3 runs, mobile)

| Page | Performance | Accessibility | Best Practices | SEO | LCP (ms) | CLS | TBT (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Home (`/`) | 97 | 100 | 100 | 100 | 2333 | 0.08 | 13 |
| About (`/about`) | 100 | 100 | 100 | 63* | 1429 | 0 | 7 |
| Privacy (`/privacy`) | 100 | 100 | 100 | 63* | 1279 | 0 | 6 |
| Guides index (`/guides`) | 100 | 100 | 100 | 100 | 904 | 0 | 6 |
| Guide: What each MOT result means | 100 | 100 | 100 | 100 | 904 | 0 | 7 |
| Guide: How to read a used car's MOT history | 100 | 100 | 100 | 100 | 904 | 0 | 10 |
| Guide: What to check when you view a used car | 100 | 100 | 100 | 100 | 904 | 0 | 7 |
| Guide: Can I return a faulty car? | 100 | 100 | 100 | 100 | 904 | 0 | 7 |
| Guide: Is my garage bill right? | 100 | 100 | 100 | 100 | 904 | 0 | 5 |

\* `/about` and `/privacy` intentionally set `robots: { index: false }` until launch (#199, #201), which accounts for the 63 SEO score.

## Checking a car in the chat

The car opens inside the chat. A home page load alone misses it. On `31f4c0ff` I ran three [Lighthouse user flows](https://github.com/GoogleChrome/lighthouse/blob/main/docs/user-flows.md) with Lighthouse 13.9.1, Puppeteer Core 26.3.0 and a fresh headless Chrome 159 profile each time. The tools ran outside the project.

1. Measure the home page load. Wait for the sample notice and enter YP17 KRI.
2. Start a timespan before pressing “Check”. Wait for the Fiesta brake disc item, the “View details” button and the network to settle. End the timespan.
3. Take a Lighthouse snapshot of the result. Choose “View details”, wait for the window to open and the network to settle, and take a second snapshot.

| Measure | Run 1 | Run 2 | Run 3 | Median |
| --- | ---: | ---: | ---: | ---: |
| Home load performance out of 100 | 94 | 95 | 95 | 95 |
| Home largest contentful paint (ms) | 2928 | 2704 | 2704 | 2704 |
| Check to result performance out of 100 | 98 | 98 | 98 | 98 |
| Interaction to next paint (ms) | 130 | 29 | 28 | 29 |
| Total blocking time during the check (ms) | 0 | 0 | 0 | 0 |
| Layout shift during the check | 0.075 | 0.075 | 0.075 | 0.075 |
| Result accessibility out of 100 | 100 | 100 | 100 | 100 |
| Details accessibility out of 100 | 100 | 100 | 100 | 100 |

The interaction measure is the delay until the next paint. It does not time the whole lookup. The snapshots check the screen as it stands. Only the timespan measures performance during the check. Lighthouse flagged image delivery on the home page and during the check. These local results cannot predict live provider times or replace a person using a phone or a screen reader.

On the same build all 24 checks in `frontend/e2e/pages.spec.ts` passed without retries in light and dark Chromium. They cover the nine pages above, the quote and rights links and a missing page in each theme. The six checks in `info-pages.spec.ts` also passed.

## First review of accessibility, viewports, keyboard and reduced motion

- **WCAG automated checks (`axe-core`):** 0 violations across all 9 pages (light and dark, mobile and desktop) and all tested chat cards (`CarResult`, `SimilarCard`, `RecallCard`, `CarDetails` modal, `QuoteCard`, `RightsCard`).
- **Horizontal overflow at 100% text size:** 0 overflows across all 9 pages at `320`, `390`, `768`, `1024` and `1440` px in light and dark themes, and 0 overflows on the tested chat cards.
- **Keyboard navigation and reduced motion:** Tab reached the visible controls on `/` and `/guides`. Escape closed the car details. Reduced motion produced no errors.
- **200% text size on 320 px narrow phone:** 2 guides overflow sideways (opened as #632). The first review left the finance card and question box to #551 and #572. Both have since closed.

## First review of the Firefox 3D car and four part comparisons (#421)

- **3D car (`Car3dView`):** Tested in Firefox with WebGL2 on `YP17 KRI` (silver hatchback) and `BD18 KMI` (blue hatchback). The 3D model, `Turn left` / `Turn right` controls, pin selection, amber brake disc highlight, and dashed hidden-pin markers all rendered cleanly with 0 page errors.
- **Four part comparisons (`PartComparison`):** Opened "See what this looks like" in Firefox WebGL2 for all four parts:
  1. Brake disc wear (`Good disc` / `Worn disc`): rendered cleanly at `974 x 369`, 0 page errors.
  2. Suspension bushes (`Good bush` / `Worn bush`): rendered cleanly at `974 x 369`, 0 page errors.
  3. Tyre tread wear (`Good tyre` / `Worn tyre`): rendered cleanly at `974 x 369`, 0 page errors.
  4. Coil springs (`Good spring` / `Broken spring`): rendered cleanly at `974 x 369`, 0 page errors.
- **WebGL unavailable fallback:** When WebGL is disabled in Firefox, `Car3dView` falls back cleanly to the 2D picture with 0 page errors and shows "The 3D view could not open, so this is the picture.", but the button below then said "Show the picture" (opened as #633).

## Pictures

![Garage bill guide at 320 px with 200% text size showing table overflow](images/guide-garage-bill-320-zoom200.png)

![3D car rendered in Firefox WebGL2 for sample car YP17 KRI](images/firefox-3d-car.png)

![Firefox WebGL unavailable fallback still showing a Show the picture button](images/firefox-3d-fallback.png)

## Follow-up on the original pictures

The pictures above record the original failures. #639 fixed the guide layout and #641 fixed the redundant switch. Both fixes are in `31f4c0ff`. The Firefox results above describe the first review only.

## Issues opened

- #632: Two guides overflow sideways at 200% text size on a 320 px phone (`/guides/is-my-garage-bill-right` and `/guides/can-i-return-a-faulty-car`).
- #633: Fallback from 3D car view still shows a "Show the picture" button when WebGL cannot open.
