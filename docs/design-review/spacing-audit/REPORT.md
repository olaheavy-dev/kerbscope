# Spacing and Layout Audit (#426)

**Date:** 29 December 2026
**Commit audited:** `e2818ca` (`main`)
**Scope:** Every standalone page, chat card, and modal window (`22` surfaces in total), inspected at `360`, `390`, `768`, `1024`, and `1440 px` in light mode, dark mode, and `200%` text size (`330` combinations).
**Purpose:** Look and list only. No application code was changed in this issue. Each finding below is grouped by root cause and carries a marked proof picture and a recommendation for `#427`.

---

## Summary

- **13 root-cause findings** (`F1` to `F13`): `6` high-priority layout breaks at `200%` text (`F1` to `F6`), `3` medium-priority desktop spacing or tap-target issues (`F7` to `F9`), and `4` consistency and polish issues (`F10` to `F13`).
- **Old green check (passed):** Zero old green colours remain on any of the `22` surfaces in light or dark mode. Every green element uses `status-success` (`#067647` light, `#47cd89` dark) for `"Good"` or checked-and-good states only.
- **Clutter check (passed):** No duplicated sections were found. Longer explanations on the rights, recalls, quote, and compare cards are already tracked under `#374`.
- **In-flight branches to re-check before repairing in `#427`:** `#374` (info buttons and cards), `#407` (chat tour), `#422` (Credits window and footer), `#248` (car pictures), `#418`/`#419` (fault places and first MOT date), and `#409`/`#413`/`#417` (chat focus).

---

## Findings by Root Cause

Findings that share one cause are grouped into a single row.

| ID | Cause and location | Widths and modes | What is wrong | Proof (marked) | Recommendation for `#427` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F1** | Fixed-width `AskBox` submit button without wrapping (`frontend/src/components/chat/AskBox.tsx`) | `360`, `390`, `768 px` at `200%` text | The `Ask` button (`min-[360px]:w-30`) grows to `240 px` at `200%` text and squashes the chat input to `34 px` wide, cutting off the placeholder. | ![F1](images/f01-askbox-360-text200.png) | Allow `flex-wrap` on the active chat `AskBox` (matching the start page box) or use `w-auto px-4` so the button wraps cleanly below the input at `200%` text. |
| **F2** | `NumberPlate` `usual` size stays fixed width (`frontend/src/components/NumberPlate.tsx`, `#402`) | `360 px` at `200%` text | The yellow number plate (`214 px` with `whitespace-nowrap`) overflows the car card and the page by `17 px`. | ![F2](images/f02-plate-360-text200.png) | Make `NumberPlate` container-responsive (like `size="card"`) with fluid sizing so every plate fits inside `360 px` at `200%` text. |
| **F3** | `SimilarCard` part rows and mileage edge labels do not wrap or clamp (`frontend/src/components/chat/SimilarCard.tsx`) | `360`, `390 px` at `200%` text | Part percentages (`16%`, `11%`, `Under 1%`) overflow the card by up to `71 px`, `"Fiesta"` breaks mid-word, and `"44,000"` pokes past the left edge. | ![F3](images/f03-similar-360-text200.png) | Add `flex-wrap` to part name and percentage rows, avoid mid-word splits, and clamp mileage range labels inside the card padding. |
| **F4** | About page 3-column facts bar uses a pixel breakpoint (`frontend/src/app/about/page.tsx`) | `768 px` at `200%` text | `sm:grid-cols-3` keeps three narrow columns at `768 px` with `200%` text, causing icon tiles to collide with adjacent text and overflow by `15 px`. | ![F4](images/f04-about-facts-768-text200.png) | Replace `sm:grid-cols-3` with `grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]` so columns stack automatically when text doubles. |
| **F5** | `DetailsDialog` header `Close` button squeezes narrow titles (`frontend/src/components/DetailsDialog.tsx`) | `360 px` at `200%` text | The `Close` button takes over half the header bar, splitting short titles like `"Your rights"` mid-word (`"right / s"`). | ![F5](images/f05-dialog-title-360-text200.png) | Allow the header bar to wrap or show an icon-only `44 × 44 px` close button (keeping `aria-label="Close"`) when space is tight at `200%` text. |
| **F6** | `overflow-hidden` sections clip inner controls (`frontend/src/components/OtherChecks.tsx`, `frontend/src/components/chat/WhoCanHelp.tsx`) | `360`, `390 px` at `200%` text | Inner controls inside `"The other checks"` and `"Talk to a person"` extend `10` to `54 px` past the container and are silently clipped. | ![F6](images/f06-clipped-section-360-text200.png) | Remove unnecessary `overflow-hidden` on text containers and ensure inner rows wrap with `min-w-0 flex-wrap`. Re-check after `#374` merges. |
| **F7** | `DetailsDialog` forces full viewport height on short modals (`frontend/src/components/DetailsDialog.tsx`) | `768`, `1024`, `1440 px` (light & dark) | `sm:h-[calc(100dvh-3rem)]` leaves over half of the Recalls window as a large empty hole when there are only two items. | ![F7](images/f07-dialog-empty-hole-1440.png) | Switch to `sm:h-auto sm:max-h-[calc(100dvh-3rem)]` so short windows fit their content and tall windows still scroll cleanly. |
| **F8** | Stretched 2-column grid cards leave a blank hole on Pricing and misaligned dividers on About (`frontend/src/components/Pricing.tsx`, `frontend/src/app/about/page.tsx`) | `1024`, `1440 px` (light & dark) | On Pricing, `"What we do not check"` stretches to match 10 bullet points leaving a `~320 px` blank hole; on About, `min-h-11` links make left list rows taller than right rows so dividers do not align. | ![F8](images/f08-pricing-hole-1440.png) | Align the Pricing grid `items-start` (or balance the columns); match row heading height across both columns of the About sources and limits grid. |
| **F9** | Inline ICO link on Privacy page is below the `44 px` tap target minimum (`frontend/src/app/privacy/page.tsx`) | All widths (light & dark) | `"complain to the Information Commissioner's Office"` measures `21 px` tall, below the `44 px` minimum. | ![F9](images/f09-privacy-link-1440-dark.png) | Apply `LINK_CLASS` (`inline-flex min-h-11 items-center`) or place the link on its own line so its tap height is at least `44 px`. |
| **F10** | Full-width prose paragraphs and source notes exceed comfortable line length (`DetailsDialog`, `CarDetails`, `ReportCardView`, `CompareView`, `RecallCard`, `ToolCards`, `ChatCards`) | `1024`, `1440 px` (light & dark) | Source notes and descriptions run `90` to `147` characters wide (`738` to `918 px`), making them harder to read. | ![F10](images/f10-long-lines-1440.png) | Cap body paragraphs, definitions, and source notes at `max-w-[68ch]`, matching `MoreRow` in `PageParts.tsx`. |
| **F11** | Non-standard half-step spacing classes and inconsistent card/panel padding across sibling components in `frontend/src/` | All widths (light & dark) | Sibling cards and panels use five different padding recipes (`p-3 sm:p-7`, `p-4 sm:p-5`, `p-5`, `p-[min(1.25rem,5vw)] sm:p-8`, `px-4.5 py-4`) plus half-steps (`p-3.5`, `px-5.5`, `pl-15.5`, `p-7`, `gap-13`, `gap-18`). | ![F11](images/f11-padding-inconsistency-390.png) | Standardise on a single 4/8 px spacing scale (`4`, `8`, `12`, `16`, `20`, `24`, `32`, `48`, `64 px`) and shared card (`p-4 sm:p-6`) and dialog (`p-4 sm:p-6`) classes. |
| **F12** | Uneven icon alignment on the phone 4-tile action bar, wrapped icon headings, and `Is a record wrong?` chevron (`CarResult.tsx`, `SimilarCard.tsx`, `RecallCard.tsx`, `WhoCanHelp.tsx`) | `360`, `390 px` (light, dark & `200%`) | `"Report card"` wraps to two lines on a phone, lifting its icon higher than `Compare`, `Recalls`, and `Similar`; the `Is a record wrong?` chevron pokes past the border at `200%` text. | ![F12](images/f12-action-icons-390.png) | Top-align (`justify-start pt-3`) the 4 phone action tiles so all icons share one baseline, and add `min-w-0 flex-1` to disclosure titles so chevrons stay inside the border. |
| **F13** | Orphan single words on wrapped headings (`about/page.tsx`, `CompareView.tsx` used by `CompareCard.tsx`, `SimilarCard.tsx`, `DetailsDialog.tsx`) | `360`, `390`, `768 px` (light & dark) | Headings without `text-balance` leave one word alone on the last line (for example, `"2017 Ford Fiesta / Zetec"`, `"Vans, estates and / coupes"`). | ![F13](images/f13-orphan-heading-390.png) | Add `text-balance` to shared `h2`, `h3`, and `DetailsDialog` title classes. |

---

## Coverage Matrix

Every standalone page, chat card, and modal window was opened and measured at `360`, `390`, `768`, `1024`, and `1440 px` in light mode, dark mode, and `200%` text (`330` combinations).

| Surface | Type | `360 px` | `390 px` | `768 px` | `1024 px` | `1440 px` | Light | Dark | `200%` text | Findings |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `/` (Home, start state) | Page | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F11` |
| `/about` | Page | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F4`, `F8`, `F13` |
| `/pricing` | Page | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F8`, `F11` |
| `/privacy` | Page | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F9` |
| `/a-page-that-does-not-exist` (404) | Page | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | None |
| Car result (`YP17 KRI`, advisories) | Card | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F1`, `F2`, `F11`, `F12` |
| Car result (`MK15 CLI`, serious warning) | Card | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F1`, `F2`, `F10`, `F11`, `F12` |
| Fault explanation (`FaultAnswer`) | Card | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F1`, `F2`, `F10` |
| Report card (`ReportCardAnswer`) | Card | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F1`, `F2`, `F11` |
| Compare two cars (`CompareCard`) | Card | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F1`, `F10`, `F11`, `F13` |
| Safety recalls (`RecallCard`) | Card | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F1`, `F2`, `F11`, `F12` |
| Similar cars (`SimilarCard`) | Card | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F1`, `F2`, `F3`, `F11` |
| Garage quote (`QuoteCard`) | Card | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F1`, `F10`, `F11` |
| Your rights (`RightsCard`) | Card | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F1`, `F10`, `F11` |
| Write a letter (`LetterAnswer`) | Card | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F1` |
| Car details (`CarDetails`) | Window | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F5`, `F6`, `F10`, `F11` |
| Report card (`ReportCardView`) | Window | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F5`, `F10`, `F11` |
| Compare two cars (`CompareView`) | Window | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F5`, `F10`, `F11`, `F13` |
| Safety recalls (`RecallCard` dialog) | Window | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F5`, `F7`, `F10`, `F13` |
| Similar cars (`SimilarCard` dialog) | Window | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F3`, `F5`, `F11`, `F12`, `F13` |
| Garage quote (`QuoteTool`) | Window | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F5`, `F11` |
| Your rights (`RightsTool`) | Window | Checked | Checked | Checked | Checked | Checked | Checked | Checked | Checked | `F5`, `F6`, `F11` |
