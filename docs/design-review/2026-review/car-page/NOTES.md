# Car Page Mock-ups (#192)

**Date:** 25 December 2026
**Status:** Owner approved **Hybrid (Direction A + B docked 4-metric bar, preserving all existing `Icons.tsx` part icons, `View in 3D`, and view tabs)** on 25 December 2026
**Colour:** this mock-up is history and keeps the green of its day. The site is royal blue ([0009](../../../decisions/0009-royal-blue-main-colour.md))
**Issue:** [#192](https://github.com/olaheavy-dev/kerbscope/issues/192) (under Epic [#198](https://github.com/olaheavy-dev/kerbscope/issues/198))
**Mock-ups:** [direction-a.html](direction-a.html) and [direction-b.html](direction-b.html) (interactive across all 8 required states and both light/dark themes, using the approved **Direction A Spotlight Reveal Badge** logo).

## Requirements & carried-over #64 points met
- **Named parts on the car:** Every marker on the car shows both its number and part name (for example `1 Front brake disc`, `2 Front suspension`, `1 Rear sill corrosion (retest)`), not bare numbers.
- **No cut-off plate at 768 px:** The UK plate badge uses `flex-shrink: 0; white-space: nowrap` in a wrapping header so it never clips at `768 px` or `360 px`.
- **No empty space beside the question box or on clean cars:** "Ask about this car" spans full width cleanly, and clean cars (`LD21 VWI`) display the 4 core checks beside the car picture instead of an empty left column.
- **Clear route to Garage Quote:** Both the header and the Forecourt Toolkit include a direct `Check a garage quote` action.
- **All 8 states covered:** `with-faults` (`YP17 KRI`), `good-car` (`LD21 VWI`), `mileage-drop` (`MK15 CLI`, surfacing the 18 June 2026 major sill corrosion fail that passed on retest 2 days later), `partial-records` (DVLA loaded, DVSA unavailable), `van` (`VN14 VNI`, ULEZ unknown for vans with TfL prompt), `loading` (exact-geometry zero-CLS skeleton), `not-found` (`ZZ99 ZZI` with UK plate format help), and `error`.

---

## Direction A: Showroom & Forecourt Handbook *(Recommended)*

- **What a driver understands in 5 seconds:** One plain-English verdict banner at the top, followed immediately on desktop by the car illustration with named part markers right beside the plain-English fault cards (or core checks on a clean car). Below that, three distinct chapters replace the current 7-card stack: **Forecourt Toolkit** (seller questions, price-talk points, before the next MOT, and Garage Quote hand-off), **Mileage Over Time & Other Checks** (visible inline sparkline), and **Ask About This Car & Official Records**.
- **Better than today's page:** Fixes the empty desktop void on `LD21 VWI`, names parts directly on the car pins, surfaces recent failed-then-retested major faults on `MK15 CLI`, makes the mileage trend visible without opening an accordion, removes the empty space beside "Ask about this car", and gives a clear path to Garage Quote.
- **Better than the closest rivals ([AutoAid](https://auto-aid.app/used-car-check) and [VehicleScore](https://vehiclescore.co.uk/), seen 25 December 2026):** Beats AutoAid by giving a clear overall buying verdict and visualising faults directly on the car; beats VehicleScore by replacing an opaque `x/999` score with dated, plain-English buyer questions and honest non-checked disclosures.
- **Cost to build:** Low to medium. Reuses existing `VehicleAuditResponse` fields, existing car WebPs, existing 3D stage trigger, and adds a lightweight inline SVG mileage chart plus named pin chips. Zero new packages or paid AI calls.

## Direction B: Editorial Inspection Dossier

- **What a driver understands in 5 seconds:** Centred wide car showcase directly underneath the verdict banner with a docked 4-metric bar (`Mileage`, `MOT`, `Tax`, `ULEZ`), followed by a single-column vertical flow (`max-width: 980 px`).
- **Trade-off vs Direction A:** Very calm and symmetrical on clean cars and phones, but on desktop (`1440 px`) the plain-English fault explanations sit below the fold beneath the car image instead of side by side with the pins.
- **Cost to build:** Low (pure CSS/layout refactor of existing components).

## Recommendation
**Choose Direction A (`Showroom & Forecourt Handbook`)** so desktop drivers can read each plain-English fault card right beside the named pins on the car, while tablet (`768 px`) and mobile (`390 px`) stack cleanly with zero overflow.
