# 0004. Restrict RAG Corpus to OGL 3.0 Primary Sources and Hybrid Retrieval

Date: 2026-12-14
Status: Accepted

## Context

Kerbside answers UK car buying, MOT defect, mechanic quote, and consumer rights questions. Grounding LLM answers in authoritative UK sources is essential so Kerbside does not hallucinate statutory deadlines, MOT defect rules, or recall details.

At the same time, automotive pricing databases (Autodata, HaynesPro, Glass's Guide) and consumer review publishers are copyrighted and cannot be scraped or embedded legally in a public portfolio project.

## Decision

1. **Open-licence primary sources only:** Ingest external RAG documents exclusively from public **Open Government Licence v3.0** sources with programmatic access (`legislation.gov.uk` XML API, GOV.UK Content API, and DVSA Vehicle Recalls bulk CSV), supplemented by transparent, project-owned playbooks and indicative UK repair benchmarks under `backend/data/rag-seed/`.
2. **Structure-aware chunking:** Chunk statutes by section or subsection and the MOT Inspection Manual by inspection item number so legal exceptions and defect tables stay intact.
3. **Hybrid retrieval in PostgreSQL 17 + `pgvector`:** Combine PostgreSQL `tsvector` full-text search with `pgvector` cosine similarity using Reciprocal Rank Fusion (RRF), returning structured citations (`sectionRef`, `title`, `canonicalUrl`, `licence`) on every grounded response.
4. **Strict separation from deterministic verifiers:** RAG supplies legal prose, defect definitions, and playbooks; `JevVerifiers` in `Kerbside.Core` performs all date-window, VAT, quote-total, and 50% Voluntary Termination calculations.

Full collection specifications, schema columns, and attribution rules live in [RAG_CORPUS.md](../architecture/RAG_CORPUS.md).

## Consequences

- **Legally clean public repository:** Every external document is Crown Copyright under OGL 3.0 with automatic attribution, and no third-party proprietary data is scraped or redistributed.
- **Idempotent ingestion:** Storing `source_id` and `content_hash` allows repeatable sync jobs against `legislation.gov.uk` and GOV.UK without duplicating chunks.
- **Targeted recall for both legal codes and plain English (to be validated):** Hybrid `tsvector` + `pgvector` retrieval is intended to support both exact statutory/technical tokens (`Section 99`, `Cat S`, `1.1.14`) and conversational buyer questions inside a single PostgreSQL 17 instance. Actual recall and RRF weighting will be validated against a golden evaluation query set when the ingestion pipeline is built.
- **Transparent benchmark disclaimers:** Because mechanic labour and parts ranges come from curated in-repo benchmarks rather than proprietary OEM flat-rate tables, UI widgets must label them as indicative UK ranges.
