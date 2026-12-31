# Speed, accessibility and Firefox 3D check

Checked on 31 December 2026 against a fresh production build served by Next.js 16.5.3 standalone (`http://127.0.0.1:7400`) backed by the local Kerbscope API in Testing mode (`http://127.0.0.1:7401`, made-up sample cars only, no paid AI calls). No code or words were changed.

## Test settings

- **Lighthouse:** run from outside the project (`npx --yes lighthouse`, not added to `package.json`), Google Chrome headless, default mobile throttling preset, 3 runs per page, median score reported below.
- **Accessibility and responsive layout:** Playwright Chromium with `@axe-core/playwright` (WCAG 2.0 A/AA, 2.1 A/AA, 2.2 AA), 5 widths (`320`, `390`, `768`, `1024`, `1440` px), light and dark colour schemes, keyboard-only Tab and Escape navigation, `prefers-reduced-motion: reduce`, and 200% root text size (`html { font-size: 200% }`) at `320`, `390` and `1280` px.
- **Firefox (#421):** Playwright Firefox in `mcr.microsoft.com/playwright:v1.66.1-noble` (Linux), tested both with software WebGL2 (`xvfb-run` with `LIBGL_ALWAYS_SOFTWARE=1`) and with WebGL unavailable (fallback check). The physical phone and screen reader checks in #421 still need a person.

## Lighthouse scores (median of 3 runs, mobile)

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

## Accessibility, viewports, keyboard and reduced motion

- **WCAG automated checks (`axe-core`):** 0 violations across all 9 pages (light and dark, mobile and desktop) and all tested chat cards (`CarResult`, `SimilarCard`, `RecallCard`, `CarDetails` modal, `QuoteCard`, `RightsCard`).
- **Horizontal overflow at 100% text size:** 0 overflows across all 9 pages at `320`, `390`, `768`, `1024` and `1440` px in light and dark themes, and 0 overflows on the tested chat cards.
- **Keyboard navigation and reduced motion:** Tab order reaches visible controls cleanly on `/` and `/guides`; `Escape` closes the `CarDetails` modal cleanly; `prefers-reduced-motion: reduce` produced no errors.
- **200% text size on 320 px narrow phone:** 2 guides overflow sideways (opened as #632). Note that the finance card (#551) and the home question box at very large text (#572) are already being changed and were not re-reported.

## Firefox 3D car and four part comparisons (#421)

- **3D car (`Car3dView`):** Tested in Firefox with WebGL2 on `YP17 KRI` (silver hatchback) and `BD18 KMI` (blue hatchback). The 3D model, `Turn left` / `Turn right` controls, pin selection, amber brake disc highlight, and dashed hidden-pin markers all rendered cleanly with 0 page errors.
- **Four part comparisons (`PartComparison`):** Opened "See what this looks like" in Firefox WebGL2 for all four parts:
  1. Brake disc wear (`Good disc` / `Worn disc`): rendered cleanly at `974 x 369`, 0 page errors.
  2. Suspension bushes (`Good bush` / `Worn bush`): rendered cleanly at `974 x 369`, 0 page errors.
  3. Tyre tread wear (`Good tyre` / `Worn tyre`): rendered cleanly at `974 x 369`, 0 page errors.
  4. Coil springs (`Good spring` / `Broken spring`): rendered cleanly at `974 x 369`, 0 page errors.
- **WebGL unavailable fallback:** When WebGL is disabled in Firefox, `Car3dView` falls back cleanly to the 2D picture with 0 page errors and shows "The 3D view could not open, so this is the picture.", but the button below still says "Show the picture" (opened as #633).

## Pictures

![Garage bill guide at 320 px with 200% text size showing table overflow](images/guide-garage-bill-320-zoom200.png)

![3D car rendered in Firefox WebGL2 for sample car YP17 KRI](images/firefox-3d-car.png)

![Firefox WebGL unavailable fallback still showing a Show the picture button](images/firefox-3d-fallback.png)

## Issues opened

- #632: Two guides overflow sideways at 200% text size on a 320 px phone (`/guides/is-my-garage-bill-right` and `/guides/can-i-return-a-faulty-car`).
- #633: Fallback from 3D car view still shows a "Show the picture" button when WebGL cannot open.
