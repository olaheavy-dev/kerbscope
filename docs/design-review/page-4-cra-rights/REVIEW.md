# Page 4 Design Review: UK Consumer Rights Act 2015 Dispute Shield (v1.0)

**Status:** `APPROVED`
**Scope:** UK Consumer Rights Dispute Shield (`/rights`) featuring a deterministic JEV statutory window calculator (`POST /v1/verifiers/cra-window`), all-visible 3-Tier CRA 2015 Remedy Timeline, layered `<details>` OGL 3.0 statutory clauses (`CRA 2015 s.9(4)`, `CCA 1974 ss.56 & 75`, `CCR 2013 reg.29`), Private Seller exclusion handling, and a Human-in-the-Loop Formal Notice Approval Gate.
**Target Prototype:** `docs/design-review/page-4-cra-rights/proposed.html`
**Verified Renders:** `docs/design-review/page-4-cra-rights/renders/` (8 captures across 390, 768, and 1440 px in Dark and Light, plus the Private Seller exclusion state)

---

## Inherited & New Visual Rules

1. **Flat Matte Surfaces (UNVIBE Rule 8):** Zero gradient backgrounds; Matte Obsidian Dark (`#111215`) and Cool Chalk Light (`#F6F7F9`) parity with `Onest` and `JetBrains Mono`.
2. **All-Visible 3-Tier Remedy Timeline:** Displays all three statutory CRA 2015 tiers simultaneously (`0 to 30 Days`, `Day 31 to 6 Months`, `Over 6 Months`) and highlights the active tier computed from calendar dates.
3. **Layered Statutory Disclosures:** Long statutory explanations live inside clean `<details>` rows with clause metadata pills (`CRA 2015 s.9`, `CCA 1974 s.56 & s.75`, `CCR 2013 reg.29`) linking directly to `legislation.gov.uk`.
4. **HITL Safety Invariants:** Any input change (dates, seller type, payment method) or manual edit to the letter draft automatically resets the approval checkbox and disables the export button until re-confirmed.

## Automated & Visual Verification

- **Horizontal overflow:** `0` failures across 390, 768, and 1440 px in Dark and Light (`scrollWidth === innerWidth`).
- **Minimum touch/click targets:** `0` sub-44 px targets across every button, date input, select, `<summary>`, and checkbox row.
- **Reduced motion:** All transitions collapse to `0.01 ms` under `prefers-reduced-motion: reduce`.
