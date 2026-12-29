# Pricing Page & Buying a Full Check Mock-ups (#200)

**Date:** 25 December 2026
**Status:** Owner approved **Direction A (Elevated Neutral Canvas + Obsidian Flagship Card)** on 25 December 2026
**Colour:** this mock-up is history and keeps the green of its day. The site is royal blue ([0009](../../../decisions/0009-royal-blue-main-colour.md))
**Issue:** [#200](https://github.com/olaheavy-dev/kerbscope/issues/200) (under Epic [#198](https://github.com/olaheavy-dev/kerbscope/issues/198))
**Mock-ups:** [direction-a.html](direction-a.html) (all 6 states interactive) and [direction-b.html](direction-b.html)

## Compliance & CMA transparency checklist
- Full prices stored in one place (`PRICES = { free: "£0", one: "£9.99", three: "£14.99" }`), VAT included upfront, nothing added later.
- States once, plainly: `"Pay once. No subscription."`
- Every paid view is marked `"Example only"`.
- Zero forbidden elements: no money-back/data guarantee, no countdowns, no crossed-out prices, no "most popular" badge, no customer numbers, no reviews, no DVLA/DVSA/supplier logos, no card form (hands off to payment provider).
- Never calls a car "safe" or "clear" (states exactly what was checked and what was found).
- Covers all 6 required states in `direction-a.html`: `flag-on`, `flag-off`, `car-offer`, `before-paying` (with mandatory 14-day waiver tick box), `after-paying` (nothing found, something found, waiting, bundle balance), and `problems` (cancelled/failed + paid-but-records-failed refund rule).

## Direction A: Elevated Full-Bleed Banded Pricing *(Recommended)*
- Matches the approved **Deep British Racing Green** editorial hero from the About page, pairing clear `£0` Free vs `£9.99 / £14.99` Full Check cards with the full comparison table and all checkout/post-pay states.
- **Cost to build:** Low for `flag-off` (static page); medium for `flag-on` (payment provider redirect + supplier API integration behind feature flag).

## Direction B: Ledger-First Table Pricing
- Places the Free vs Full Check comparison table right at the top of the page. Very fast to scan, less visual hierarchy on `1440 px` desktop than Direction A.
