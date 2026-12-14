# Status & Handover

**Last updated:** 2026-12-14
**Repository:** https://github.com/olaheavy-dev/kerbside (Public, stamped from `house-template-base` v0.7.0 + `house-template-nextjs` v0.3.0 `backend=openapi` + `.NET 11` overlay)

## Completed
- Product & UK market blueprint (`docs/PRODUCT_BLUEPRINT.md`) and Phase 1 build plan (`docs/PHASE1_BUILD_PLAN.md`).
- Stamped `house-template-base` v0.7.0 (`AGENTS.md`, `CLAUDE.md`, `.claude/` hooks & rules, `.mcp.json`, `.github/` pinned-SHA CI/CodeQL/zizmor/Scorecard workflows, `.github/rulesets/main.json`, `.pre-commit-config.yaml`, `Makefile`, `docs/decisions/`).
- Stamped `house-template-nextjs` v0.3.0 (`frontend/` Next.js + Tailwind + Vitest + Playwright + axe + OpenAPI proxy/client, `mk/nextjs.mk`).
- Locked **`.NET 11.0.100`** (`global.json`, `mk/dotnet.mk`, `docs/decisions/0003-use-dotnet-11-backend.md`) and Kerbside rules (`.claude/rules/kerbside.md`, `docs/UNVIBE.md`).
- **Page 1 Design Review (`v5.1`) APPROVED** (`docs/design-review/page-1-home/REVIEW.md`, `proposed.html`, `hero-car-cutout.webp`, 24 verified Light/Dark renders).
- GitHub Issues **#1 through #9** created on `olaheavy-dev/kerbside`.
- Free GOV.UK **DVLA VES** and **DVSA MOT History (v6)** API applications filled for `sunkanmiolawuwo.gas@gmail.com` (awaiting GOV.UK email approval).

## Open PRs / Blockers
- **Open PRs:** None.
- **Waiting on external:** GOV.UK approval emails for DVLA VES (`x-api-key`) and DVSA MOT History v6 (`x-api-key` + OAuth 2.0 credentials). Does not block coding (Issue #5 includes mock fixture mode).

## Next Steps
1. **Start Issue #9 / #2:** Implement the approved Page 1 v5.1 spatial shell in `frontend/` and scaffold the `.NET 11` ASP.NET Core + EF Core 11 + `pgvector` backend in `backend/` with Docker Compose.
2. **Or continue `/product-design-review`:** Run Page 2 (Vehicle Case File & Live Three.js 6-Archetype 3D Stage) on branch `design/page-2-case-file`.
3. **When GOV.UK keys arrive:** Copy `.env.example` to `.env` (git-ignored) and test live UK reg lookups in Issue #5.
