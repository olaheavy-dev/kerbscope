# Home Page Mock-ups (#193)

**Date:** 25 December 2026
**Status:** Owner approved **Direction B (`Centred Forecourt Entry + Full-Width Sample Showcase`)** on 25 December 2026
**Colour:** this mock-up is history and keeps the green of its day. The site is royal blue ([0009](../../../decisions/0009-royal-blue-main-colour.md))
**Issue:** [#193](https://github.com/olaheavy-dev/kerbscope/issues/193) (under Epic [#198](https://github.com/olaheavy-dev/kerbscope/issues/198))
**Mock-ups:** [direction-a.html](direction-a.html) and [direction-b.html](direction-b.html) (both interactive across all 5 required states: `demo`, `empty`, `checking`, `not-found`, `unavailable`).

## Preserved from today's live app (`HomePage.tsx` & `SampleResult.tsx`)
- Yellow UK plate input (`UK | Enter reg`) stays first with zero scrolling required to check a car.
- Optional question field + all 3 live suggestion chips (`What did the last MOT find?`, `Has the mileage ever gone down?`, `Can I take a faulty car back?`).
- Demo banner + one-tap `Try YP17 KRI` button when running on made-up cars.
- Honest disclaimer directly below the form naming DVLA/DVSA and explicitly stating that finance, theft and write-offs are not checked.
- Made-up 2017 Ford Fiesta sample result with `ShieldAlertIcon`, `BrakeDiscIcon`, `TyreIcon`, plain-English fault breakdown, and `What MOT results mean, on GOV.UK` link.
- Quiet `Sign in` header slot ready for `#211` (never a sign-in wall).

## Direction A: Split Hero + Live Sample Beside the Form *(Recommended)*
- **First 5 seconds:** On desktop (`1440 px`), the driver sees the plate input + `"Check this car"` immediately on the left AND the live made-up Fiesta with named part pins (`1 Front brake disc`, `2 Rear tyre`) and plain-English fault cards on the right. On mobile (`390 px`), `"Check this car"` now sits **directly below the plate input** (above the optional question chips) so forecourt users tap once without scrolling.
- **Better than today's page & rivals ([Motty](https://www.askmotty.co.uk/), [VehicleScore](https://vehiclescore.co.uk/)):** Beats Motty by proving the product visually on screen 1 with real fault pins and automotive icons instead of emojis; beats VehicleScore by staying calm, free, and plain-English with zero upsell funnels; adds the new below-the-fold sections (3 steps, What we check vs what we don't, Common questions, Footer).
- **Cost to build:** Low. Reuses `HomePage.tsx` and `SampleResult.tsx` directly, reordering `"Check this car"` above the optional question and adding static below-the-fold sections + footer.

## Direction B: Centred Forecourt Entry + Full-Width Sample Showcase
- **First 5 seconds:** Ultra-focused centred plate box + inline `"Check this car"` CTA (optional question tucked behind a `<details>` row), with the full-width Sample Fiesta showcase directly below.
- **Trade-off vs Direction A:** Slightly faster single-focus hero on desktop, but hides the live sample car slightly lower on smaller laptop screens.
- **Cost to build:** Low.

## Recommendation
**Choose Direction A (`Split Hero + Live Sample`)** so desktop visitors see both the plate input and the signature fault-pinned Fiesta on screen 1, while mobile users get the plate + `"Check this car"` immediately above the fold.
