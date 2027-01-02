# Kerbscope RAG Corpus Blueprint

This document defines the authoritative knowledge base powering Kerbscope's Retrieval-Augmented Generation (RAG) layer in PostgreSQL 17 with `pgvector`.

Every external source in this corpus is public, authoritative, and published under the **Open Government Licence v3.0 (OGL 3.0)** with programmatic API or bulk data access. Kerbscope never scrapes copyrighted third-party automotive guides, valuations, or classified listings.

## 1. The Five Document Collections

### Collection 1: UK Statutory Consumer and Motor Finance Law

- **Source:** [legislation.gov.uk](https://www.legislation.gov.uk/) XML API (`https://www.legislation.gov.uk/<type>/<year>/<number>/section/<n>/data.xml`)
- **Licence:** Open Government Licence v3.0 (Crown Copyright)
- **Scope:**
  - **Consumer Rights Act 2015** (`ukpga/2015/15`, Part 1, Chapter 2):
    - Section 9 (satisfactory quality), Section 10 (fitness for a particular purpose), Section 11 (goods to be as described).
    - Section 19 (consumer remedies), Section 20 (right to reject), Section 22 (30-day short-term right to reject), Section 23 (right to repair or replacement), Section 24 (price reduction, final right to reject, and motor vehicle deduction rules).
  - **Consumer Credit Act 1974** (`ukpga/1974/39`):
    - Section 56 (antecedent negotiations treating the dealer as agent of the finance company).
    - Section 75 (joint and several creditor liability for credit card purchases with a cash price over £100 and not more than £30,000).
    - Sections 99 and 100 (Voluntary Termination and the 50% Total Amount Payable cap on regulated HP and PCP agreements).
  - **Consumer Contracts (Information, Cancellation and Additional Charges) Regulations 2013** (`uksi/2013/3134`):
    - Regulations 29 to 35 (14-day distance selling cooling-off period for cars bought online or over the phone).
- **Kerbscope use:** Grounding statutory rights explanations, dispute timelines, and drafted rejection or Voluntary Termination letters with exact section citations.

### Collection 2: DVSA MOT Inspection Manual

- **Source:** [GOV.UK Content API](https://www.gov.uk/api/content/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles) (JSON with structured HTML sections)
- **Licence:** Open Government Licence v3.0
- **Scope:** Private passenger and light commercial vehicles (Classes 3, 4, 5, and 7):
  - Section 1 (Brakes), Section 2 (Steering), Section 3 (Visibility), Section 4 (Lamps, reflectors and electrical equipment), Section 5 (Axles, wheels, tyres and suspension), Section 6 (Body, structure and attachments), Section 8 (Nuisance, exhaust emissions, DPF and catalytic converter checks), and Appendix A (Structural integrity and corrosion). Prescribed areas are in Appendix A and Sections 1, 2, 5 and 7.
- **Kerbscope use:** Translating cryptic MOT advisories and failures into plain English, clarifying **Minor vs Major vs Dangerous** defect classifications, and citing the exact inspection clause.

### Collection 3: DVSA Vehicle Safety Recalls

- **Source:** GOV.UK *Check if a vehicle, part or accessory has been recalled* bulk CSV dataset (1992 to present) and accompanying metadata guide
- **Licence:** Open Government Licence v3.0
- **Built (#131):** the ingestion job stores the file in `recall_files`, and the API reads it from there when it starts and then 4 times a day, and keeps it in memory (#698). The API never asks DVSA for it. It matches make, model and build dates. The VIN columns in the file are empty. A small part of the file, `backend/data/recalls/sample.csv`, serves the sample cars.
- **Not built:** a vector index over the recall texts, for questions about a kind of fault. [Decision 0011](../decisions/0011-full-rag-on-agent-framework.md) gives them their own table, `rag_recall_chunks`, in place of `rag_chunks`.

### Collection 4: UK Motoring Rules, Tax, Clean Air Zones and Write-Offs

- **Source:** GOV.UK Content API guidance pages and DVLA reference tables
- **Licence:** Open Government Licence v3.0 (plus standard UK insurance industry category definitions)
- **Scope:**
  - **Clean Air Zones (CAZ) and ULEZ:** Euro 4 petrol and Euro 6 diesel compliance rules across London ULEZ, the Birmingham and Bristol Clean Air Zones (the only two in England that charge private cars), and the Scottish Low Emission Zones.
  - **Vehicle Excise Duty (VED):** Form V149 tax bands, post-April 2017 flat standard rate, the £40,000 list-price supplement, and EV VED rules.
  - **Written-off vehicle categories and DVLA admin:** Category A, B, S (structural), and N (non-structural) definitions, V5C logbook checks, and SORN rules.

### Collection 5: Kerbscope Curated Playbooks and Fair-Price Benchmarks

- **Source:** Authored and maintained inside this repository under `backend/data/rag-seed/` (Markdown and JSON)
- **Licence:** Project owned
- **Scope:**
  - **Indicative UK mechanic repair benchmarks:** Transparent UK independent vs main-dealer labour and parts ranges for common jobs (cambelt and wet belt, clutch and dual-mass flywheel, front pads and discs, diagnostic fees) with explicit "indicative UK range" disclaimers.
  - **Dispute escalation playbooks:** Practical workflows for The Motor Ombudsman (Vehicle Sales Code and Service and Repair Code) and the Financial Ombudsman Service (FOS) for regulated car finance complaints.
  - **Common UK model and EV checklists:** High-signal inspection guides (timing chains, wet belts, DPF history, EV battery State of Health certificates).

## 2. Explicit Boundaries (What Stays Out of RAG)

1. **No copyrighted third-party guides or scraped listings:** Never ingest Autodata, HaynesPro, Glass's Guide, Which?, or scraped Auto Trader listings.
2. **No live vehicle telemetry in embeddings:** Per-vehicle MOT histories and DVLA tax records come from live API adapters (or `MockVehicleDataProvider` locally), never static vector chunks.
3. **No LLM arithmetic or date guessing:** RAG retrieves statutory text, manual clauses, and playbooks. Deterministic C# code in `JevVerifiers` computes every date window (30-day rejection, 6-month presumption), VAT calculation, quote total, and 50% Voluntary Termination threshold.

## 3. Structure-Aware Chunking Rules

Blind fixed-token chunking breaks legal exceptions (for example, separating Consumer Rights Act 2015 section 24(10) on motor vehicle deductions from section 24(5) on the final right to reject). Kerbscope chunks by document structure:

- **Statutes (`legislation.gov.uk` XML):** Chunk by section (or subsection group when a section exceeds 800 tokens), always retaining the Act title, Part, Chapter, and Section heading in the chunk header.
- **MOT Inspection Manual (GOV.UK JSON/HTML):** Chunk by inspection item number (for example, `1.1.14 Brake discs and drums`), keeping the defect table intact inside one chunk.
- **Short words (#539):** Under the full text, `### In short: Name` holds one part in short words that a person approved. The most dangerous one is first. A part has a line `Use for: word, word` only when it can stand alone: it leaves out no cost, danger or limit that another part adds to its subject. Code then shows some of the parts when the question names them and nothing that we do not know, and all of them otherwise. A word such as "missing" names a part only beside its own thing, and a passage that only such a word found is left out when the question names nothing else. A passage without these lines always shows all its parts. A part can also have a sentence with a last day (`Until 2027-03-31:`), links, and an offer of free advice. `### More of the rule` begins the end of the full text. Search and the AI that chooses read neither, because a longer passage matches more questions about something else. `Only for: word, word` under a heading leaves the passage out of a search unless the question has one of the words, or names the section or its Act. It is for a rule that must not come first by accident, such as the right to cancel a car bought online. With a word of `Second for: word, word`, such as "delivery", the passage comes second, after another rule of law, or alone for home delivery or a wish to return the car. A phone, an app or a website opens the note on buying at a distance only beside a word about buying (`OneSpelling.AlsoAsks`). `OneSpelling.cs` lists the words that people write in several ways, such as "sub-frame". `where:` at the top of a file says where in the UK its passages apply, and shows under each of them.
- **Curated Playbooks (Markdown):** Chunk by `##` section headings with frontmatter metadata inherited by every child chunk.

## 4. PostgreSQL 17 and `pgvector` Storage Contract

The tables are made by a migration (#669), and [a job](#the-job-that-fills-the-tables) fills them (#670). The model is in `RagTables.cs`, and the rights are in [DATABASE.md](../DATABASE.md#the-tables-of-the-new-search).

| Table | One row is | Notes |
| :--- | :--- | :--- |
| `rag_sources` | An official page, an Act or a file of ours | Its `licence` cannot be empty. `live_generation` says which generation of its passages people see, and is empty until the first is published |
| `rag_document_versions` | A file of ours, or a recall as it was before DVSA changed or removed it | Never changed after it is written. A text that comes back has one row, with the day we first had it. The old versions of DVSA's whole file are not kept |
| `rag_chunks` | One passage in one generation | A refresh writes a new generation beside the live one. The key of source, section and generation is unique |
| `rag_recall_chunks` | One recall, by its number and the model of its vector | Changed in place. `kind` says if it is about a vehicle, a motorcycle, a tyre and so on, from the letters of its number (`RecallKind`). A new model gets its own rows beside the old ones. Its vector is half size, `halfvec(1536)` |
| `recall_files` | DVSA's whole recall file, for the recall card (#698) | There is one row, and the next file takes its place. It has the bytes as they came, and the UK day on which we last had them from DVSA |
| `rag_embedding_cache` | A vector that we paid for, by the hash of its text and the model | Texts of ours only, never a person's question |
| `rag_ingestion_runs` | One look at one source | What it added, changed and removed, and any problem |

Every passage in `rag_chunks` keeps where it came from, so that an answer can show its source:

| Column | Type | Purpose |
| :--- | :--- | :--- |
| `chunk_id` | `uuid` | Primary key |
| `source_id` | `text` | Its source, which also holds the licence |
| `generation` | `integer` | 1 or more |
| `version_id` | `uuid` | The document that it was made from |
| `collection` | `text` | One of the collections of [section 1](#1-the-five-document-collections), by its name in `RagCollection`: `Statutes`, `MotManual`, `Recalls`, `UkRules`, `Playbooks`. The database refuses any other |
| `section_ref` | `text` | The clause that people see (`CRA 2015 s.22`, `MOT 1.1.14`) |
| `title` | `text` | Section or topic heading |
| `content` | `text` | The whole passage in Markdown |
| `search_text` | `text` | What the search reads, without `### More of the rule` |
| `canonical_url` | `text` | The official page |
| `effective_date` | `date` | The date of the source |
| `content_hash` | `text` | SHA-256, to see that nothing changed |
| `review_state` | `text` | `approved`, or `source_changed` when its official source changed and a person has not looked yet |
| `embedding_model` | `text` | The model that made the vector |
| `embedding` | `vector(1536)` | With an HNSW index for the cosine (`vector_cosine_ops`) |
| `search_words` | `tsvector` | Made by PostgreSQL from the section, the title and the search text, with a GIN index |
| `ingested_at` | `timestamptz` | When it was written |

### The job that fills the tables

`dotnet Kerbscope.Api.dll ingest` stores DVSA's file for the recall card, reads our passages and DVSA's recalls for the search, asks OpenAI for a vector for each new or changed text, writes the tables and ends. It gives 0 when every source is as it should be, and 1 when not. `RagIngestion.cs` has the rules.

Before new passages show, the job asks one fixed question for each passage, from `backend/data/rag-seed/questions.json`. When one no longer finds its passage, none of our passages changes, and the run fails and names the question (#671). A new passage needs a question there too, or a test fails.

| Command | What it does |
| :--- | :--- |
| `ingest` | The recall card, our passages, and the recalls for the search, with one download of DVSA's file |
| `ingest --only recall-card` | DVSA's file for the recall card only. It needs no key of OpenAI, and is free |
| `ingest --only passages` | Our passages only |
| `ingest --recalls-file <path> --downloaded-on <yyyy-MM-dd>` | As `ingest`, with a copy of DVSA's file that a person downloaded on that day, because DVSA can refuse a program (#693). The card shows the day |

| Setting | What it is |
| :--- | :--- |
| `ConnectionStrings__kerbscope` | The database, with [the job's own login](../DATABASE.md#the-tables-of-the-new-search) |
| `Embeddings__ApiKey` | The key of OpenAI. **Each run with new texts costs money** |
| `Embeddings__RunLimitPounds` | The most that one run may cost, 20p if it is not set. A call that could pass it is not made |
| `Embeddings__Address` | OpenAI's address, `https://api.openai.com/v1` if it is not set |

- **A run that is repeated** writes nothing but the line that it ran and the day of DVSA's file, and asks OpenAI nothing. A run that failed carries on from what was saved. Only a batch of recalls that was paid for and could not be written is paid for again.
- **Our files:** one that is gone is no longer found. When one cannot be read, two have the same source, or there are none, no source is taken away. The same holds when a fixed question is lost or cannot be asked, and then no passage changes either.
- **People see a new generation of passages at once or not at all.** The one before stays, to go back to.
- **One run at a time.** Another one says so and ends with 1.
- **The recall card comes first** and is a source of its own, `dvsa-recalls-card`, so a failure at OpenAI does not stop it. Its file is refused with fewer than 10,000 lines that the card uses, with a tenth fewer than the last one, or when it was downloaded before the last one. The card then keeps the last one, with its day.
- **For the search, a recalls file is refused** with fewer than 8,000 recalls, with a tenth fewer than the table, or when its newest recall is older than the newest in the table. Days still to come do not count. The table then stays as it is. So when DVSA takes its newest recall back, files are refused until the next one comes. **Download a file by hand just before you use it:** one that is a little older, with the same newest day, is not noticed.
- **`rag_ingestion_runs`** has a line for each source in each run. One that still says `Running` the day after was cut off.

Measured on 1 January 2027 with DVSA's file of that day and a stand-in for OpenAI, in a container with 2 processors and 256 MB: the first run took 61 seconds and at most 217 MB, and a run with nothing new took 1 second and 126 MB. The first run also fitted in 192 MB. `rag_recall_chunks` then has 77 MB, 36 of them for its indexes. OpenAI itself takes longer to answer than the stand-in.

Measured again on 2 January 2027 with the same file, after the job began to store it for the recall card (#698): 57 seconds and at most 210 MB for the first run, and 1 second and 129 MB for a run with nothing new. `recall_files` has 3.7 MB.

## 5. Retrieval and Citation Contract

1. **Two searches, and only the first is live:**
   - **Today's search** runs in memory. It joins a word score with the likeness of groups of three characters by Reciprocal Rank Fusion (`k = 60`).
   - **The new search (#671)** is built and switched off (`GuideSearch__IsOn`). It finds passages by meaning with `pgvector`, and has no word search in the database ([0013](../decisions/0013-search-by-meaning.md)). Today's search answers when OpenAI or the database does not answer within 0.8 seconds, when a daily limit is reached, or when the database does not hold exactly the passages of the release.
   - **Only a person's own question in our chat,** and the searches that our AI writes for it (#674), may reach the new search, because each one can cost money. Letters, lookups by section, `/v1/knowledge/search` and the tools for other programs stay on today's search.
   - **Both** put a section that the question names first, such as `Section 99`, and leave out a passage for another situation (`HybridRrfRanker.ForTheSituation`).
   - The free question sets in `backend/tests/Kerbscope.Evals/` score them.
2. **Mandatory citation payload:**
   - Every grounded agent response returns structured citations: `{ sectionRef, title, canonicalUrl, licence }`.
   - The frontend renders these as verifiable source pills inside the chat widgets, alongside Open Government Licence v3.0 attribution where applicable.

## 6. Attribution Notice

Public sector information ingested from `gov.uk` and `legislation.gov.uk` is Crown Copyright and reused under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
