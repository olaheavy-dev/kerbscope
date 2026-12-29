# Page 3 Design Review: Mechanic Quote & PCP Document X-Ray + HITL Approval Gate (v1.0)

**Status:** `APPROVED`
**Scope:** Document X-Ray workspace (`/quote`) covering both Mechanic Quote JEV 20% UK VAT auditing (interactive Keep/Challenged line items with live recalculation and CRA 2015 ss.49 & 51 + Motor Ombudsman checklist) and Regulated PCP Agreement X-Ray (CCA 1974 s.99 and s.100 50% Voluntary Termination cap + s.99(2) accrued arrears exception), paired with a mandatory Human-in-the-Loop (HITL) Approval Gate.
**Target Prototype:** `docs/design-review/page-3-quote-hitl/proposed.html`
**Verified Renders:** Removed in #180 (replaced by `docs/design-review/2026-review/garage-quote/`, `docs/design-review/2026-review/finance/`, and #299; pre-#137 renders showed old sample plates; git keeps the history).

---

## Inherited & New Visual Rules

1. **Flat Matte Surfaces (UNVIBE Rule 8):** Zero gradient backgrounds; crisp Matte Obsidian Dark (`#111215`) and Cool Chalk Light (`#F6F7F9`) parity with `Onest` and `JetBrains Mono`.
2. **Deterministic JEV Quote Math:** Interactive `Keep` / `Challenged` line-item toggles recalculate Net Subtotal, 20% UK VAT, Selected Total, and Challenged Reduction live without fabricating unsourced garage price averages.
3. **Explicit HITL Approval Gate:** Kerbscope never sends garage or lender messages automatically. The approval card carries an emerald border, an editable draft textarea, a mandatory confirmation checkbox, and a disabled-until-confirmed `Approve & copy` CTA.
4. **Dual-Mode Tab Switcher:** Top-bar segmented tabs switch cleanly between `Mechanic Quote` and `PCP Finance` (`CCA 1974 ss.99 & 100` 50% Voluntary Termination calculation with explicit `s.99(2)` accrued arrears notice).

## Automated & Visual Verification

- **Horizontal overflow:** `0` failures across 390, 768, and 1440 px in Dark and Light (`scrollWidth === innerWidth`).
- **Minimum touch/click targets:** `0` sub-44 px targets across every button, tab, link, and checkbox row.
- **Visual inspection pass:** Caught and fixed textarea bottom-line clipping (`min-height: 230px`) and 2-line badge wrapping on 390 px mobile (`white-space: nowrap; flex-shrink: 0;`).
- **Reduced motion:** All transitions collapse to `0.01 ms` under `prefers-reduced-motion: reduce`.
