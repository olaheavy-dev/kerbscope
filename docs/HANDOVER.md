# Kerbscope Handover Document

> **Snapshot from 22 December 2026.** The current handover is [`docs/planning/status.md`](planning/status.md). Read this file only for background.

**Repository:** https://github.com/olaheavy-dev/kerbscope (Public, `olaheavy-dev` organisation)
**Last Updated:** 2026-12-22
**Branch Baseline:** `main` at `5e14b58`
**Course Reference:** Production Agentic AI with .NET 10 & React (Rahul Sahay), adapted for `.NET 11` + Aspire 17.0.1 + Next.js 16 + React 19

---

## 1. Product Summary

**Kerbscope** is a UK-first, AI-native car buying and ownership advocate covering **used cars, new cars, mechanic quotes, and Consumer Rights Act 2015 protection**, organised around a persistent **Vehicle Case File** per car.

* **v1 Scope (Course Build):**
  1. UK Reg Plate Pre-Buy Audit (live DVLA VES v1 + DVSA MOT History v6, ULEZ compliance, deterministic odometer clocking check, grounded UK knowledge answers).
  2. Mechanic Quote Auditor (interactive line-item Quote Diff verified by canonical `JevVerifiers.VerifyQuoteMath` with live 20% UK VAT and removed-item savings).
  3. Dealer & Garage Dispute Shield (Consumer Rights Act 2015 `s.22` 0 to 30-day short-term right to reject & `s.23` up to 6-month repair or replace rules, PCP/HP joint lender liability, HITL approval gate).
* **v2 Scope (Post-v1 Expansion):**
  4. New-Car PCP, HP & Lease Deal Auditor (APR, balloon GMFV, dealer Paint Protection & GAP add-on flags).
  5. BVRLA Lease Return Shield, Pre-MOT Prep, EV Companion, Insurance Renewal Auditor, and Selling Prep Pack.

---

## 2. Current Architecture & Live Capabilities (On `main`)

* **Backend (`.NET 11.0.100` + Aspire 17.0.1 + PostgreSQL 17 / `pgvector`):**
  * `POST /v1/vehicles/audit`: Live GOV.UK **DVLA VES v1** (UAT & Production environments) + **DVSA MOT History v6** (OAuth 2.0 Client Credentials + `x-api-key`) HTTP clients wrapped in a bounded 24-hour `InMemoryVehicleResponseCache`, merging vehicle `model` from DVSA when DVLA omits it, redacting registration paths in OpenTelemetry spans and HTTP client logs, and exposing explicit `provenance`. Falls back to `MockVehicleDataProvider` only when neither live provider is configured; never mixes live and mock data.
  * `GET /v1/vehicles/sample-cars`: the plates of the made-up cars, or an empty list when a DVLA or DVSA key is set.
  * `POST /v1/verifiers/quote-math`: Canonical deterministic `JevVerifiers.VerifyQuoteMath` (20% UK VAT, subtotal, VAT, total, and unmatched savings).
  * `POST /v1/verifiers/cra-window`: Canonical deterministic `JevVerifiers.VerifyCraEligibility` (Consumer Rights Act 2015 `s.2`, `s.9`, `s.19`, `s.20`, `s.22`, `s.23`).
  * `POST /v1/knowledge/search`: Deterministic hybrid RRF retrieval (`MarkdownRagChunker`, `HybridRrfRanker`, `SeedCorpusKnowledgeStore`) over 8 OGL 3.0 UK primary-source documents in `backend/data/rag-seed/` (ADR 0004).
  * **Automated Verification:** 38/38 xUnit unit tests + 12/12 Reqnroll BDD acceptance scenarios passing on `net11.0`.
* **Frontend (`Next.js 16` + `React 19` + `Tailwind CSS v4`):**
  * **Page 1 v5.1 Complete (Issue #9 closed via PRs #35, #36, #37, #38):** Matte Obsidian Dark (`#111215`) default + Cool Chalk Light (`#F6F7F9`) toggle, self-hosted `Onest` + `JetBrains Mono` fonts (`font-src 'self'` CSP clean), Idle Home workspace with collapsible rail and accessible mobile drawer, responsive 40% / 60% Active Split (side by side from `768 px` upward, 3D Showroom first on mobile `< 768 px`), crisp 1.75 px stroke icon library (`Icons.tsx`), studio-lit 3D car cutout with interactive zone-mapped MOT defect pins, 4 official spec tiles (`Powertrain`, `CO2 · Euro`, `Engine`, `Road Tax`), docked MOT & Odometer JEV sparkline inspection panels, Open Government Licence v3.0 attribution, canonical 20% VAT quote verifier, and grounded UK knowledge follow-ups.
  * Server-side `/api/[...path]` proxy keeps GOV.UK credentials strictly off the browser.
  * **Automated Verification:** 65/65 Vitest unit tests + 17/17 Playwright e2e & axe WCAG 2.2 AA tests (Dark, Light, `768×600` tablet, `390 px` mobile) + Linux Playwright visual baselines.
* **Agentic / LLM Layer (updated 24 December 2026):**
  * When an API key is set, Claude Haiku chooses the specialist and which checked facts an answer shows. Code writes every sentence (`docs/decisions/0006-warnings-first-answers.md`). Without a key, no model is called and the same checked sentences are shown.

---

## 3. Recently Merged PRs on `main`

| PR | Commit | Summary |
| :--- | :--- | :--- |
| **#19** | `619594b` | Reqnroll BDD acceptance test suite (`Kerbscope.AcceptanceTests`) |
| **#20** | `c886920` | RAG corpus blueprint (`docs/architecture/RAG_CORPUS.md`) and ADR 0004 |
| **#21** | `f1a2ceb` | 8 UK OGL 3.0 RAG seed corpus docs, hybrid RRF ranker, `POST /v1/knowledge/search`, golden tests |
| **#24, #26, #28, #30** | `0a861f2` | Approved `/product-design-review` specs & verified Light/Dark renders for Pages 2, 3, 4, and 5 (Issues #25, #27, #29, #31) |
| **#32** | `bb2f36d` | Live GOV.UK DVLA VES v1 & DVSA MOT History v6 clients, wire DTOs, 24h cache, redaction, and `backend/.env` support |
| **#34** | `d0666ea` | Scoped `pnpm` overrides resolving Dependabot alerts #20 (`vite`) and #21 (`semver`) |
| **#35** | `ca6f7d2` | Page 1 v5.1 design tokens, self-hosted fonts, `ThemeToggle`, and Idle Home shell (Part 1 of #9) |
| **#36** | `e5c31bf` | Page 1 v5.1 Active 40/60 Split, 3D Showroom, docked tray, JEV quote verifier, and grounded RAG follow-ups (Part 2, closes #9) |
| **#37** | `31d0378` | Responsive 768 px side-by-side split, mobile car-first ordering, and `768×600` stage scrolling |
| **#38** | `5e14b58` | Visual elevation pass (`Icons.tsx`, studio spotlight, 4 spec tiles, zero column duplication, unconditional MOT status) |

---

## 4. GOV.UK API Credentials & Running Locally

* Both **DVLA VES v1** (UAT & Production) and **DVSA MOT History v6** (OAuth 2.0 + `x-api-key`) credentials are approved and verified live.
* Local credentials live in git-ignored `backend/.env` (template at `backend/.env.example`, full setup guide at `docs/architecture/GOVUK_API_SETUP.md`). Never commit or print `backend/.env`.
* **Start Backend (port 8000, Development mode loads `backend/.env`):**
  ```bash
  ASPNETCORE_ENVIRONMENT=Development ASPNETCORE_URLS=http://127.0.0.1:8000 dotnet run --project backend/src/Kerbscope.Api/Kerbscope.Api.csproj --no-launch-profile
  ```
* **Start Frontend (port 3000):**
  ```bash
  API_BASE_URL=http://127.0.0.1:8000 pnpm --dir frontend dev --port 3000
  ```
* **Run Full Verification Suite:**
  ```bash
  make check
  ```

---

## 5. Open Issues & Recommended Next Steps

These were the next steps on 22 December 2026. The page folders below hold those designs; newer ones are in `docs/design-review/2026-review/`.

1. **Build `Kerbscope.MCP` deterministic MCP tools (Recommended next, Issue #5):** Wrap live DVLA VES, DVSA MOT History, `JevVerifiers`, and `SeedCorpusKnowledgeStore` as MCP tools with unit tests so they are plug-and-play when starting the course's agentic orchestration modules.
2. **Page 2 (Issue #25):** Implement Vehicle Case File & 6-Archetype 3D Stage (`docs/design-review/page-2-case-file/`).
3. **Page 3 (Issue #27):** Implement Mechanic Quote & PCP Document X-Ray + HITL Gate (`docs/design-review/page-3-quote-hitl/`).
4. **Page 4 (Issue #29):** Implement UK Consumer Rights Act 2015 Dispute Shield (`docs/design-review/page-4-cra-rights/`).
5. **Page 5 (Issue #31):** Implement Recovery, Empty & Zero-CLS Loading States (`docs/design-review/page-5-recovery-loading/`).
6. **Course Agentic Layer (`Kerbscope.Agents`):** The router, specialist agents and fact answers are built. See `docs/planning/status.md` for what is next.
