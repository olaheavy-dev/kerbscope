# Page 1 Design Review: Home & Spatial Conversational Workspace (v5.1)

> **Replaced on 25 December 2026.** The home page is now one chat. See [the chat plan](../../superpowers/plans/2026-12-25-chat-home.md).

**Status:** `APPROVED`. The idle home part (left rail, tilted cards, bottom bar, no intro line) was replaced by #124 on 25 December 2026. See [Design direction](../DESIGN_DIRECTION.md).
**Approved Scope:** Gemini-inspired dark obsidian collage Idle Home + Round-inspired 40/60 spatial split + docked below-car 3D detail tray + structured chat widgets + Light/Dark parity.
**Target Prototype:** `docs/design-review/page-1-home/proposed.html`
**Bespoke Cutout Asset:** `docs/design-review/page-1-home/assets/hero-car-cutout.webp`
**Verified Renders:** Removed in #180 (replaced by `docs/design-review/2026-review/` and chat-first #258; pre-#137 renders showed old sample plates; git keeps the history).

---

## Locked Visual & Interaction Rules Added to Shared Design Direction

1. **Idle Home (Gemini-Inspired):** Matte obsidian dark cockpit default (`#111215`) with Cool Chalk light parity (`#F6F7F9`), collapsible left rail (`New check`, `Quote audits`, `New-car PCP`, `CRA 2015 rights`, `Recent checks`, `Sheffield, UK` local context, user profile), floating automotive collage cards, single-line display heading (`"What car are we checking today?"`, no explanatory subtitle), full-pill composer with embedded UK yellow reg plate + circular `↑` send button, and floating bottom pill dock (`Ask / Garage / Quotes / PCP / Rights`).
2. **Active Spatial Split (Round-Inspired 40% / 60%):** Sidebar auto-collapses when entering an active chat. Left 40% holds the conversation column with minimal top bar (`<` back, clickable reg/car title picker, theme toggle, `+` new check) and full-pill bottom follow-up composer. Right 60% renders the full-height rounded inset 3D Car Showroom stage.
3. **Zero Overlap on 3D Car:** Clicking a 3D car pin or chat row updates a **3-column docked detail tray directly below the 3D car** (`Official MOT text`, `UK Garage Benchmark`, `Odometer JEV Sparkline`, `Ask Kerbscope` pill, and `×` collapse) rather than overlaying the car.
4. **Structured Chat Widgets:** Every AI turn uses purposeful widgets (overlapping-badge `Used N tools` accordion, `Verdict Widget` with key metrics, hairline-separated interactive `Keep / Removed` quote diff rows with live 20% VAT recalculation, and `Action Draft Card` with full-width solid pill CTA).
5. **Typography & Verification:** `Onest` (all UI, headings, and chat) + `JetBrains Mono` (UK plates, JEV formulas, tabular figures). Verified with **0 horizontal overflow failures** and **0 sub-44 px tap targets** across 390, 768, and 1440 px in Dark & Light.
