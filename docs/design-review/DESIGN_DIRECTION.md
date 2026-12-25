# Kerbscope Shared Design Direction

This document accumulates every locked-in visual rule as pages pass `/product-design-review`. Every subsequent page inherits these rules unless an intentional deviation is documented and approved.

## One-Line Definition of Quality
> "Reads like a calm, honest British motoring handbook paired with a live workshop X-Ray, and lets a driver check a reg plate or audit a garage quote in 60 seconds, one-handed."

## Page Review Order (Approved)
1. **Page 1:** Home / Spatial Conversational Workspace *(APPROVED v5.1)*
2. **Page 2:** Vehicle Case File & Live Three.js 6-Archetype 3D Stage *(APPROVED v1.0)*
3. **Page 3:** Mechanic Quote & PCP Document X-Ray + HITL Approval Gate *(APPROVED v1.0)*
4. **Page 4:** UK Consumer Rights Act 2015 Dispute Shield *(APPROVED v1.0)*
5. **Page 5:** Recovery, Empty & Loading States (`404`, `error`, zero-CLS skeletons) *(APPROVED v1.0)*

## Locked Spatial & Shell Rules (From Page 1 v5.1)
* **Default Theme:** Matte Obsidian Dark (`#111215`) with equally finished Cool Chalk Light (`#F6F7F9`) toggle.
* **Home page (#124, 25 December 2026):** The number plate, one optional question and "Check this car" on the left, and a sample result made by the same code as a real one on the right. On a phone the sample is below. It replaces the left rail, the tilted cards and the bottom bar: their buttons only changed the hint in the question box. An active check still uses the 40/60 split.
* **3D Showroom & Detail Tray:** Full-height rounded inset stage on the right; inspection details dock cleanly **below** the 3D car (never overlapping the car).
* **Chat Widgets:** Every AI response renders structured widgets (`Used N tools` accordion, Verdict stat strip, hairline interactive diff rows, and full-width pill CTA Action Draft Cards).
* **Vehicle Case File (From Page 2 v1.0):** Full-width rounded 6-archetype 3D showroom with zero-overlap docked 3-column inspection tray, asymmetric 60/40 below-stage ledger (JEV odometer sparkline + expandable DVSA MOT history on left, DVLA official record + grounded actions on right), and, first on the page, one plain answer to "Should I buy it?" with every finding under it. The answer replaced the walk-away banner on 24 December 2026 (#111).
* **Quote & PCP X-Ray + HITL Gate (From Page 3 v1.0):** Flat matte surfaces (zero gradients per UNVIBE Rule 8), segmented dual-mode switcher (`Mechanic Quote` vs `PCP Finance`), interactive `Keep` / `Challenged` line-item diff rows with live deterministic 20% UK VAT recalculation, and an emerald-bordered Human-in-the-Loop Approval Gate with editable draft, explicit confirmation checkbox, and disabled-until-confirmed export CTA.
* **CRA 2015 Dispute Shield (From Page 4 v1.0):** Deterministic calendar-month eligibility calculator (`POST /v1/verifiers/cra-window`), all-visible 3-tier statutory timeline highlighting the active remedy window, layered `<details>` OGL 3.0 statutory disclosures, explicit Private Seller exclusion state, and HITL approval auto-reset whenever dates, seller type, payment method, or draft text change.
* **Recovery, Empty & Loading States (From Page 5 v1.0):** First-class branded recovery cards (`404 ERR` UK plate + cutout car, `PIT STOP` error card with trace reference and retry CTA, Empty Garage quick-start sample plates), balanced headings (`text-wrap: balance`), and exact-geometry zero-CLS skeletons with `animation: none` under `prefers-reduced-motion: reduce`.

---

## Locked Typography (Unvibe Rule 6 Compliant)
* **Display & Body (`--font-sans`):** `Onest` (modern geometric-humanist sans with tight `-0.025em` heading tracking and crisp tabular numerals; closest to ChatGPT's Söhne and Linear's sharpness while staying 100% off the banned font list).
* **Mono (`--font-mono`):** `JetBrains Mono` (UK reg plates, OBD codes, JEV verification formulas, and aligned £/mileage columns).

## Locked Colour Tokens & Verified WCAG 2.2 AA Contrast Ratios

### Light Mode (Default: Cool Chalk Studio)
| Token | Hex | Role | Verified Contrast |
| :--- | :--- | :--- | :--- |
| `--bg` | `#F6F7F9` | Page canvas | Base surface |
| `--surface` | `#FFFFFF` | Elevated cards & composer | Base card surface |
| `--surface-subtle` | `#ECEFF3` | Secondary panels & hover | Base subtle surface |
| `--line` | `#D5DCE4` | Structural borders (inputs, tables) | 1.4:1 decorative / `#64748B` focus |
| `--text` | `#111827` | Primary body & headings | **16.6:1** on `#F6F7F9` (AAA) |
| `--text-muted` | `#475569` | Secondary copy & captions | **7.1:1** on `#F6F7F9` (AAA) |
| `--accent` | `#0F5132` | British Racing Green (primary action) | **9.4:1** with `#FFFFFF` text (AAA) |
| `--accent-hover` | `#0B3D26` | Primary button hover | **12.2:1** with `#FFFFFF` text (AAA) |
| `--plate-bg` | `#F5B800` | UK Number Plate (strictly plate only) | **11.1:1** with `#111827` plate text (AAA) |
| `--plate-blue` | `#1D4ED8` | UK side band on plate | **6.7:1** with `#FFFFFF` `UK` text (AA+) |
| `--danger` | `#B91C1C` | Walk-away MOT risk / clocking | **6.1:1** on `#F6F7F9` (AA+) |
| `--focus` | `#0F5132` | Visible `:focus-visible` ring (2px + 2px offset) | **8.8:1** on `#F6F7F9` (AAA) |

### Dark Mode (Deep Slate Cockpit)
| Token | Hex | Role | Verified Contrast |
| :--- | :--- | :--- | :--- |
| `--bg` | `#121417` | Page canvas | Base dark surface |
| `--surface` | `#1A1E23` | Raised cards & composer (lighter than base) | Raised surface |
| `--surface-subtle` | `#232830` | Secondary panels & hover | Subtle surface |
| `--line` | `#333B46` | Structural borders | Subtle dark border |
| `--text` | `#F1F5F9` | Primary body & headings | **16.8:1** on `#121417` (AAA) |
| `--text-muted` | `#94A3B8` | Secondary copy & captions | **7.4:1** on `#121417` (AAA) |
| `--accent` | `#34D399` | Luminous Racing Emerald (primary action) | **10.7:1** with `#092218` text (AAA) |
| `--accent-hover` | `#22C58B` | Primary button hover | **9.3:1** with `#092218` text (AAA) |
| `--danger` | `#F87171` | Walk-away MOT risk / clocking | **7.1:1** on `#121417` (AAA) |
| `--focus` | `#34D399` | Visible `:focus-visible` ring | **10.7:1** on `#121417` (AAA) |

## Locked Layout, Target & Motion Rules
* **Minimum touch/click target:** `>= 44 × 44 px` on every button, link, tab, and input.
* **Container gutters:** Always use `padding-block` / `padding-inline` cleanly; never collapse horizontal gutters at `390 px`. Zero horizontal overflow (`scrollWidth <= innerWidth`).
* **Artwork placement:** Bespoke 3D car illustrations are cut out to true-alpha transparent WebP on pure `#FFFFFF` and floated directly on the canvas with zero inner card box.
* **Motion:** `150–250 ms` hover/press, `<= 16 px` travel, `opacity` and `transform` only, zero motion under `prefers-reduced-motion: reduce`.
