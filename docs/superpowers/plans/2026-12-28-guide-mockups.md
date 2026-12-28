# Guide page mock-ups (issue #352)

**Date:** 28 December 2026
**Branch:** `docs/guide-mockups`
**Issue:** [#352](https://github.com/olaheavy-dev/kerbscope/issues/352) (under Epic [#350](https://github.com/olaheavy-dev/kerbscope/issues/350), for Epic [#297](https://github.com/olaheavy-dev/kerbscope/issues/297))

## Goal

Give the owner two visual directions for the shared guide page template (using `#292`, what each MOT result means, as draft copy) and the guides list page (with 5 guides and with 1 guide), so the owner can choose one before `#292` to `#296` are built. No app code changes in this branch.

## What we will build

All design files go in `docs/design-review/2026-review/guides/`:

1. `direction-a.html` (Editorial Handbook with Quick Contents Rail): interactive switcher for the Guide page (`#292`), List page (5 guides), and List page (1 guide). Uses a `68ch` reading column with a sticky desktop contents rail, distinct geometric shapes and words for all four MOT defect levels (Octagon for Dangerous, Triangle for Major, Diamond for Minor, Circle for Advisory), a flat-colour SVG diagram, quiet per-fact GOV.UK source links with checked date, and one chat CTA button at the end.
2. `direction-b.html` (Single-Column Focused Reader): interactive switcher for the same three views in a pure single-column `780 px` reader with a 4-row comparison table under the short answer, section-level source bars, and a vertical list layout.
3. Screenshots at `360`, `768`, and `1440 px` in light and dark mode for both directions covering both the guide page and the list page.
4. `NOTES.md`: rival check (GOV.UK, RAC, Auto Trader, and Car-Report, checked 28 December 2026), five-second test, comparison with today, build cost, verification results (including `200%` text scaling and phone above-the-fold check), and a clear recommendation.

## Facts and sources

All MOT defect facts come from `backend/data/rag-seed/mot-manual/dvsa-mot-defects.md` and official GOV.UK pages (`gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles` and `gov.uk/getting-an-mot/after-the-test`), checked 28 December 2026, with Open Government Licence v3.0 attribution.

## Checks

- Above the fold on a `360 px` phone: title and short answer visible without scrolling.
- Four fault levels differ by word and shape, not only by colour.
- Strict heading hierarchy (`h1` -> `h2` -> `h3`), readable line length, and `200%` text zoom verified with zero horizontal overflow.
- Playwright + `axe-core` WCAG 2.2 AA verified across `360`, `768`, and `1440 px` in light and dark mode, with `>= 44 px` tap targets.
- `make check-fast` before pushing.
