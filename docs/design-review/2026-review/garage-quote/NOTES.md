# Garage Quote Page Mock-ups (#191)

**Date:** 25 December 2026
**Status:** Owner approved **Direction A (`Side-by-Side Workshop Ledger`)** on 25 December 2026
**Colour:** this mock-up is history and keeps the green of its day. The site is royal blue ([0009](../../../decisions/0009-royal-blue-main-colour.md))
**Issue:** [#191](https://github.com/olaheavy-dev/kerbscope/issues/191) (under Epic [#198](https://github.com/olaheavy-dev/kerbscope/issues/198))
**Mock-ups:** [direction-a.html](direction-a.html) and [direction-b.html](direction-b.html) (both interactive across all 7 required states and both light/dark themes, using the approved **Direction A Spotlight Reveal Badge** logo).

## States covered in both directions
1. **Empty:** clear blank prompt ready to add lines.
2. **Half filled:** 1 priced line + 1 blank line, no garage total entered yet, showing running subtotal + VAT.
3. **Sums match:** lines + 20% UK VAT match the garage's printed total (`£337.20`), green confirmation.
4. **Sums do not match:** lines + 20% UK VAT = `£385.20`, garage's printed total = `£480.00`, red callout naming the exact `+£94.80` difference.
5. **Garage not VAT registered:** 0% VAT toggle, clear `£0.00` VAT row, and a garage question asking them to confirm no VAT will be added later.
6. **Line with no MOT match:** `"Engine oil flush and fuel additive"` flagged in amber (`Not on last MOT: Ask why this is needed now.`) without ever claiming the price is too high.
7. **Error:** MOT record fails to load, typed lines stay intact, calm red alert with `Try again`.

---

## Direction A: Side-by-Side Workshop Ledger *(Recommended)*

- **What a driver understands in 5 seconds:** On desktop (`1440 px`), the driver sees the car (`YP17 KRI`), their typed quote lines on the left, and a live sticky **Verdict & Maths Receipt** on the right showing the exact `£94.80` overcharge and ready-to-copy questions for the garage. On tablet (`768 px`) and mobile (`390 px` / `360 px`), inputs stay full-width and breathable with zero horizontal scrolling.
- **Better than today's page:** Today's app has no dedicated garage quote page (only a 2-row hardcoded `£220 / £145` demo widget stuck inside `ActiveSplitWorkspace`). Direction A lets drivers enter their real lines, toggle VAT registration, compare against the garage's printed total, and see MOT matches inline.
- **Better than the closest rivals ([AutoAid /quote](https://auto-aid.app/quote) and [PriceMyRepair](https://pricemyrepair.co.uk/car-repair-quote-checker/), seen 25 December 2026):** AutoAid failed to catch a `£94.80` arithmetic overcharge when tested on 24 December 2026, and neither rival matches quote lines to the car's actual DVSA MOT history. Direction A catches bad sums deterministically, explains 20% UK VAT with Wise-style tabular clarity, matches each line to the dated MOT advisory, and never invents unverified repair-price benchmarks.
- **Cost to build:** Low. Uses existing Next.js + Tailwind tokens, existing `POST /v1/verifiers/quote-math` (extended with printed total + VAT flag), and deterministic keyword/zone matching against the already-fetched MOT advisories. Zero paid AI calls required for typed quotes.

## Direction B: Guided Vertical Check

- **What a driver understands in 5 seconds:** The full-width verdict banner sits directly under the page heading (`The garage's total is £94.80 higher than the lines add up to` with `£385.20` vs `£480.00` side by side), followed by one calm single-column ledger (`max-width: 920 px`) from top to bottom.
- **Better than today's page and rivals:** Same deterministic arithmetic, VAT toggle, MOT matching, and honest non-pricing stance as Direction A, with an even simpler top-to-bottom reading order on mobile and tablet.
- **Trade-off vs Direction A:** On desktop (`1440 px`), as a driver edits line 4 or 5, the verdict banner scrolls off the top of the screen unless they scroll back up. Direction A's sticky right-hand receipt updates live in view as they type.
- **Cost to build:** Same low cost as Direction A (pure React + existing deterministic backend checks, zero paid AI calls).

## Verification
- Playwright verified across `360`, `390`, `768`, and `1440 px` in light and dark mode: `0 px` horizontal overflow, all interactive targets `>= 44 px`, `0` WCAG 2.2 AA axe-core violations, and `prefers-reduced-motion: reduce` safe.

## Recommendation
**Choose Direction A (`Side-by-Side Workshop Ledger`)** for live side-by-side editing and instant arithmetic feedback on desktop, while stacking into a full-width vertical flow on tablet (`768 px`) and mobile (`390 px`).
