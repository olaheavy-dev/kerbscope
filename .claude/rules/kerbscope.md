# Kerbscope Project Rules

Project-specific rules layered on top of `AGENTS.md` (owned by `house-template-base`).

## Core References
- Product & market blueprint: `docs/PRODUCT_BLUEPRINT.md`
- Phase 1 course-aligned build plan: `docs/PHASE1_BUILD_PLAN.md`
- UI house rules: `docs/UNVIBE.md`
- Locked visual direction: `docs/design-review/DESIGN_DIRECTION.md`
- Approved home page, one chat: `docs/superpowers/plans/2026-12-25-chat-home.md`
- Current handover: `docs/planning/status.md`

## Domain & Engineering Guardrails
1. **Backend runtime (.NET 11):** Target `.NET 11` (`global.json` pins `11.0.100`), ASP.NET Core Minimal APIs, EF Core 11, `Npgsql.EntityFrameworkCore.PostgreSQL` v11, and `Pgvector.EntityFrameworkCore` 0.3.0+ (see `docs/decisions/0003-use-dotnet-11-backend.md`). All database access goes through EF Core, with queries kept fast as in `docs/DATABASE.md`; a test fails on a direct route.
2. **UK legal & factual accuracy (JEV first):** Never let an LLM guess odometer clocking, ULEZ compliance, 20% UK VAT / quote arithmetic, PCP totals, or Consumer Rights Act 2015 eligibility windows. Every deterministic check runs through `car-verifier-mcp`. Never claim CRA 2015 dealer remedies apply to private sales.
3. **Grounded citations & HITL:** Every MOT warning and legal claim carries an explicit source citation (MOT test date + defect text, or exact CRA 2015 / Motor Ombudsman section). Every external letter, negotiation offer, or quote dispute pauses at a Human-in-the-Loop approval gate.
4. **GOV.UK OGL & rate limits:** Cache DVLA VES and DVSA MOT History responses (24-hour TTL), pass registration numbers in POST bodies on Kerbscope APIs and DVLA VES (never in Kerbscope URLs), redact the mandatory DVSA v6 registration path segment in outgoing OpenTelemetry traces, and include Open Government Licence v3.0 attribution.
5. **Visual craft & accessibility:** Follow `docs/UNVIBE.md` and `docs/design-review/DESIGN_DIRECTION.md` (`Onest` + `JetBrains Mono`, colours that follow the device, with a Light and Dark switch, one chat on the home page, `>= 44 px` tap targets, zero horizontal overflow at `390 px`, and `prefers-reduced-motion: reduce` fallback).
6. **No dashes between words:** Never use em dashes, en dashes, or spaced hyphens as punctuation in public copy, docs, commit messages, PR titles, or issues.
7. **Structured choices for the owner:** Present clear options with a concrete recommendation when asking for decisions.
8. **Whole journeys:** Every feature that a person can use has a test in `frontend/journeys/`, which runs a browser against the real API and the made-up sample cars. Its plan names that test, and its sample car where it needs a plate. Run them with `make e2e-journeys`. No test there prepares an answer.
9. **No real number plates:** Never write a number plate that could belong to a real car in a file, a commit message, or the title or text of a pull request or an issue. This repository is public, and a pull request's text becomes a commit message on `main`. A sample has an I among its last three letters, such as YP17 KRI (#137). `tools/check_plates.py` refuses any other plate in today's format, in files, commit messages and pull requests. Older formats and issues have no check.
10. **Business plans stay private:** Prices that visitors cannot see yet, business costs, supplier questions and answers, launch and marketing plans, and what we do about rivals, and the reasons for such decisions, go in the private repository `olaheavy-dev/kerbscope-business`, not in a file, issue, pull request or commit here (#623). Point to it by number only, for example `olaheavy-dev/kerbscope-business#<number>`, and never say what is in it. What was public before 31 December 2026 stays; add nothing new to it. An issue here says what to build, not why it pays. No check can tell a business plan from other text, so the reviewer looks for it.
