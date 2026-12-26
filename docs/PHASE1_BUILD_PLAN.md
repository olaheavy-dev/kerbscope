# Kerbscope: Phase 1 Course-Aligned Build Plan

**Locked Scope:** Both used and new cars across the product lifecycle (**v1:** Used Car Pre-Buy Reg/MOT Audit + Mechanic Quote Auditor + Consumer Rights Act 2015 Dispute Shield; **v2:** New-Car PCP/HP/Lease Deal Auditor).
**Visual Direction:** Warm, friendly everyday consumer 3D studio aesthetic (bright alabaster light mode by default, soft warm charcoal dark mode, a 3D view of all 6 body shapes).

---

## 1. Course-to-Product Module Map

Build each module of **Production Agentic AI with .NET 10 & React** directly for **Kerbscope**:

| Course Milestone | What You Build for Kerbscope |
| :--- | :--- |
| **1. Core Stack & Streaming (.NET 10 + React 19)** | ASP.NET Core Minimal APIs + React 19 AG-UI streaming shell + Warm UK Number Plate hero screen + Docker Compose (Postgres + `pgvector` + Ollama/OpenAI). |
| **2. Grounded RAG (`pgvector`)** | Ingest UK Consumer Rights Act 2015 (Motor Vehicles), DVSA MOT Inspection Manual, Motor Ombudsman Codes, and UK garage repair/labour benchmarks with exact section/page citations. |
| **3. Tool Calling & MCP Servers** | Build 2 MCP servers: **UK Vehicle Data MCP** (live DVLA VES + DVSA MOT History with Postgres caching) and **Deterministic Verifier MCP** (mileage clocking, ULEZ, 20% VAT/quote math, CRA 2015 windows). |
| **4. Single-Agent to Multi-Agent** | Split into 4 specialist agents: **MOT & History Analyst**, **Mechanic Quote Auditor**, **UK Consumer Rights Specialist**, and **Advocate / Letter Drafter**. |
| **5. Agent Harness & JEV** | Wrap execution in strict token/tool limits and run deterministic **Judge, Execute, Verify** checks on every figure, mileage delta, ULEZ verdict, and legal eligibility date before surfacing results. |
| **6. Durable Memory (EF Core + Postgres)** | Persistent **Vehicle Case File** per UK reg plate so a car checked pre-purchase keeps its history when you upload a garage quote or file a dispute weeks later. |
| **7. Human-in-the-Loop (HITL)** | Pause via SSE/AG-UI before exporting or sending any dealer negotiation email, garage quote pushback, or formal CRA 2015 letter. |
| **8. Security, Evals & Deploy** | Prompt-injection defence on uploaded garage/dealer PDFs, evaluation suite (citation accuracy, zero false legal claims on private sales, VAT math accuracy), and Docker/cloud deploy. |

---

## 2. PostgreSQL + `pgvector` Database Schema (v1)

```mermaid
erDiagram
  VEHICLE_CASES ||--o{ DVLA_SNAPSHOTS : caches
  VEHICLE_CASES ||--o{ MOT_TESTS : records
  VEHICLE_CASES ||--o{ UPLOADED_DOCUMENTS : stores
  VEHICLE_CASES ||--o{ AGENT_RUNS : executes
  AGENT_RUNS ||--o{ HITL_APPROVALS : gates
  UPLOADED_DOCUMENTS ||--o{ QUOTE_AUDIT_ITEMS : extracts
```

* **`vehicle_cases`**: `id`, `user_id`, `reg_plate` (nullable for new-car pre-order quotes in v2), `vehicle_type` (`used` | `new`), `make`, `model`, `year`, `fuel_type`, `euro_status`, `ulez_compliant`, `purchase_date`, `seller_type` (`dealer` | `private`), `payment_method` (`cash` | `credit_card` | `pcp` | `hp`), `created_at`, `updated_at`.
* **`dvla_snapshots`**: `id`, `case_id`, `raw_json` (jsonb), `tax_status`, `mot_status`, `co2_emissions`, `fetched_at` (24-hour cache TTL).
* **`mot_tests`**: `id`, `case_id`, `test_number`, `completed_date`, `result` (`PASSED` | `FAILED`), `odometer_value`, `odometer_unit`, `defects_json` (jsonb with severity: `DANGEROUS`, `MAJOR`, `MINOR`, `ADVISORY`).
* **`uploaded_documents`**: `id`, `case_id`, `doc_type` (`mechanic_quote` | `dealer_invoice` | `pcp_agreement` | `warranty`), `storage_path`, `extracted_json`, `uploaded_at`.
* **`quote_audit_items`**: `id`, `document_id`, `line_description`, `quoted_amount_gbp`, `vat_included`, `fair_range_low_gbp`, `fair_range_high_gbp`, `matched_mot_defect`, `status` (`fair` | `check` | `overpriced`), `jev_verified`.
* **`rag_chunks`**: `id`, `source_doc`, `section_ref`, `content`, `embedding` (`vector(1536)`), `metadata` (jsonb) with HNSW + full-text hybrid search index.
* **`agent_runs`**: `id`, `case_id`, `workflow_type` (`pre_buy_audit` | `quote_audit` | `cra_dispute`), `status`, `trace_json`, `jev_report_json`, `created_at`.
* **`hitl_approvals`**: `id`, `run_id`, `action_type` (`dealer_negotiation` | `garage_pushback` | `cra_letter`), `draft_payload_json`, `citations_json`, `decision` (`pending` | `approved` | `edited` | `rejected`), `decided_at`.

---

## 3. MCP Tool Contracts

### Server A: `uk-vehicle-data-mcp`
1. **`dvla_ves_lookup(regPlate)`**: Checks Postgres cache first (24h TTL), calls `POST https://driver-vehicle-licensing.api.gov.uk/vehicle-enquiry/v1/vehicles`, stores snapshot, returns normalised vehicle specs.
2. **`dvsa_mot_history(regPlate)`**: Checks Postgres cache, calls DVSA MOT History API v6 (`OAuth 2.0 + x-api-key`), stores chronological tests, returns passes, fails, advisories, and odometer readings.
3. **`lookup_obd_code(dtcCode)`**: Queries local seeded **OBDb** Postgres table for diagnostic fault code meaning and common causes (zero external API cost).

### Server B: `car-verifier-mcp` (Deterministic JEV Tools)
4. **`verify_mileage_and_ulez(motTests, fuelType, euroStatus)`**: Deterministically detects any odometer drop between tests (clocking flag), computes average annual miles, and evaluates UK ULEZ compliance (Euro 4 petrol / Euro 6 diesel).
5. **`verify_quote_math(lineItems, vatRate)`**: Deterministically checks subtotal, 20% UK VAT, duplicate line items, and total against the uploaded quote.
6. **`verify_cra_eligibility(purchaseDate, sellerType, paymentMethod, faultDate, cashPrice?)`**: Deterministically computes days since purchase, outputs exact legal tier (`0_to_30_days_reject`, `31_days_to_6_months_repair`, `over_6_months`, or `private_sale_excluded`), and says whether Consumer Credit Act s.75 can reach a credit card provider (it needs the cash price).

---

## 4. Multi-Agent Roster & JEV Rules

| Agent | Responsibility | Guardrails / JEV Check |
| :--- | :--- | :--- |
| **MOT & History Analyst** | Reads DVLA + DVSA data, maps advisories to 3D car zones (brakes, suspension, tyres, chassis), separates *Walk-Away Risks* from *Negotiation Leverage*. | Must cite exact MOT test date and defect text; mileage/ULEZ verdicts come strictly from `verify_mileage_and_ulez`. |
| **Mechanic Quote Auditor** | Extracts line items from uploaded quote PDF/photo, compares against MOT history and UK labour/parts RAG benchmarks. | Arithmetic & 20% VAT must pass `verify_quote_math`; every flagged item cites either a benchmark or MOT mismatch. |
| **UK Consumer Rights Specialist** | Retrieves exact Consumer Rights Act 2015 & Motor Ombudsman sections via `pgvector` RAG. | Eligibility window must pass `verify_cra_eligibility`; **hard block** against claiming CRA dealer rights on private sales. |
| **Advocate & Letter Drafter** | Writes calm, firm negotiation briefs, garage questions, or formal CRA 2015 letters. | Always pauses at a **HITL Approval Card** with inline citations before export/send. |

---

## 5. UI Screens & Warm Everyday 3D Visual System

![Kerbscope Warm Bright-Studio 3D Hero Concept](assets/hero-car-warm-3d.jpg)

### Palette & Vibe (Warm Consumer Studio)
* **Light Mode (Default):** Warm Alabaster canvas (`#FAF8F5`), pure white elevated cards, warm charcoal ink (`#1C1917`), authentic UK Plate Amber (`#F5B800`) for primary focus/accents, Friendly Sage/Emerald (`#16A34A`) for verified/pass states, Soft Terracotta/Coral (`#DC2626`) for walk-away risks.
* **Dark Mode:** Soft Warm Charcoal (`#161514`) with warm stone borders and glowing amber/emerald 3D highlights.

### 3D Engine & Asset Plan (Locked: Live Three.js from Day 1 with All 6 Body Archetypes)
> [Product direction](planning/product-direction.md) replaces the order here. All six shapes are built, and the picture shows first.

* **Stack:** `three`, `@react-three/fiber` and `@react-three/drei`. Our code draws the estate and van (`frontend/src/components/car3d/`). The hatchback, saloon, SUV and coupe use model files in `frontend/src/assets/vehicles/3d/`.
* **6 Stylised Unbranded Shapes:** hatchback, SUV, saloon, estate, coupe and van.
* **DVLA Paint:** The body takes the car's DVLA colour. A colour we do not recognise is shown in silver, and the page says so.
* **MOT Item Positions (`anchors.ts`):** Each MOT zone has a position worked out from the shape's measurements. When the MOT text gives no side or axle, the pin sits in the middle and the page says so.
* **Fallback & Accessibility:** The picture shows first and stays if 3D cannot open. 3D opens only on request, and the car turns without gliding when `prefers-reduced-motion` is on.

### Core Screens (v1)
1. **Home / Reg Plate Hero:** Interactive UK yellow number plate input (`AB12 CDE`) + warm 3D car hero + one-click *"Try Sample Car"* presets (1 clean car, 1 clocked/rusty car, 1 overpriced mechanic quote).
2. **Vehicle Case File (Main Workspace):** Live AG-UI Agent Telemetry Rail, interactive 3D Car X-Ray with glowing MOT hotspot pins, MOT & Mileage Timeline Graph, ULEZ/Tax summary pills, and Negotiation Brief.
3. **Document X-Ray (Quote Auditor):** Split-screen view with uploaded quote on the left, audited line items + JEV Verified badges on the right, and click-to-highlight sync between both sides.
4. **Dispute Shield & HITL Approval Gate:** Guided intake (purchase date, dealer vs. private, payment type, fault) leading to a clean Human Approval Card with inline CRA 2015 citations and one-click Approve & Export.

---

## 6. Immediate Pre-Build Checklist (Week 0)
1. Apply for free **DVLA VES API** key on the GOV.UK Developer Portal.
2. Apply for free **DVSA MOT History API** credentials on GOV.UK (takes up to 5 working days).
3. Draw the 6 unbranded body shapes in code and place the MOT zones on each.
4. Collect the v1 RAG seed pack (GOV.UK Consumer Rights Act 2015 summary, DVSA MOT Inspection Manual PDF, Motor Ombudsman guidelines, and sample anonymised mechanic quotes).
5. Spin up the `.NET 10 + React 19 + Postgres/pgvector` solution structure following Module 1 of the course.
