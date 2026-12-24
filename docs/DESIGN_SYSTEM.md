# Kerbside Design System

**Design Philosophy:** A Claude-calibre conversational AI workspace infused with warm British consumer craft and automotive swagger. Calm editorial typography on the left, live interactive 3D automotive X-Ray and Document X-Ray artifacts on the right.

---

## 1. Visual Mockups (Warm Alabaster Light Mode Default)

* **Screen 1 (Home / Plate-First Chat Entry):** `docs/design/screen-1-home.jpg`
* **Screen 2 (Split Canvas: Chat + Live 3D Car X-Ray Stage):** `docs/design/screen-2-split-stage.jpg`
* **Screen 3 (Mechanic Quote Document X-Ray + HITL Approval Gate):** `docs/design/screen-3-quote-hitl.jpg`
* **Clickable Interactive Prototype:** `docs/design/prototype.html`

---

## 2. Design Tokens (CSS Custom Properties)

Every colour, surface, radius, shadow, and motion curve lives in tokens so Light and Dark modes stay equally finished.

```css
:root {
  /* Light Mode: Warm Alabaster Consumer Studio (Default) */
  --bg-canvas: #faf8f5;
  --bg-surface: #ffffff;
  --bg-subtle: #f3efe9;
  --bg-elevated: #ffffff;
  --border-subtle: #e7e1d8;
  --border-strong: #d4cbc0;

  --ink-primary: #1c1917;
  --ink-secondary: #57534e;
  --ink-muted: #78716c;

  /* Automotive & Semantic Accents */
  --plate-yellow: #f5b800;
  --plate-yellow-soft: #fef7d6;
  --plate-blue: #1d4ed8;
  --plate-ink: #111827;

  --status-verified: #15803d;
  --status-verified-bg: #dcfce7;
  --status-advisory: #b45309;
  --status-advisory-bg: #fef3c7;
  --status-risk: #b91c1c;
  --status-risk-bg: #fee2e2;

  /* Typography */
  --font-display: "Instrument Serif", Georgia, serif;
  --font-sans: "Plus Jakarta Sans", "Inter", system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;

  /* Radii & Shadows */
  --radius-sm: 8px;
  --radius-md: 14px;
  --radius-lg: 20px;
  --radius-pill: 9999px;

  --shadow-card: 0 2px 12px rgba(28, 25, 23, 0.05), 0 1px 2px rgba(28, 25, 23, 0.04);
  --shadow-composer: 0 12px 32px rgba(28, 25, 23, 0.08), 0 2px 6px rgba(28, 25, 23, 0.04);

  /* Motion */
  --ease-spring: cubic-bezier(0.22, 1, 0.36, 1);
  --dur-fast: 160ms;
  --dur-base: 280ms;
}

[data-theme="dark"] {
  /* Dark Mode: Soft Warm Charcoal Cockpit */
  --bg-canvas: #161514;
  --bg-surface: #1f1d1b;
  --bg-subtle: #282522;
  --bg-elevated: #24221f;
  --border-subtle: #332f2b;
  --border-strong: #46403a;

  --ink-primary: #f5f2ed;
  --ink-secondary: #bdb5ab;
  --ink-muted: #8c847a;

  --plate-yellow: #f5b800;
  --plate-yellow-soft: rgba(245, 184, 0, 0.14);
  --status-verified: #4ade80;
  --status-verified-bg: rgba(74, 222, 128, 0.14);
  --status-advisory: #fbbf24;
  --status-advisory-bg: rgba(251, 191, 36, 0.14);
  --status-risk: #f87171;
  --status-risk-bg: rgba(248, 113, 113, 0.14);

  --shadow-card: 0 4px 20px rgba(0, 0, 0, 0.28);
  --shadow-composer: 0 16px 40px rgba(0, 0, 0, 0.42);
}
```

---

## 3. Core Layout Architecture (Claude-Style Split Canvas)

1. **Navigation Rail (240 px collapsible on desktop, drawer on mobile):**
   * Brand wordmark (**Kerbside**), "+ New Car Check", saved **Vehicle Case Files** (each showing mini UK reg badge + car make/colour dot), and Light/Dark theme switch.
2. **State A: Home / Plate-First Entry (Centred Single Column, max-width 760 px):**
   * Warm 3D car hero stage above the composer.
   * Editorial greeting headline (*"Look under the bonnet before you spend a penny."*).
   * **Plate-First Chat Composer:** Integrates a tactile UK yellow reg-plate input pill (`UK | AB12 CDE`) directly inside the left side of the prompt box, alongside natural-language chat input and a file-upload button for garage quotes or PCP PDFs.
   * Three one-click demo chips (*Clean 2021 VW Golf*, *Clocked 2017 Fiesta with Rust*, *£840 Garage Quote Audit*).
3. **State B: Active Split Canvas (Desktop >= 1024 px):**
   * **Left Column (46% width):** Calm conversational thread with AG-UI streaming tool pills, expandable **Verified by JEV** badges, inline Risk/Leverage summary cards, and tactile **HITL Approval Cards**.
   * **Right Column (54% width):** Elevated **Dynamic Automotive Stage** with 3 tabs controlled by the active conversation turn:
     1. **3D X-Ray:** Live React Three Fiber canvas (a realistic hatchback model and 5 body shapes drawn in code, DVLA paint tint, clickable glowing MOT hotspots).
     2. **MOT & Mileage:** Odometer timeline chart (flags clocking drops in red) + chronological pass/fail/advisory list.
     3. **Document X-Ray:** Split-highlighted garage quote or PCP finance sheet synced to chat findings.

---

## 4. Signature Components & Interaction Swagger

* **UK Reg Plate Pill:** Authentic UK amber background (`#F5B800`), bold black uppercase monospace (`letter-spacing: 0.08em`), deep blue left band with `UK` badge, auto-formats `AB12CDE` to `AB12 CDE` as you type.
* **AG-UI Telemetry Pill Rail:** Compact horizontal chips above each assistant message (`DVLA VES` -> `DVSA MOT (7 tests)` -> `JEV Verified`). Clicking expands the raw grounded payload/citation without cluttering the conversation.
* **JEV Verification Stamp:** Subtle emerald pill (`Verified by JEV`) beside every high-stakes figure (ULEZ status, mileage delta, 20% VAT math, CRA 2015 day-count window). Clicking reveals the exact deterministic rule.
* **HITL Approval Card:** Paper-textured elevated card inside the chat stream with an amber left accent bar, inline statutory/MOT citation pills, editable letter text, and two clear actions: **Approve & Copy / Export** (primary) or **Request Revision** (secondary).
* **Reduced Motion & Accessibility:** WCAG 2.2 AA contrast in both themes, full keyboard focus rings, zero horizontal scroll at 375 px, and the static picture with 2D hotspots first. 3D opens on request, and turns without gliding when `prefers-reduced-motion: reduce` is active.
