# Kerbscope Shared Design Direction (2026 Locked)

**Last updated:** 30 December 2026 (Epic [#198](https://github.com/olaheavy-dev/kerbscope/issues/198) / [#197](https://github.com/olaheavy-dev/kerbscope/issues/197))

This document records every locked-in visual rule, brand asset, and approved page direction for **Kerbscope**. Every page and implementation PR inherits these rules unless a new decision is explicitly approved by the owner.

## One-Line Definition of Quality
> "Reads like a calm, honest British motoring handbook paired with tactile editorial craft and live fault mapping, letting any UK driver check a plate or audit a garage quote in 60 seconds on a phone."

---

## 1. Locked Brand, Theme & Navigation Rules (25 December 2026)

1. **Unified Logo (#206):** **Direction A (`Spotlight Reveal Badge`)**, a side-profile British hatchback illuminated by a diagonal spotlight cone inside a royal blue (`#23479E` light / `#2F63D8` dark) rounded badge, paired with the `"Kerbscope"` wordmark outlined from **Onest Bold** (SIL Open Font License 1.1). Replaces both the mini-plate icon on Home and the `K` square on the Car page across web headers, `16 px` favicon, `180 px` phone icon, social avatars, and video end-cards.
   - The logo in use: `frontend/src/components/Logo.tsx` and `frontend/src/app/icon.svg`. The files `docs/design-review/2026-review/logo/direction-a-*.svg` show the first version, in green. The files `lockup-royal-blue-light.svg` and `lockup-royal-blue-dark.svg` beside them are for mock-ups. The owner chose royal blue on 29 December 2026: "Royal blue and yellow are the plate number colors so it makes sense to build around it". Those are the blue band and the yellow of a UK number plate ([0009](../decisions/0009-royal-blue-main-colour.md)).
2. **Theme Default & Primary CTA:** Automatically follow the user's phone/OS preference (`prefers-color-scheme`) on first visit, with a simple 2-way **Light / Dark** toggle in the header (no separate "System" option). In Dark mode, primary CTA buttons use **royal blue (`#2F63D8` with white text, 5.4:1 contrast)** instead of flat white. Links and icons there use `#6CB2FF`.
3. **Chat first:** the home page is one chat (`#193`, `#194`). Below it, until a chat starts, one example shows what the site does with a fault (`#375`, [mock-ups](2026-review/home-one-fault/NOTES.md)). A number plate check, a question, a garage quote, the rights check and a letter each answer with a card in it. The detail opens in a large window over the chat. The garage quote, rights, car and report card pages are gone (#299, #61), so no address holds a number plate ([0007](../decisions/0007-no-number-plate-in-page-addresses.md)). The owner chose the chat on 25 December 2026, in place of going from Home straight to the Car page, and the window on 26 December 2026.
4. **Optional Sign-In Slot (#211):** Checking a car, asking a question, and checking a garage quote stay 100% free with no account and no sign-in walls. Reserve one quiet `Sign in` button (signed out) or `My cars` + account menu (signed in) in the header, and a `Save car` button in the car window.
5. **Iconography:** Keep the custom `24 × 24`, `1.75 px` stroke SVGs in `frontend/src/components/Icons.tsx`, with the car parts as one family of our own in `frontend/src/components/partDrawings.ts` (#385), and add 7 matching utility icons (`Cube/3D`, `Plus`, `Trash`, `Lock`, `Letter`, `User`, `Bookmark`). Use icons only for status, parts, and actions.
6. **Typography & Guardrails (`docs/UNVIBE.md`):** `Onest` for headings/UI and `JetBrains Mono` for UK plates and tabular figures. Flat colour only (zero gradients), zero middots, zero uppercase eyebrow labels, `>= 44 × 44 px` touch targets, `0 px` horizontal overflow at `360 px`, WCAG 2.2 AA contrast (`>= 4.5:1` text, `>= 3:1` graphics), and `prefers-reduced-motion: reduce` disables all motion.

---

## 2. Approved Page-by-Page Index (Epics #198 and #350)

**Old green in a mock-up is history.** The owner chose royal blue on 29 December 2026 ([0009](../decisions/0009-royal-blue-main-colour.md)). Mock-ups of pages that were already built, and every "Direction B", keep the green of their day, and nobody builds from those colours. The designs for finance (`#351`), guides (`#352`, first guide built in `#292`) and sign-in (`#211`) are in royal blue. `frontend/src/styles/designColours.test.ts` fails when one of them has an old green.

| Issue | Page | Approved Direction | Mock-up & Notes |
| :--- | :--- | :--- | :--- |
| `#190` | Baseline Design Review | Scored audit vs 6 UK rivals + 2 benchmarks | [REVIEW.md](2026-review/REVIEW.md) |
| `#206` | Logo & Icons | **Direction A:** Spotlight Reveal Badge | [showcase.html](2026-review/logo/showcase.html), [NOTES.md](2026-review/logo/NOTES.md) |
| `#191` | Garage Quote | **Direction A:** Side-by-Side Workshop Ledger (with `Keep` chips, MOT matches & `quote-hero.webp`) | [direction-a.html](2026-review/garage-quote/direction-a.html), [NOTES.md](2026-review/garage-quote/NOTES.md) |
| `#192` | Car Page | **Hybrid (A + B):** Side-by-side faults on desktop, car + `View in 3D` + docked 4-metric bar first on mobile/tablet, a name on the chosen part pin, full `Icons.tsx` parity | [direction-a.html](2026-review/car-page/direction-a.html), [NOTES.md](2026-review/car-page/NOTES.md) |
| `#193` | Home Page | **Chat first** (replaces Direction B, see rule 3) | [Plan](../superpowers/plans/2026-12-25-chat-home.md), and ["Follow one fault"](../superpowers/plans/2026-12-29-follow-one-fault.md) below it (`#375`) |
| `#199` | About Page | **Direction A:** Elevated Full-Bleed Editorial (Deep royal blue spotlight hero, green in the mock-up, Obsidian car showroom, GitHub link removed) | [direction-a.html](2026-review/about/direction-a.html), [NOTES.md](2026-review/about/NOTES.md) |
| `#200` | Pricing & Full Check (a section of the home page since `#527`) | **Direction A:** Neutral Canvas + Obsidian Flagship Card (`£0` / `£9.99` / `£14.99` inc. VAT, behind feature flag, `pricing-hero.webp`) | [direction-a.html](2026-review/pricing/direction-a.html), [NOTES.md](2026-review/pricing/NOTES.md) |
| `#201` | Privacy Page | **Direction A:** 1-Minute Visual Data Flow + Layered ICO Disclosures (`privacy-hero.webp`) | [direction-a.html](2026-review/privacy/direction-a.html), [NOTES.md](2026-review/privacy/NOTES.md) |
| `#211` | Sign in, Saving & My Cars | **Direction A:** 3-Car Comparison Grid + Passwordless Email/Google Sign-in (`signin-hero.webp`, `my-cars-empty.webp`) | [direction-a.html](2026-review/sign-in/direction-a.html), [NOTES.md](2026-review/sign-in/NOTES.md) |
| `#194` | Questions & Answers | **Chat first** (replaces Direction A, see rule 3) | [Plan](../superpowers/plans/2026-12-25-chat-home.md) |
| `#195` | Rights & Complaint Letter | **Direction A:** 3-Tier CRA 2015 Timeline + HITL-Gated Draft Letter (`rights-hero.webp`) | [direction-a.html](2026-review/rights/direction-a.html), [NOTES.md](2026-review/rights/NOTES.md) |
| `#196` | Not Found, Error & Loading | **Direction A** for loading: Zero-CLS Car Skeleton. On 29 December 2026, #386 replaced the model car and the `404 ERR` plate with "In the light": our logo's car in the beam, drawn in code | [direction-a.html](2026-review/recovery/direction-a.html), [NOTES.md](2026-review/recovery/NOTES.md) |
| `#513` | Error box in the chat | **A: Broken-down car:** the car of the full-page error beside the words, or above them on a phone, with the main blue button. The owner chose it on 30 December 2026: "A: Broken-down car (Recommended)" | [chosen-light.png](2026-review/error-box/chosen-light.png), [NOTES.md](2026-review/error-box/NOTES.md) |
| `#514` | Quote and rights cards, an answer in words, and the limits | **A: the drawing from the tour, the answer on a blue panel, and the traffic light and night.** The owner chose them on 30 December 2026: "A: Drawing from the tour (Recommended)", "A: Answer on a blue panel (Recommended)" and "A: Traffic light and night (Recommended)" | [cards-light.png](2026-review/lively-cards/cards-light.png), [answers-light.png](2026-review/lively-cards/answers-light.png), [limits-light.png](2026-review/lively-cards/limits-light.png), [NOTES.md](2026-review/lively-cards/NOTES.md) |
| `#515` | Viewing checklist, and the reply to a hello | **A: a car on a road with a post for each check, and a drawing with four buttons, five since `#551`.** The owner chose them on 30 December 2026: "A: Car on the road (Recommended)" and "A: Drawing and buttons (Recommended)" | [checklist-light.png](2026-review/lively-checklist/checklist-light.png), [hello-light.png](2026-review/lively-checklist/hello-light.png), [NOTES.md](2026-review/lively-checklist/NOTES.md) |
| `#551` | Finance card in the chat | **B: the agreement as a road.** The owner chose it on 31 December 2026: "B: The agreement as a road (Recommended)". The words of `#351` do not change, apart from "Paid so far" when payments are made, and the words for one monthly payment | [start-light.png](2026-review/finance-road/start-light.png), [result-light.png](2026-review/finance-road/result-light.png), [NOTES.md](2026-review/finance-road/NOTES.md) |
| `#590` | The fact of an earlier question | **D: Earlier fact first.** The owner chose it from pictures on 31 December 2026: "D: Earlier fact first (Recommended)". Under an answer it is a closed row | [Plan](../superpowers/plans/2026-12-31-earlier-fact-first.md) |
| `#351` | Finance Check | **Direction A:** Side-by-Side Cost Ledger: a card in the chat, and a large window with the form beside the cost list. On 29 December 2026 the owner confirmed the layout of `#351` and `#352`: "Yes, both (Recommended)". The legal and money words are approved too: "Approve as they are" | [direction-a.html](2026-review/finance/direction-a.html), [NOTES.md](2026-review/finance/NOTES.md) |
| `#352` | Guides | **Direction A:** Editorial Handbook with Quick Contents Rail: an article with a contents list at the side, and a list page. Same answer from the owner for the layout. The words of the first guide (#292) are approved too: "Approve (Recommended)". The list and that guide are built ([plan](../superpowers/plans/2026-12-29-guide-mot-results.md)). The other four guides are built too (#293 to #296, [plan](../superpowers/plans/2026-12-30-four-guides.md)) | [direction-a.html](2026-review/guides/direction-a.html), [NOTES.md](2026-review/guides/NOTES.md) |

---

## 3. Bespoke Tactile Illustration Asset Register (True-Alpha WebPs)

All 8 bespoke illustrations follow one cohesive British miniature/papercraft studio style (zero text, zero halos on Light and Dark surfaces, floated directly without inner boxes):

| Asset path | Used on |
| :--- | :--- |
| `docs/design-review/2026-review/garage-quote/quote-hero.webp` | Garage Quote (`#191`) |
| `docs/design-review/2026-review/pricing/pricing-hero.webp` | Pricing (`#200`) |
| `docs/design-review/2026-review/privacy/privacy-hero.webp` | Privacy (`#201`) |
| `docs/design-review/2026-review/sign-in/signin-hero.webp` | Sign in (`#211`) |
| `docs/design-review/2026-review/sign-in/my-cars-empty.webp` | Empty My Cars (`#211`, `#196`) |
| `docs/design-review/2026-review/questions/qa-hero.webp` | Questions & Answers (`#194`) |
| `docs/design-review/2026-review/rights/rights-hero.webp` | Rights & Complaint Letter (`#195`) |
| `docs/design-review/2026-review/recovery/recovery-car.webp` | Mock-up only. The site draws these pages in code (`#386`) |

Home (`#193`), Car Page (`#192`), and About (`#199`) continue using the 15 transparent UK car model WebPs and 6 body-shape defaults in `frontend/src/assets/vehicles/` plus interactive 3D.

---

## 4. Locked Colour Tokens & Verified Contrast

| Role | Light (Cool Chalk) | Dark (Matte Obsidian) | Contrast |
| :--- | :--- | :--- | :--- |
| Page canvas (`--bg`) | `#F6F7F9` | `#111215` | Base |
| Elevated surface (`--surface`) | `#FFFFFF` | `#181B20` / `#1C1F25` | Raised |
| Primary ink (`--text`) | `#0F172A` | `#F8FAFC` | `> 16:1` (AAA) |
| Muted ink (`--muted`) | `#475569` | `#C7CDD8` | `> 7:1` (AAA) |
| Primary action (`cta-bg`) and logo badge | `#23479E` (`#FFFFFF` ink) | `#2F63D8` (`#FFFFFF` ink) | `8.5:1` (AAA) / `5.4:1` (AA) |
| Links, icons and focus ring (`accent-primary`, `text-link`, `focus-ring`) | `#23479E` | `#6CB2FF` | `7.9:1` / `8.4:1` on the page (AAA) |
| Status good (`status-success`), the only green | `#067647` on `#E6F4EC` | `#47CD89` on `#132A23` | `5.0:1` (AA) / `7.5:1` (AAA) |
| UK plate (`--plate-bg`, plate only) | `#F5B800` (`#111827` ink) | `#F5B800` (`#111827` ink) | `11.1:1` (AAA) |
| Status danger | `#B42318` | `#F97066` | `> 6:1` (AA+) |
