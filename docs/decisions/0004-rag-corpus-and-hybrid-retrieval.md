# 0004. Restrict RAG Corpus to OGL 3.0 Primary Sources and Hybrid Retrieval

Date: 2026-12-14
Status: Accepted. Point 3 is superseded by [0013](0013-search-by-meaning.md)

## Context

Kerbscope answers UK car buying, MOT defect, mechanic quote, and consumer rights questions. Grounding LLM answers in authoritative UK sources is essential so Kerbscope does not hallucinate statutory deadlines, MOT defect rules, or recall details.

UK primary legislation (`legislation.gov.uk`) and DVSA/DVLA guidance on GOV.UK are published under the **Open Government Licence v3.0 (OGL 3.0)**, which permits free reuse and adaptation with attribution. By contrast, commercial automotive repair-time and valuation products (such as Autodata, HaynesPro, and Glass's Guide) are proprietary paid services rather than open-licence datasets suitable for a public portfolio repository.

## Decision

1. **Open-licence primary sources only:** Ingest external RAG documents exclusively from public **Open Government Licence v3.0** sources with programmatic access (`legislation.gov.uk` XML API, GOV.UK Content API, and DVSA Vehicle Recalls bulk CSV), supplemented by transparent, project-owned playbooks and indicative UK repair benchmarks under `backend/data/rag-seed/`.
2. **Structure-aware chunking:** Chunk statutes by section or subsection and the MOT Inspection Manual by inspection item number so legal exceptions and defect tables stay intact.
3. **Hybrid retrieval in PostgreSQL 17 + `pgvector`:** Combine PostgreSQL `tsvector` full-text search with `pgvector` cosine similarity using Reciprocal Rank Fusion (RRF), returning structured citations (`sectionRef`, `title`, `canonicalUrl`, `licence`) on every grounded response.
4. **Strict separation from deterministic verifiers:** RAG supplies legal prose, defect definitions, and playbooks; `JevVerifiers` in `Kerbscope.Core` performs all date-window, VAT, quote-total, and 50% Voluntary Termination calculations.

Full collection specifications, schema columns, and attribution rules live in [RAG_CORPUS.md](../architecture/RAG_CORPUS.md).

## Consequences

- **Legally clean public repository:** Every external document is Crown Copyright under OGL 3.0 with automatic attribution, and no third-party proprietary data is scraped or redistributed.
- **Idempotent ingestion:** Storing `source_id` and `content_hash` allows repeatable sync jobs against `legislation.gov.uk` and GOV.UK without duplicating chunks.
- **Targeted recall for both legal codes and plain English (to be validated):** Hybrid `tsvector` + `pgvector` retrieval is intended to support both exact statutory/technical tokens (`Section 99`, `Cat S`, `1.1.14`) and conversational buyer questions inside a single PostgreSQL 17 instance. Actual recall and RRF weighting will be validated against a golden evaluation query set when the ingestion pipeline is built.
- **Transparent benchmark disclaimers:** Because mechanic labour and parts ranges come from curated in-repo benchmarks rather than proprietary OEM flat-rate tables, UI widgets must label them as indicative UK ranges.

## Alternatives considered

- **License commercial repair-time or valuation APIs (e.g. Autodata, Glass's Guide):** Rejected for the public portfolio build because commercial licensing fees and redistribution restrictions conflict with an open, reproducible local setup.
- **Vector-only semantic search without PostgreSQL full-text search:** Rejected because exact statutory references (`Section 99`, `s.22`), write-off codes (`Cat S`), and MOT clause IDs (`1.1.14`) are prone to lexical drift in dense embeddings alone.
- **Separate dedicated vector database (e.g. Qdrant or Pinecone):** Rejected because Kerbscope already runs PostgreSQL 17 with `pgvector` in Aspire (`Kerbscope.AppHost`), keeping transactional data, full-text search, and vector similarity in one operational store.

## Sources

- The National Archives, Open Government Licence v3.0: https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/
- Legislation.gov.uk (Consumer Rights Act 2015, Consumer Credit Act 1974, Consumer Contracts Regulations 2013): https://www.legislation.gov.uk/ukpga/2015/15/contents
- GOV.UK MOT Inspection Manual: cars and passenger vehicles: https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles
- GOV.UK Content API reference: https://content-api.publishing.service.gov.uk/
- GOV.UK Vehicle safety recalls portal: https://www.gov.uk/check-vehicle-recall
- `pgvector` PostgreSQL extension: https://github.com/pgvector/pgvector
