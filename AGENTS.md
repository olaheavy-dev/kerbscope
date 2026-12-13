# AGENTS.md

Shared instructions for every AI agent working on **Kerbside** (`olaheavy-dev/kerbside`).

## What Kerbside Is

**Kerbside** is a UK car buyer and owner advocate covering used cars, new cars, mechanic quotes, and Consumer Rights Act 2015 protection, built alongside the **Production Agentic AI with .NET 10 & React** architecture.

Stack:
* **Frontend:** React 19, TypeScript (strict), AG-UI streaming, Three.js (`@react-three/fiber` + `@react-three/drei`) with 6 stylised `.glb` body archetypes and live DVLA colour tinting.
* **Backend:** ASP.NET Core (.NET 10), EF Core, PostgreSQL + `pgvector`, Docker Compose.
* **Agentic Layer:** Multi-agent orchestration, MCP tool servers (DVLA VES, DVSA MOT History, deterministic verifiers), Judge, Execute, Verify (JEV), durable case memory, and Human-in-the-Loop (HITL) approval gates.

Read before building:
* `docs/PRODUCT_BLUEPRINT.md`: market research, product scope, 3D visual direction, and UK data strategy.
* `docs/PHASE1_BUILD_PLAN.md`: course-aligned milestones, database schema, MCP contracts, multi-agent roster, and UI screens.
* `docs/UNVIBE.md`: mandatory UI design house rules (no middots, no eyebrows, no thick borders, non-banned fonts, calculated WCAG AA contrast).
* `docs/design-review/DESIGN_DIRECTION.md`: locked visual rules accumulated through `/product-design-review`.

## Core Rules

1. **Public repository hygiene:** Never commit `.env` files, GOV.UK API keys, OAuth secrets, OpenAI keys, or real personal customer documents. Keep `.env.example` up to date with placeholders only.
2. **UK legal & factual accuracy (JEV first):** Never let an LLM guess odometer clocking, ULEZ compliance, 20% VAT / quote arithmetic, PCP totals, or Consumer Rights Act 2015 eligibility windows. Every deterministic calculation must run through the `car-verifier-mcp` JEV tools. Never claim CRA 2015 dealer remedies apply to private sales.
3. **Grounded citations:** Every legal statement and MOT warning surfaced to a user must carry an explicit source citation (MOT test date + defect text, or exact CRA 2015 / Motor Ombudsman section).
4. **Human-in-the-Loop (HITL) safety:** Never auto-send emails, negotiation offers, garage disputes, or formal letters without pausing at an explicit HITL approval card.
5. **Warm consumer visual bar & accessibility:** Default to Warm Alabaster light mode with an equally finished Soft Warm Charcoal dark mode. Always provide a fast static 3D fallback and clickable 2D hotspots when `prefers-reduced-motion` is enabled or while WebGL hydrates.
6. **GOV.UK Open Government Licence & rate limits:** Cache DVLA VES and DVSA MOT History responses in PostgreSQL (24-hour TTL) and include proper Open Government Licence attribution where GOV.UK data is displayed.
7. **No dashes between words:** Never use an em dash, en dash, or spaced hyphen as punctuation in public copy, docs, code comments, commit messages, PR titles, or issues. Hyphenated words ("full-stack", "human-in-the-loop") are fine.
8. **No agent attribution:** Never add `Co-Authored-By` trailers or AI agent credits to commit messages, PR descriptions, or issues.
9. **Structured questions for the owner:** Whenever asking the owner a decision or clarification question, present clear options with a concrete recommendation.
