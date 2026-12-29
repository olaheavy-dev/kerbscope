# Guide Page Mock-ups (#352)

**Date:** 28 December 2026
**Status:** Owner approved **Direction A (`Editorial Handbook with Quick Contents Rail`)** on 28 December 2026
**Issue:** [#352](https://github.com/olaheavy-dev/kerbscope/issues/352) (under Epic [#350](https://github.com/olaheavy-dev/kerbscope/issues/350), for Epic [#297](https://github.com/olaheavy-dev/kerbscope/issues/297))
**Mock-ups:** [direction-a.html](direction-a.html) and [direction-b.html](direction-b.html) (interactive across the Guide page `#292`, List page with 5 guides, List page with 1 guide, and Light/Dark themes, using the approved **Direction A Spotlight Reveal Badge** logo and local `Onest` + `JetBrains Mono` fonts).

## Rivals checked (28 December 2026)

1. **GOV.UK (`gov.uk/getting-an-mot/after-the-test` and MOT inspection manual):** Authoritative and accessible, with clear Dangerous/Major/Minor/Advisory rules, but written as separate statutory reference pages without a visual shape-coded comparison or a direct link to check a specific car's history.
2. **RAC and Auto Trader MOT defect guides (`rac.co.uk`, `autotrader.co.uk`):** Friendly plain-English summaries with examples, but heavy with advert banners, promotional upsells, and no inline official source link or checked date beside each fact.
3. **Car-Report guides (`car-report.co.uk`, also noted 26 December 2026):** Six pre-purchase guides aimed at search traffic, covering buying only. Kerbscope's five guides (`#292` to `#296`) cover both before you buy and after you buy (returning a faulty car and checking a garage bill), with checked dates on every fact and no public number-plate pages.

## Pages and states covered in both directions

1. **Guide page (filled with `#292`: What each MOT result means):**
   - Draft wording grounded in `backend/data/rag-seed/mot-manual/dvsa-mot-defects.md` and the official DVSA MOT inspection manual (Appendix A and sections `1.1.14`, `6.1.1`, `8.2.2`) plus `gov.uk/getting-an-mot/after-the-test`, checked 28 December 2026.
   - Corrected on 29 December 2026 (#371): the corrosion sentence in both mock-ups and their pictures is out of date. Prescribed areas are not part of section `6.1.1`, and the manual's Dangerous test is different. Write `#292` from the seed file, not from the mock-ups.
   - Short answer right under the title, visible on a `360 px` phone without scrolling (once the review switcher bar is not present in production).
   - Four fault levels separated by **word and geometric shape**, not colour alone: `Dangerous` (Octagon, Fail: do not drive), `Major` (Triangle, Fail: repair unless old MOT is valid and car is roadworthy), `Minor` (Diamond, Pass: repair soon), `Advisory` (Circle, Pass: watch and plan).
   - Quiet official source links with checked date (`28 Dec 2026`) and Open Government Licence v3.0 footer attribution.
   - One primary button at the end (`Check a car in the chat`).
2. **Guides list page (5 guides):** All five planned guides (`#292` to `#296`) labelled by topic (`Before you buy` / `After you buy`).
3. **Guides list page (1 guide):** Shows only `#292` cleanly balanced without half-empty grid holes.

---

## Direction A: Editorial Handbook with Quick Contents Rail *(Recommended)*

- **What a driver understands in five seconds:** On a `360 px` phone, the title and **Short answer** box appear immediately above the fold, followed by the 4-tile **word and shape** diagram (`Dangerous` Octagon, `Major` Triangle, `Minor` Diamond, `Advisory` Circle). On desktop (`1440 px`), a calm `68ch` reading column sits beside a sticky **On this page** contents rail so readers can jump straight to a section or the chat check without scrolling back up.
- **Better than today:** Today Kerbscope has no guide pages and no guides index. Direction A gives all five guides (`#292` to `#296`) one calm, search-friendly template that reads like a British motoring handbook, puts the checked GOV.UK source beside each individual fact without interrupting sentences, and adapts cleanly from 1 guide to 5 guides.
- **Better than rivals:** Unlike RAC and Auto Trader, there are zero advert blocks, zero upsell clutter, and every legal or MOT fact carries a direct GOV.UK source and checked date. Unlike GOV.UK alone, it includes a shape-coded at-a-glance diagram and leads straight into checking a real car's MOT history in the chat.
- **Cost to build:** Low. Pure static Next.js routes (`/guides` and `/guides/[slug]`) using existing tokens, header, footer, and zero AI calls.

## Direction B: Single-Column Focused Reader

- **What a driver understands in five seconds:** A pure single-column `780 px` reader with the title and short answer first, followed by a 4-row comparison table (stacking cleanly on narrow/zoomed screens) and grouped source bars below each section.
- **Better than today and rivals:** Same factual accuracy, word-and-shape defect indicators, GOV.UK links, and zero-ad clarity as Direction A.
- **Trade-off compared with Direction A:** Grouping sources into one bar at the bottom of a section makes it slightly harder to trace a specific fact to its exact manual section than Direction A's per-fact card citation. On desktop (`1440 px`), longer guides (such as `#295` on returning a faulty car) benefit from Direction A's sticky contents rail so readers can jump straight to the time window that applies to them.
- **Cost to build:** Same low cost as Direction A (static Next.js pages, zero AI calls).

## Verification

- Playwright verified across `360`, `768`, and `1440 px` in light and dark mode across all three views (`guide`, `list-5`, `list-1`) for both directions:
  - `0 px` horizontal overflow at `100%` and at `200%` text scaling (`font-size: 200%`).
  - Strict heading hierarchy (`h1` -> `h2` -> `h3`) with zero skipped levels.
  - Every interactive link and button is `>= 44 px` tall.
  - `0` broken images and `0` WCAG 2.2 AA `axe-core` violations.
  - `prefers-reduced-motion: reduce` supported.
  - Note on draft wording: all text in `#292` is a draft for owner approval and will be reviewed again when `#292` is built.

## Recommendation

**Choose Direction A (`Editorial Handbook with Quick Contents Rail`).** It keeps line length comfortable (`68ch`), gives desktop readers a sticky table of contents for longer guides like buyer rights (`#295`), traces each fact cleanly to its exact GOV.UK source and date without breaking reading flow, adapts gracefully from 1 guide to 5 guides, and keeps the short answer above the fold on phones.

## Owner decision

Owner approved **Direction A (`Editorial Handbook with Quick Contents Rail`)** on 28 December 2026: `68ch` reading column with a sticky desktop contents rail, short answer above the fold on a `360 px` phone, word-and-shape defect tiles, per-fact GOV.UK citations with checked date, and a 2-column index that adapts cleanly to 1 guide. Ready for `#292` to `#296`.
