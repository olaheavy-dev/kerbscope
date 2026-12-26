# Kerbscope: Product, Market & 3D Design Blueprint

> What we build first is in [Product direction](planning/product-direction.md). This page is the long list of ideas.

**Kerbscope** is a UK-first, AI-native car buying and ownership advocate covering **used cars, new cars, mechanic quotes, and Consumer Rights Act 2015 protection**, built on the **Production Agentic AI (.NET 10 + React 19)** architecture.

---

## 1. Visual Concept Showcase (Warm 3D Automotive Direction)

The visual identity blends **warm, approachable everyday consumer design (bright alabaster studio, soft sage, pearl cream, and UK plate amber)** with **tactile 3D X-ray clarity**. Instead of generic chat bubbles, cars are the hero of the experience: friendly frosted-glass cutaways, illuminated mechanical callouts, and clear verification overlays make invisible AI reasoning feel instantly trustworthy.

### Warm Studio 3D Hero (Light Mode Default)
![Kerbscope Warm Studio 3D Hero](assets/hero-car-warm-3d.jpg)

### Isometric 3D Document X-Ray (Mechanic Quote & PCP Deal Auditor)
![Kerbscope Isometric 3D Document X-Ray](assets/quote-xray-3d.jpg)

### Dark Mode Variant (Obsidian 3D Car X-Ray)
![Kerbscope Obsidian Dark Mode 3D Car X-Ray](assets/hero-car-dark-3d.jpg)

### Sculptural 3D Buyer Shield (Consumer Rights Act 2015 & New-Car Protection)
![Kerbscope Sculptural 3D Buyer Shield](assets/buyer-shield-3d.jpg)

### How We Bring 3D Cars to Life in the Web App
1. **Interactive 3D Vehicle X-Ray Canvas (React Three Fiber / Three.js + 6 Body Archetypes):**
   * Six unbranded car shapes (`hatchback`, `suv`, `saloon`, `estate`, `coupe`, `van`), with drawings for the estate and van and realistic models for the other four, dynamically tinted to the car's real DVLA paint colour.
   * When the DVSA MOT API returns advisories (for example, *"Nearside front brake disc worn"* or *"Rear suspension bush perished"*), **interactive 3D hotspot pins** glow directly on that zone of the car (amber for advisories, red for major/dangerous fails, emerald for clean pass).
   * Clicking a hotspot smoothly orbits the camera to that wheel/axle and highlights the matching MOT record and estimated UK repair range.
2. **Tactile UK Number Plate Hero Input:**
   * The landing page centres on an authentic UK registration plate input (amber-yellow plate surface, UK blue side band, bold plate typography) that auto-formats (`AB12 CDE`) as you type.
   * Submitting triggers a sleek **live telemetry sweep** across the 3D car as MCP tools fetch live DVLA VES and DVSA MOT data.
3. **Split-Screen "Document X-Ray" for Quotes & Finance Sheets:**
   * Uploading a garage quote or PCP finance PDF opens a split view: the uploaded document on the left, the AI audit on the right.
   * Clicking any flagged item highlights the exact line on the document and pulses the corresponding area on the 3D car preview.
4. **Expandable "JEV Verified" Stamps & HITL Approval Gates:**
   * Every deterministic calculation (20% VAT math, mileage clocking check, ULEZ compliance, PCP total payable, CRA 2015 30-day vs. 6-month window) carries an expandable **Verified by JEV** badge showing the exact formula and source citation.
   * High-stakes outputs (dealer negotiation emails, mechanic pushback scripts, CRA 2015 rejection letters) transition into a dedicated **Human-in-the-Loop (HITL) Approval Card** with inline statutory citations before anything is exported or sent.
5. **Graceful Performance & Accessibility:**
   * Show the static picture with clickable hotspots first, and open 3D only on request. With `prefers-reduced-motion`, the 3D car turns without gliding.
   * Support both **Warm Alabaster Light** (default) and **Soft Warm Charcoal Dark** equally.

---

## 2. UK Market Research & Why Kerbscope Wins in the AI Era

### Competitive Landscape
| Category | Existing UK Players | What They Do Well | Where They Fall Short |
| :--- | :--- | :--- | :--- |
| **Static History Checkers** | GOV.UK, TotalCarCheck, VehicleScore, carVertical, HPI Check | Fast reg lookup, MOT logs, paid finance/write-off checks, salvage photos (carVertical). | Dump raw text or a black-box score (0 to 999) and stop. Zero help negotiating, auditing quotes, or handling disputes. |
| **Garage Marketplaces** | ClickMechanic, WhoCanFixMyCar | Fixed mobile repair pricing or competitive garage bidding. | Built for *booking* jobs, not auditing an existing suspicious quote or defending your rights. |
| **First-Wave AI Wrappers** | AI Pocket Mechanic, VehicleScore AI Mechanic, Wrenchly, CarLook AI | Quick single-prompt quote scans or conversational search. | Stateless wrappers easily replaced by pasting text into ChatGPT; no deterministic verification or persistent case file. |

### How the Changing AI Landscape Creates Our Moat
Generic chatbots can already summarise a pasted MOT or explain basic UK car law. Kerbscope wins by delivering what a prompt window cannot:
1. **Live Ground Truth via MCP:** Real-time UK DVLA VES + DVSA MOT history + Euro/ULEZ status pulled automatically from a reg plate.
2. **Deterministic Verification (JEV):** Zero LLM guesswork on odometer rollbacks, 20% VAT/labour math, PCP APR/balloon totals, or **Consumer Rights Act 2015** statutory windows.
3. **Persistent Vehicle Case File (Durable Memory):** Connects pre-buy MOT advisories, the purchase invoice, a mechanic quote 5 weeks later, and a formal dealer dispute into one continuous timeline.
4. **Actionable, Human-Approved Artefacts (HITL):** Generates ready-to-send negotiation briefs, mechanic challenge checklists, and cited CRA 2015 letters, gated behind explicit human approval.

---

## 3. Product Scope: Used Cars, New Cars & Expansion Modules

Everything lives inside a single **Vehicle Case File** (keyed by UK Reg Plate or New-Car Build/Quote).

### Phase 1: Core v1 MVP (Build Alongside the Course)
1. **Reg Plate Pre-Buy Audit:** Live DVLA VES + DVSA MOT lookup, interactive MOT & Mileage Timeline with deterministic clocking detection, ULEZ verdict, and seller negotiation brief.
2. **Mechanic Quote Auditor:** Upload a photo/PDF of a garage quote, cross-check against real DVSA MOT history + UK benchmark labour/parts ranges (RAG) + deterministic 20% VAT math, and generate sharp garage challenge questions.
3. **Dealer & Garage Dispute Shield (CRA 2015):** Evaluate purchase date, seller type (dealer vs. private), payment method (cash, credit card Section 75, PCP/HP finance), cite exact CRA 2015 & Motor Ombudsman rules, verify eligibility deterministically via JEV, and pause at a HITL Approval Card before exporting a formal letter.

### Phase 2: New Cars & Ownership Expansion
4. **New-Car PCP, HP & Lease Deal Auditor:** Audits dealer finance PDFs (APR, deposit, GMFV balloon payment, excess mileage, admin fees) and flags overpriced dealer add-ons (GAP insurance, paint protection, alloy cover).
5. **PCP / Lease End-of-Term Shield:** Audits lease-return damage charges against **BVRLA Fair Wear & Tear** guidelines and compares hand-back vs. refinance vs. private sale.
6. **Pre-MOT Prep & Service Planner:** Predicts upcoming MOT risks from past advisories and mileage trends.
7. **EV Buyer's Companion:** Real-world winter/summer range, 8-year battery warranty checks, charging cost comparison, and UK VED road tax.
8. **Insurance Renewal & Selling Prep Pack:** Audits renewal fine print and turns clean MOT/service history into a buyer-ready selling dossier.

---

## 4. Free UK Data Strategy & Monetisation Path

* **Zero-Cost Live Core:** Register free keys on GOV.UK for **DVLA VES** and **DVSA MOT History** (cache lookups in Postgres to respect rate limits). Pair with open-source **OBDb** diagnostic fault codes and curated UK legal/MOT RAG documents.
* **Optional Paid Upgrades Later:** Plug in **One Auto API** or **UK Vehicle Data (UKVD)** behind an MCP tool for paid HPI finance, stolen, and Cat S/N write-off checks.
* **Product Monetisation (If Launched):** everything built today stays free. One paid extra is planned: a full check for finance, stolen and write-off records. The prices and the reason are in the [decisions list](decisions/README.md) (25 December 2026, #200). This replaces the earlier idea of charging for quote checks and letters.
