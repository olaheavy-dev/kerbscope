# Kerbside Handover Document

**Repository:** https://github.com/olaheavy-dev/kerbside (Public, `olaheavy-dev` organisation)
**Local Workspace Path:** `/Users/olaheavy/source/code/portfolio/kerbside`
**Course Reference:** Production Agentic AI with .NET 10 & React (Rahul Sahay)

---

## 1. Product Summary

**Kerbside** is a UK-first, AI-native car buying and ownership advocate covering **used cars, new cars, mechanic quotes, and Consumer Rights Act 2015 protection**, organised around a persistent **Vehicle Case File** per car.

* **v1 Scope (Course Build):**
  1. UK Reg Plate Pre-Buy Audit (live DVLA VES + DVSA MOT History, ULEZ compliance, deterministic odometer clocking check, negotiation brief).
  2. Mechanic Quote Auditor (interactive line-item Quote Diff with live 20% VAT math and MOT cross-check).
  3. Dealer & Garage Dispute Shield (Consumer Rights Act 2015 0 to 30-day rejection & 31-day to 6-month repair rules, PCP/HP joint lender liability, HITL approval gate).
* **v2 Scope (Post-v1 Expansion):**
  4. New-Car PCP, HP & Lease Deal Auditor (APR, balloon GMFV, dealer Paint Protection & GAP add-on flags).
  5. BVRLA Lease Return Shield, Pre-MOT Prep, EV Companion, Insurance Renewal Auditor, and Selling Prep Pack.

---

## 2. Locked Technical & Visual Decisions

* **Backend:** ASP.NET Core (.NET 10), EF Core, PostgreSQL + `pgvector`, Docker Compose, Ollama (local) + OpenAI/Azure OpenAI (cloud).
* **Agentic Layer:** Multi-agent orchestration (MOT & History Analyst, Mechanic Quote Auditor, UK Consumer Rights Specialist, Advocate Drafter), 2 MCP servers (`uk-vehicle-data-mcp` + `car-verifier-mcp`), **Judge, Execute, Verify (JEV)** deterministic verifiers, durable Postgres case memory, and **Human-in-the-Loop (HITL)** approval gates.
* **Frontend & 3D:** React 19, TypeScript (strict), AG-UI streaming, **live Three.js (`@react-three/fiber` + `@react-three/drei`) from Day 1** with **6 stylised unbranded `.glb` body archetypes** (`hatchback`, `suv`, `saloon`, `estate`, `coupe`, `van`), dynamic DVLA paint tinting, and calibrated `hotspots.json` coordinates.
* **Design System (`docs/UNVIBE.md` + `docs/design-review/DESIGN_DIRECTION.md`):**
  * **Fonts:** `Onest` (all UI, headings, chat) + `JetBrains Mono` (UK plates, JEV formulas, tabular numbers). Zero banned fonts.
  * **Themes:** Matte Obsidian Dark default (`#111215`) + Cool Chalk Light parity (`#F6F7F9`); high-contrast solid white pill CTAs in dark mode and British Racing Green (`#0F5132`) in light mode; UK Plate Yellow (`#F5B800`) reserved strictly for the number plate.
  * **Spatial Shell (Approved Page 1 v5.1):** Gemini-inspired dark collage Idle Home (collapsible left rail with `Sheffield, UK` local context, floating automotive cards, single heading with no subtitle, full-pill plate composer, floating bottom pill dock) transitioning smoothly into a Round-inspired **40% / 60% spatial split** (sidebar auto-collapses; right 60% renders the full-height 3D Car Showroom with a **docked 3-column detail tray below the car** so nothing overlaps the 3D car; every AI response uses structured chat widgets).

---

## 3. Repository & Documentation Inventory (All Committed on `main`)

| File | Purpose |
| :--- | :--- |
| `README.md` | Public project overview and Week 0 quickstart |
| `AGENTS.md` | Shared AI agent rules (public hygiene, JEV legal accuracy, Unvibe rules, no dashes, no agent attribution, structured options) |
| `LICENSE` | All rights reserved (`Copyright (c) 2026 Sunkanmi Olawuwo`) |
| `.env.example` | Placeholders for DVLA VES, DVSA MOT v6 OAuth 2.0, Ollama/OpenAI, and Postgres |
| `docs/PRODUCT_BLUEPRINT.md` | Market research, UK competitive analysis, 3D direction, and monetisation path |
| `docs/PHASE1_BUILD_PLAN.md` | Course-to-product module map, Postgres/`pgvector` ER schema, MCP contracts, multi-agent roster |
| `docs/DESIGN_SYSTEM.md` | Token and component architecture notes |
| `docs/UNVIBE.md` | The 11 design house rules and finish checklist |
| `docs/design-review/DESIGN_DIRECTION.md` | Shared visual rules accumulated across `/product-design-review` |
| `docs/design-review/page-1-home/REVIEW.md` | **APPROVED** Page 1 v5.1 design review spec |
| `docs/design-review/page-1-home/proposed.html` | Approved interactive HTML reference (Idle, Multi-Turn, PCP, Loading, Dark/Light) |
| `docs/design-review/page-1-home/assets/hero-car-cutout.webp` | True-alpha transparent WebP 3D hatchback cutout fallback |
| `docs/design-review/page-1-home/renders/` | 24 Playwright-verified Light & Dark renders (390, 768, 1440 px; 0 overflow, 0 sub-44 px targets) |

---

## 4. GOV.UK API Application Status

* **DVLA Vehicle Enquiry Service (VES):** Application filled (`sunkanmiolawuwo.gas@gmail.com`, `olaheavy-dev`, `New service or product`, test environment `Yes`, `1000/month`). Key (`x-api-key`) arrives by email in a few working days.
* **DVSA MOT History API (v6):** Application filled to final review page (`sunkanmiolawuwo.gas@gmail.com`, `olaheavy-dev`, `Founder & Software Engineer`, `Software company`, `Members of the public`, `100 to 1,000/month`, all 3 consumer MOT options). Credentials (`x-api-key` + OAuth 2.0 `client_id`, `client_secret`, `scope`, `token_url`) arrive within up to 5 working days.
* **Offline Strategy:** Build Issue #5 with a mock fixture flag so development starts immediately without waiting on GOV.UK emails.

---

## 5. GitHub Issues Roadmap (`olaheavy-dev/kerbside`)

* **#1** `chore: Week 0 GOV.UK API keys, RAG seed pack, and 6 car .glb archetypes`
* **#2** `feat: Phase 1.1 .NET 10, React 19, Postgres/pgvector Docker stack and UK plate hero`
* **#3** `feat: Phase 1.2 Live Three.js 3D Car X-Ray canvas with 6 archetypes and DVLA colour tint`
* **#4** `feat: Phase 1.3 Grounded pgvector RAG pipeline (CRA 2015, MOT manual, UK repair benchmarks)`
* **#5** `feat: Phase 1.4 MCP tool servers (DVLA VES, DVSA MOT History, OBDb and JEV verifiers)`
* **#6** `feat: Phase 1.5 Multi-agent orchestration, durable Vehicle Case File and AG-UI telemetry`
* **#7** `feat: Phase 1.6 Mechanic Quote Document X-Ray and CRA 2015 HITL Approval Gate`
* **#8** `feat: Phase 1.7 Prompt-injection guardrails, evaluation suite and production Docker deploy`
* **#9** `feat: implement approved Page 1 v5.1 spatial AI workspace shell in React 19`

---

## 6. Recommended First Action in the New Workspace

Open `/Users/olaheavy/source/code/portfolio/kerbside` as your active workspace and either:
1. **Start Coding (Issue #2 + #9):** Scaffold the `.NET 10 + React 19 + Postgres/pgvector` Docker Compose stack and implement the approved Page 1 v5.1 React shell alongside Module 1 of the course.
2. **Continue Design Reviews:** Run `/product-design-review` for **Page 2 (Vehicle Case File & Live Three.js 6-Archetype 3D Stage)** on branch `design/page-2-case-file`.
