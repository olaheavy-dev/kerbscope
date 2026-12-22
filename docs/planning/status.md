# Status & Handover

**Last updated:** 2026-12-22
**Repository:** https://github.com/olaheavy-dev/kerbside (Public, stamped from `house-template-base` + `house-template-nextjs` + `.NET 11` Aspire overlay)
**Current `main`:** `4d4bee0` (zero open Dependabot alerts, all CI checks green)

## Completed
- Product & UK market blueprint (`docs/PRODUCT_BLUEPRINT.md`), Phase 1 build plan (`docs/PHASE1_BUILD_PLAN.md`), and full `/product-design-review` approvals for **all 5 pages** (Pages 1 to 5, Issues #9, #25, #27, #29, #31).
- `.NET 11.0.100` + Aspire 17.0.1 backend with deterministic `JevVerifiers`, Reqnroll BDD acceptance suite (12 scenarios), 8-document OGL 3.0 UK RAG seed corpus + hybrid RRF search (`POST /v1/knowledge/search`, PR #21), and **live GOV.UK DVLA VES v1 + DVSA MOT History v6 clients** with bounded 24-hour cache, registration redaction, and git-ignored `backend/.env` support (PR #32, 38 unit tests).
- **Page 1 v5.1 fully implemented and closed (Issue #9 via PRs #35, #36, #37, #38):** Matte Obsidian Dark default + Cool Chalk Light toggle, self-hosted `Onest` + `JetBrains Mono` fonts, Idle Home shell, responsive 40% / 60% Active Split (side by side from `768 px`, 3D Showroom first on mobile), crisp 1.75 px stroke icon library, 4 official spec tiles, docked MOT & Odometer JEV sparkline inspection panels, OGL v3.0 attribution, canonical 20% VAT quote verifier, and grounded UK knowledge follow-ups (65 Vitest tests, 17 Playwright + axe WCAG 2.2 AA tests).
- Dependabot alerts #20 (`vite`) and #21 (`semver`) resolved via scoped `pnpm` overrides (PR #34).

## Open PRs / Blockers
- **Open PRs:** None (all feature and dependency PRs merged through #38).
- **Blockers:** None. GOV.UK live credentials are approved and verified in local git-ignored `backend/.env`.

## Next Steps
1. **Build `Kerbside.MCP` deterministic tools (Issue #5):** Expose live DVLA VES, DVSA MOT History, `JevVerifiers`, and RAG search as MCP tools ready for `Kerbside.Agents`.
2. **Implement Pages 2 to 5 (Issues #25, #27, #29, #31):** Build the Vehicle Case File, Quote & PCP Document X-Ray, CRA 2015 Dispute Shield, and Recovery/Loading states from the approved `docs/design-review/` specs.
3. **Wire `Kerbside.Agents` LLM orchestration (Issues #6 to #8):** Add multi-agent orchestration, durable Postgres case memory, and guardrails alongside Rahul Sahay's course.
