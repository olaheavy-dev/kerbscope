# Kerbscope

**Your UK car buyer and owner advocate.** From instant number-plate MOT X-ray audits to mechanic quote checks, new-car PCP deal reviews, and Consumer Rights Act 2015 protection.

![Kerbscope Warm 3D Car X-Ray Concept](docs/assets/hero-car-warm-3d.jpg)

## What Kerbscope Solves

Buying or maintaining a car in the UK is fragmented and stressful:
* **Pre-buy vetting:** Raw GOV.UK MOT logs do not tell you which advisories are walk-away structural risks vs. negotiation leverage, or whether the mileage has been clocked.
* **Mechanic quotes:** Drivers struggle to tell if a garage quote matches their actual MOT advisories, whether 20% VAT and labour hours add up, or how UK "estimate vs. quote" rules apply.
* **Post-purchase disputes:** Many buyers do not know their exact rights under the **Consumer Rights Act 2015** (0 to 30-day short-term right to reject, 31-day to 6-month dealer burden of proof, and PCP/HP finance company liability).
* **New-car finance deals (v2):** PCP/HP agreements hide true total cost, balloon payments, excess mileage traps, and overpriced dealer add-ons.

Kerbscope brings these together into one **persistent Vehicle Case File** per car, combining live UK government data, grounded RAG, deterministic verification, and human-in-the-loop approvals.

## Architecture & Stack

Built alongside **Production Agentic AI with .NET 10 & React**:
* **Frontend:** React 19, AG-UI streaming telemetry, car pictures for 6 body shapes and 15 specific models, and an interactive 3D car for each of the 6 body shapes, in its DVLA colour when recognised. The [3D viewer](docs/planning/product-direction.md#the-car-in-3d) opens from the chat and lights up a named MOT part when the model has it.
* **Backend:** ASP.NET Core (.NET 11), EF Core, PostgreSQL + `pgvector`, Docker Compose.
* **Agentic Layer:** Microsoft Agent Framework for the calls to the AI, multi-agent orchestration (MOT Analyst, Quote Auditor, UK Consumer Rights Specialist, Advocate Drafter), Model Context Protocol (MCP) servers for live DVLA VES + DVSA MOT History, **Judge, Execute, Verify (JEV)** deterministic checks, durable case memory, and **Human-in-the-Loop (HITL)** approval gates.

## Documentation

* [Product, Market & 3D Design Blueprint](docs/PRODUCT_BLUEPRINT.md)
* [Phase 1 Course-Aligned Build Plan](docs/PHASE1_BUILD_PLAN.md)

## Getting Started (Week 0)

1. Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env.local` (never commit real secrets).
2. Apply for free UK government API keys:
   * **DVLA Vehicle Enquiry Service (VES):** https://register-for-ves.driver-vehicle-licensing.api.gov.uk
   * **DVSA MOT History API:** https://documentation.history.mot.api.gov.uk/
3. Follow the build milestones in [docs/PHASE1_BUILD_PLAN.md](docs/PHASE1_BUILD_PLAN.md).

## The whole app in containers

`docker compose up --build --wait` starts the pages, the API and Postgres, and the pages open at http://127.0.0.1:3000. `make up-frontend` now starts the API and the database too. There are no keys, so it shows made-up sample cars only, for testing. `make e2e-containers` starts the same containers and tests them in a browser. While you write code, `make dev-aspire` starts Postgres, the API and the pages with reload, at http://localhost:3000, with one dashboard for their logs and traces. `make dev-frontend` starts only the pages. All of these use port 3000, so run one at a time. The live website uses [`compose.production.yaml`](compose.production.yaml): see [The live website](docs/architecture/PRODUCTION.md). Its tables are made before each release by a command of its own: see [The database](docs/DATABASE.md).
