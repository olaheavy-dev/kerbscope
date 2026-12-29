# Kerbscope Logo Directions (#206)

**Date:** 25 December 2026
**Status:** Owner approved **Direction A (`Spotlight Reveal Badge`)** on 25 December 2026
**Issue:** [#206](https://github.com/olaheavy-dev/kerbscope/issues/206) (under Epic [#198](https://github.com/olaheavy-dev/kerbscope/issues/198))
**Showcase:** [showcase.html](showcase.html)
**Changed on 25 December 2026:** the owner asked for a darker car in the light logo. It is now `#092218`, the same as in the dark logo, so the car is easier to see on the green badge.
**Changed on 29 December 2026:** the owner chose royal blue for the main colour and the logo ([0009](../../../decisions/0009-royal-blue-main-colour.md)). The shapes stay. The badge is `#23479E`, or `#2F63D8` in dark mode, with a `#DBE5FE` beam (6.8:1 and 4.3:1) and a `#0A1838` car (13.9:1 on the beam). `lockup-royal-blue-light.svg` and `lockup-royal-blue-dark.svg` have these colours, for mock-ups. The other files in this folder and the contrast below are the first version, in green. The figures below were worked out again on that day, and five of them changed.

## Design constraints met by all three directions

- **Original car + spotlight concept:** Each direction pairs a sculpted **side-profile car** parked at the **kerb** with a crisp geometric **spotlight** (shining a light on what matters before you buy).
- **Wordmark font & licence:** The wordmark `"Kerbscope"` is set in **Onest Bold** (weight `700`, tight `-0.022em` tracking), licensed under the **SIL Open Font License 1.1** (commercial use permitted), and converted completely into static SVG `<path>` outlines so every SVG renders identically with no font dependency.
- **Avoided clichés:** No magnifying glass over a car, no tick inside a shield, no speedometer, no gradients, and none of the front-facing car outlines used by UK rivals.
- **Verified contrast (WCAG 2.2 AA, minimum 3:1 for non-text graphics):**
  - Light primary `#0F5132` (British Racing Green) on `#F6F7F9` Cool Chalk: **8.7:1** (on `#FFFFFF`: **9.4:1**).
  - Spotlight tint `#D1FAE5` inside `#0F5132` (Direction A light): **8.3:1**.
  - Dark primary `#34D399` (Racing Emerald) on `#111215` Matte Obsidian: **9.7:1** (on `#1C1F25`: **8.6:1**).
  - Dark car cutout `#092218` inside `#ECFDF5` spotlight (Direction A dark): **15.9:1**.
  - One-colour `#111827` on `#FFFFFF`: **17.7:1**; `#FFFFFF` on `#111827`: **17.7:1**.

---

## The three directions

### Direction A: Spotlight Reveal Badge *(Recommended)*

- **Files:** `direction-a-symbol-{light,dark,mono}.svg`, `direction-a-lockup-{light,dark,mono,white}.svg`
- **What it means:** A wide diagonal spotlight cone sweeps from the top-right corner of a British Racing Green badge down to the kerb, literally illuminating a sleek side-profile car out of the dark surround. It tells Kerbscope's story in one glance: *shine a light on the car before you buy it.*
- **How it looks at 16 px:** Strongest of the three at `16 px`. The solid rounded-square badge anchors the browser tab on both light and dark chrome, and the high-contrast diagonal light cone + car silhouette remain unmistakable even at favicon scale.
- **How it differs from rivals:** Motty and VehicleScore have no symbol. AutoAid, Vehicle Smart, and Car Tax Check all use generic front-facing car outlines (two with checkmarks). The MOT Files uses a manila folder. None uses a diagonal spotlight beam revealing a side-profile car.

### Direction B: Spotlight Pool

- **Files:** `direction-b-symbol-{light,dark,mono}.svg`, `direction-b-lockup-{light,dark,mono,white}.svg`
- **What it means:** A precision circular spotlight aperture ring (with an optical entry notch at top-right) encircles a parked side-profile hatchback resting on a kerb baseline, like a torch beam isolating a car on a forecourt.
- **How it looks at 16 px:** Clean circular silhouette that pairs naturally with round social avatars and circular UI buttons. At `16 px`, the inner car silhouette is slightly smaller than Direction A because of the surrounding ring.
- **How it differs from rivals:** No UK car checker uses a circular optical aperture framing a side-profile car on a kerb.

### Direction C: Headlamp Beam

- **Files:** `direction-c-symbol-{light,dark,mono}.svg`, `direction-c-lockup-{light,dark,mono,white}.svg`
- **What it means:** An open, unboxed mark where a sculpted fastback car on the left projects a crisp angular spotlight wedge forward across the kerb line.
- **How it looks at 16 px:** Dynamic horizontal silhouette that fits page headers cleanly, though slightly wider and less compact than Direction A in square `16 px` tabs and circular avatars.
- **How it differs from rivals:** Uses a side-profile car casting a forward beam of light along the kerb rather than a static front-facing car icon.

---

## Recommendation

**Choose Direction A (`Spotlight Reveal Badge`).**

1. **Unmistakable at every size:** Owns `16 px` browser tabs, `180 px` phone icons, circular social avatars, mobile/desktop headers, photography overlays, and `16:9` video end-cards without needing extra container chrome.
2. **Instant story:** Car + spotlight is understood in under a second with zero text needed.
3. **Unique in the UK market:** Completely distinct from every rival reviewed in [REVIEW.md](../REVIEW.md).
