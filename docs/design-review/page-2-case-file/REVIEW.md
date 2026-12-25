# Page 2 Design Review: Vehicle Case File & Live 6-Archetype 3D Stage (v1.0)

**Status:** `APPROVED`
**Scope:** Durable Vehicle Case File (`/cases/[reg]`) with full-width 6-archetype 3D showroom, zero-overlap docked 3-column inspection tray, JEV odometer sparkline and walk-away clocking alert, expandable DVSA MOT history ledger, DVLA official record, and grounded OGL 3.0 citations.
**Target Prototype:** `docs/design-review/page-2-case-file/proposed.html`
**Shared Cutout Asset:** `docs/design-review/page-1-home/assets/hero-car-cutout.webp`
**Verified Renders:** `docs/design-review/page-2-case-file/renders/` (8 captures across 390, 768, and 1440 px in Dark and Light, plus the clocked walk-away state; they show the old sample plates, see #180)

---

## Inherited & New Visual Rules

1. **Full Continuity With Page 1 v5.1:** Matte Obsidian Dark default (`#111215`) and Cool Chalk Light parity (`#F6F7F9`), `Onest` display/body typography paired with `JetBrains Mono` for UK plates, mileage, and OGL 3.0 clause IDs.
2. **Zero-Overlap 3D Archetype Stage:** Full-width rounded inset stage featuring the 6-archetype selector (`Hatchback`, `Saloon`, `SUV`, `Estate`, `Coupe`, `Van`), camera angle pills (`3/4 Hero`, `Front Axle`, `Underbody X-Ray`), interactive hotspot pins, and the docked 3-column inspection tray directly below the car.
3. **Real Backend Fixture Data Only:** All three interactive sample cases (`YP17 KRI`, `LD21 VWI`, `MK15 CLI`) pull their exact specs, MOT dates, odometer figures, and defect strings from `MockVehicleDataProvider.cs`.
4. **Asymmetric 60/40 Case Ledger:** Left 60% pairs the JEV odometer progression sparkline and tabular rows with an expandable `<details>` DVSA MOT history ledger; right 40% holds the DVLA official record card and grounded Case File Actions.
5. **Walk-Away Clocking Banner:** When JEV detects an odometer drop (`MK15 CLI`, `-23,500 mi`), a high-contrast danger banner surfaces immediately above the 3D stage and the sparkline switches to danger styling.

## Automated & Visual Verification

- **Horizontal overflow:** `0` failures across 390, 768, and 1440 px in Dark and Light (`scrollWidth === innerWidth`).
- **Minimum touch/click targets:** `0` sub-44 px targets across every button, tab, link, and `<summary>` control.
- **Visual inspection pass:** Caught and fixed a 3-point sparkline dot rendering on 2-test vehicles (`MK15 CLI` and `LD21 VWI`); re-rendered and verified clean.
- **Reduced motion:** All transitions collapse to `0.01 ms` under `prefers-reduced-motion: reduce`.
