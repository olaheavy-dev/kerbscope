# Page 5 Design Review: Recovery, Empty & Loading States (v1.0)

**Status:** `APPROVED`
**Scope:** First-class brand recovery, empty, and loading states covering `not-found.tsx` (`404 ERR` UK plate + transparent 3D car cutout), `error.tsx` / `global-error.tsx` (`PIT STOP` calm recovery with trace reference and retry button), `/garage` Empty State (quick-start sample plates `YP17 KRI`, `LD21 VWI`, `MK15 CLI`), and `loading.tsx` (Zero-CLS skeleton matching Page 2's exact geometry with `prefers-reduced-motion` static fallback).
**Target Prototype:** `docs/design-review/page-5-recovery-loading/proposed.html`
**Shared Cutout Asset:** `docs/design-review/page-1-home/assets/hero-car-cutout.webp`
**Verified Renders:** `docs/design-review/page-5-recovery-loading/renders/` (12 captures across 390, 768, and 1440 px in Dark and Light, covering `404`, `error`, `empty`, and `loading`)

---

## Inherited & New Visual Rules

1. **First-Class Brand Recovery Moments:** `404` (`404 ERR` UK plate) and `error` (`PIT STOP` UK plate) use the same flat matte stage (`UNVIBE.md` Rule 8) and transparent car cutout as the primary product rather than bare browser/framework error screens.
2. **Zero-CLS Skeleton Parity:** `loading.tsx` reserves the exact pixel heights and 3-column/60-40 grid tracks of Page 2 so content never jumps when live data resolves.
3. **Reduced Motion Safety:** Skeleton opacity pulse stops cleanly (`animation: none`) under `prefers-reduced-motion: reduce`.
4. **Balanced Recovery Typography:** `text-wrap: balance` prevents orphan words on centred headings and helper paragraphs across all viewports.

## Automated & Visual Verification

- **Horizontal overflow:** `0` failures across 390, 768, and 1440 px in Dark and Light (`scrollWidth === innerWidth`).
- **Minimum touch/click targets:** `0` sub-44 px targets across every tab, recovery CTA, and link.
- **Visual inspection pass:** Caught and fixed orphan words (`audit.`, `now.`) on centred 404 and Error recovery copy using `text-wrap: balance`.
