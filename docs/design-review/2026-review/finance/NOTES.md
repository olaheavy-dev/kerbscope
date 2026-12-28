# Finance Check Mock-ups (#351)

**Date:** 28 December 2026
**Status:** Owner approved **Direction A (`Side-by-Side Cost Ledger`)** on 28 December 2026
**Issue:** [#351](https://github.com/olaheavy-dev/kerbscope/issues/351) (under Epic [#350](https://github.com/olaheavy-dev/kerbscope/issues/350))
**Mock-ups:** [direction-a.html](direction-a.html) and [direction-b.html](direction-b.html) (both interactive across all 9 required states, light and dark themes, and live input editing, using the approved **Direction A Spotlight Reveal Badge** logo and local `Onest` + `JetBrains Mono` fonts).

## Rivals checked (28 December 2026)

1. **Auto Trader finance calculator (`autotrader.co.uk`):** Focuses on monthly payment sliders tied to a specific advert. Total amount payable and total charge for credit sit in small print below the monthly figure, and there is no voluntary termination (50% hand-back) calculator.
2. **Carwow PCP calculator (`carwow.co.uk`):** Built around configuring a new car deal and requesting dealer quotes. Works well for comparing offers on one car, but does not let a driver check an independent used-car quote without a listing and does not calculate the Consumer Credit Act 1974 halfway hand-back month.
3. **MoneyHelper PCP and voluntary termination guides (`moneyhelper.org.uk`):** Impartial UK government-backed guidance explaining Guaranteed Future Value, APR, and the 50% voluntary termination rule clearly in prose, but with no interactive chat-first ledger that traces a driver's own typed figures line by line.

## States covered in both directions

1. **Empty:** Clear prompt explaining that no number plate is needed, ready for typed figures.
2. **Half filled:** Cash price (`£18,000`), APR (`11.9%`), deposit (`£2,000`), dealer contribution (`£500`), and monthly payment (`£295`) entered, with term and balloon blank, naming exactly which required fields are still needed.
3. **Full answer:** Made-up PCP offer (`£18,000` car price, `11.9%` APR, `£2,000` deposit, `£500` dealer contribution noted separately, `48 × £295 = £14,160`, `£6,500` balloon, `£360` optional extras kept apart). Total to keep the car: `£22,660` (`£4,660` above the car price). Hand-back at month 48 without balloon: `£16,160`. Halfway point: `£11,330` (month 32 of 48).
4. **Final balloon payment of £0:** Made-up hire purchase deal (`£14,000` car price, `10.1%` APR, `£1,500` deposit, `48 × £315 = £15,120`, `£0` balloon). Total payable: `£16,620` (`£2,620` above car price). Halfway point: `£8,310` (month 22 of 48).
5. **Car price not known:** Same `£22,660` deal with cash price left blank, so only the total payable and 50% hand-back point are shown, with a calm note explaining that adding the cash price shows how much sits above it.
6. **Figure that cannot be right:** Term set to `0` months. Inline red error next to the term field, calm alert in the answer area, no bogus total shown.
7. **Halfway point reached:** 32 monthly payments made (`£2,000 + 32 × £295 = £11,440`), passing the `£11,330` halfway mark, with links to sections 99 and 100 of the Consumer Credit Act 1974.
8. **Payment missed:** 22 payments made (`£8,490`) and 2 missed payments (`£590` overdue). Explains clearly that missed payments do not disappear on hand-back and still form part of the `£2,840` needed to reach the `£11,330` halfway mark, alongside damage beyond reasonable care.
9. **Error with typed figures kept:** Simulated check failure with a calm red alert and `Try again`, keeping every typed number intact in the form.

---

## Direction A: Side-by-Side Cost Ledger *(Recommended)*

- **What a driver understands in five seconds:** In the chat card, the first line is the total cost (`£22,660 total to keep the car`), followed straight away by `£4,660 above the £18,000 car price` and the halfway hand-back point (`£11,330`, month 32 of 48). In the large window on desktop (`1440 px`), the agreement form sits on the left with inline one-sentence plain-English explainers (`APR`, `Deposit contribution`, `Balloon payment`) right beside each field, while the live **Total Cost & Hand-Back Receipt** stays pinned on the right as they type. On tablet (`768 px`) and mobile (`360 px`), it stacks cleanly into one full-width column.
- **Better than today:** Today, `VerifyPcpDeal` exists in `backend/src/Kerbscope.Core/Verifiers/JevVerifiers.cs` with no UI at all, and it does not yet show how much sits above the car price or the 50% hand-back month. Direction A matches the exact chat-card plus side-by-side large-window pattern already approved and built for Garage Quote (`#191`, `#299`) and Rights (`#195`, `#299`).
- **Better than rivals:** Unlike Auto Trader and Carwow, it puts total cost and amount above the car price ahead of monthly payments, works without a number plate or car listing, never calls a deal good or bad, traces every figure back to what was typed, and calculates the exact 50% hand-back month with direct links to [section 99](https://www.legislation.gov.uk/ukpga/1974/39/section/99) and [section 100](https://www.legislation.gov.uk/ukpga/1974/39/section/100) of the Consumer Credit Act 1974.
- **Cost to build:** Low. Reuses the existing `LargeWindow` dialog and chat card components (`ToolCards.tsx`, `DetailsDialog.tsx`), extends `VerifyPcpDeal` with optional car price, months paid, missed payments, and 50% hand-back month calculation, and needs zero paid AI calls and zero new packages.

## Direction B: Guided Step-by-Step Deal Breakdown

- **What a driver understands in five seconds:** The chat card puts two side-by-side stat boxes first (`£22,660` total to keep the car, `£4,660` above the car price) with two buttons (`View details` and `When can I hand it back?`). Inside the large window, a single-column vertical layout (`max-width: 820 px`) shows a full-width total cost banner at the top, a two-column form grid with a grouped plain-English glossary drawer in the middle, and a full-width traceable sum table plus hand-back card at the bottom.
- **Better than today and rivals:** Same honest non-advice stance, deterministic maths, traceable rows, and Consumer Credit Act 1974 links as Direction A, with a clean top-to-bottom reading order.
- **Trade-off compared with Direction A:** On desktop (`1440 px`), changing a figure in the middle form pushes the traceable breakdown table and hand-back card below the fold, so the driver has to scroll down to see the effect of each edit. Grouping the three term definitions in a single drawer below the form also separates them from the specific fields where a driver first meets those words.
- **Cost to build:** Same low cost as Direction A (pure React + deterministic backend calculation, zero paid AI calls, zero new packages).

## Legal sources and open points for the owner

- **Verified and linked:** [Consumer Credit Act 1974, section 99](https://www.legislation.gov.uk/ukpga/1974/39/section/99) (right to terminate before final payment falls due) and [Consumer Credit Act 1974, section 100](https://www.legislation.gov.uk/ukpga/1974/39/section/100) (liability capped at half of total price, plus overdue sums and failure to take reasonable care).
- **Left out intentionally:** Excess mileage charges on early voluntary termination are frequently disputed between lenders and borrowers and do not have a simple single statutory rule in sections 99 and 100, so the mock-ups do not make a claim either way. If the owner wants a short neutral note on excess mileage in `#157`, we can check MoneyHelper wording before building.
- **Dealer deposit contribution in the 50% sum:** In the mock-ups, the dealer contribution is shown separately from the deposit the buyer pays out of pocket, because agreements can differ on how a dealer contribution is recorded in the statutory "total price". Worth confirming during `#156` that we remind the user to check the "Total amount payable" box on their signed agreement.

## Verification

- Playwright verified across `360`, `768`, and `1440 px` in light and dark mode across all 9 states for both directions:
  - `0 px` horizontal overflow at every width and state.
  - Every interactive button, link, and `<summary>` target is `>= 44 px` tall.
  - `0` broken images (approved Direction A Spotlight Reveal Badge SVG renders in light and dark).
  - `0` WCAG 2.2 AA `axe-core` violations across light and dark mode.
  - `prefers-reduced-motion: reduce` supported.

## Recommendation

**Choose Direction A (`Side-by-Side Cost Ledger`).** It keeps the live total cost, traceable sum, and 50% hand-back point visible beside the inputs on desktop as a driver edits figures, puts each plain-English term explanation right beside the field where it appears, stacks cleanly on phones (`360 px`), and stays 100% consistent with Kerbscope's existing Garage Quote and Rights windows (`#299`).

## Owner decision

Owner approved **Direction A (`Side-by-Side Cost Ledger`)** on 28 December 2026: live total cost and 50% hand-back ledger pinned beside the inputs on desktop, inline one-sentence term explainers right beside each field, full-width stacking on mobile (`360 px`), and consistency with the Garage Quote and Rights windows (`#299`). Ready for `#156`, `#157`, and `#158`.
