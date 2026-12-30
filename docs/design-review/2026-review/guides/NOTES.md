# Guide Page Mock-ups (#352)

**Date:** 28 December 2026
**Status:** The layout is **Direction A (`Editorial Handbook with Quick Contents Rail`)**, confirmed by the owner on 29 December 2026. The owner approved the legal and safety words on the same day
**Corrected:** 29 December 2026 ([#420](https://github.com/olaheavy-dev/kerbscope/issues/420))
**Issue:** [#352](https://github.com/olaheavy-dev/kerbscope/issues/352) (under Epic [#350](https://github.com/olaheavy-dev/kerbscope/issues/350), for Epic [#297](https://github.com/olaheavy-dev/kerbscope/issues/297))
**Build from:** [direction-a.html](direction-a.html). [direction-b.html](direction-b.html) and its pictures are history. They were not chosen, and they keep the old green, the old figures and the old facts. Do not build from them.

## Rivals checked (28 December 2026)

1. **GOV.UK (`gov.uk/getting-an-mot/after-the-test` and MOT inspection manual):** Authoritative and accessible, with clear Dangerous/Major/Minor/Advisory rules, but written as separate statutory reference pages without a visual shape-coded comparison or a direct link to check a specific car's history.
2. **RAC and Auto Trader MOT defect guides (`rac.co.uk`, `autotrader.co.uk`):** Friendly plain-English summaries with examples, but heavy with advert banners, promotional upsells, and no inline official source link or checked date beside each fact.
3. **Car-Report guides (`car-report.co.uk`, also noted 26 December 2026):** Six pre-purchase guides aimed at search traffic, covering buying only. Kerbscope's five guides (`#292` to `#296`) cover both before you buy and after you buy (returning a faulty car and checking a garage bill), with checked dates on every fact and no public number-plate pages.

## Pages and states

1. **Guide page:** `#292`, "What each MOT result means".
   - Under the title, the page says that it is for England, Scotland and Wales, with the [GOV.UK page](https://www.gov.uk/getting-an-mot) that says Northern Ireland has different rules.
   - The short answer comes first, then the four levels in two groups: fails the MOT, and passes the MOT.
   - Under the short answer, two short rows say what a fail means for driving: one for Dangerous and one for Major, each with its shape. An info button in the Major row holds the detail, and the row links to the part about driving.
   - Each level has a word and a shape, so that colour is never the only sign.
   - "Can you drive after a fail?" has three cases: a Dangerous fault, a Major fault with the old MOT still valid, and a Major fault with no valid MOT.
   - "The same part, at different levels" has four examples: brake hose, brake disc or drum, rust, and the diesel particulate filter with smoke.
   - Each part ends with a link to the exact section of its source, and the date we checked it.
   - At the end, a link "Check a car" leads to the home page, where the person types the number plate. The guide has no box for it and offers no sample cars. The owner chose this on 29 December 2026, and it replaces the box that this mock-up had first.
2. **List of five:** `#292` to `#296`, in the groups "Before you buy" and "After you buy".
3. **List of one:** one wide card, with no empty places.

The titles and short texts for `#293` to `#296` in the mock-up are examples of length. The words that a page uses are in [words](words/), one file for each of these guides that is built.

---

## Direction A: Editorial Handbook with Quick Contents Rail

A reading column of `68ch`. On a wide screen, "On this page" stays beside it. On a phone, the title and the short answer come first.

## Direction B, not chosen: Single-Column Focused Reader

- **What a driver understands in five seconds:** A pure single-column `780 px` reader with the title and short answer first, followed by a 4-row comparison table (stacking cleanly on narrow/zoomed screens) and grouped source bars below each section.
- **Better than today and rivals:** Same factual accuracy, word-and-shape defect indicators, GOV.UK links, and zero-ad clarity as Direction A.
- **Trade-off compared with Direction A:** Grouping sources into one bar at the bottom of a section makes it slightly harder to trace a specific fact to its exact manual section than Direction A's per-fact card citation. On desktop (`1440 px`), longer guides (such as `#295` on returning a faulty car) benefit from Direction A's sticky contents rail so readers can jump straight to the time window that applies to them.
- **Cost to build:** Same low cost as Direction A (static Next.js pages, zero AI calls).

## Sources, checked 29 December 2026

- [MOT inspection manual, introduction](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/introduction): part 7 for Dangerous, Major and Minor. [Part 18](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/introduction#recording-defects) for advisories.
- [Section 1.1.12](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/1-brakes#section-1-1-12): brake hoses. [Section 1.1.14](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/1-brakes#section-1-1-14): brake discs and drums.
- [Section 6.1.1](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/6-body-structure-and-attachments#section-6-1-1) and [appendix A](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/appendix-a-structural-integrity-and-corrosion#failure-criteria-within-prescribed-areas): rust.
- [Section 8.2.2](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/8-nuisance#section-8-2-2): the diesel particulate filter and smoke.
- GOV.UK: [MOT test result](https://www.gov.uk/getting-an-mot/after-the-test), [when to get an MOT](https://www.gov.uk/getting-an-mot) and [retest after a repair](https://www.gov.uk/getting-an-mot/retests).

## Verification, 29 December 2026

Playwright opened every state at 360, 768 and 1440 px, in light and dark: no sideways scroll, no broken picture, no button or field under 44 px, no page error and no `axe-core` violation. Pictures: `direction-a-guide-*`, `direction-a-list-*` (five guides) and `direction-a-list-1-*` (one guide).

## Owner decision

The owner chose **Direction A (`Editorial Handbook with Quick Contents Rail`)**, for the layout only. On 29 December 2026, asked whether they approved this layout and the layout of the finance check, the owner answered: "Yes, both (Recommended)". An earlier version of this file gave 28 December 2026, but did not record the owner's words.

**The words:** on 29 December 2026 the owner answered "Approve (Recommended)" for the words of the guide "What each MOT result means". For the other guides (#293 to #296) the owner answered "Build all four" on the same day, about the draft words. Each one that is built has its words in [words](words/). A change of any of these words needs a new answer.

**Changes to the words, later on 29 December 2026,** after a fresh review read the official pages again. The page and `direction-a.html` hold the new words, and a test compares the two.

| Place | New words | The owner's answer |
| --- | --- | --- |
| Short answer | "Dangerous: do not drive until it is repaired." and "Major: check if you can drive.", with an info button. They replace "Never drive a car with a Dangerous fault until it is repaired." | "Can't we use icons like warning or danger colored yellow and red in addition to the info tool tip" |
| Rust | "a rust hole, or metal that is not firm when pressed," (appendix A) | "Correct it (Recommended)" |
| Examples | "The manual guides the tester's choice of level." (introduction, part 18) | "Tester's choice (Recommended)" |
| Brake hose, Dangerous | "or leaking" (1.1.12 (c), for the hydraulic brakes that cars have) | "Leaking brake hose (Recommended)" |
| Major fault, no valid MOT | "Without a valid MOT, you cannot park it on the road either." (GOV.UK, when to get an MOT) | "Parking with no MOT (Recommended)" |
| End of the guide | "You see the tester's own words for each fault." and the link "Check a car" to the home page. They replace the box for a number plate and "Type its number plate. The answer opens in the chat, with the tester's own words for each fault." | "Should the guide not just link to the home page instead of another text box" |

Both warnings about driving are always in view. The exact words behind the button were written after the owner's answer, from the approved cards of the same page, and the owner still has to read them. Only the detail for a Major fault is behind the button, and the part "Can you drive after a fail?" says the same with its sources. Major is orange here, not yellow, because yellow is for Minor and advisory.

**Colours, 29 December 2026:** advisory was blue here. It is now amber, like Minor, as in the chat and the car reports. The shape still tells the two apart. The owner: "does the major , minor mot advisory on the home page match light page colors".
