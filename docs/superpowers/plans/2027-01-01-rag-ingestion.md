# The job that fills the search tables (#670)

Step 5 of the RAG design (#653, decision [0011](../../decisions/0011-full-rag-on-agent-framework.md)). Nothing that a visitor sees changes: the API does not read these tables before step 6.

**What it does:** `dotnet Kerbscope.Api.dll ingest` reads our passages and DVSA's recalls, asks OpenAI for the numbers (the embedding) of each new or changed text, and writes them to the tables. Then it ends. A timer starts it once a day, and a release starts it after `migrate`.

**No run in this plan costs money.** All tests use a stand-in for OpenAI. The first real run waits for the owner's yes.

## Measured first

DVSA's file of 1 January 2027, 7,857,796 bytes:

| | |
| --- | --- |
| Lines, and recalls | 18,040 and 9,095. A recall has a line for each model and run of build dates |
| Two makes or two dates for one number | None. 2 numbers have two texts |
| Text of one recall | 331 characters in the middle, 2,303 at most |
| All texts, each once | About 3.1 million characters, so about 0.8 million tokens, at 4 characters a token (an estimate) |
| Cost of the first load | About $0.10, or 8p before VAT, at $0.13 for a million tokens |
| Days in 2026 with a new recall | 192, with 430 recalls |
| The file when packed small | 2.2 MB |

Our 20 passages are 10 files with 36,815 bytes.

## Three changes to the design

| The design says | This plan | Why |
| --- | --- | --- |
| Keep each version of the recalls file | Do not keep the file. Each recall has its own row, with the hash of its text | A copy for each changed day is about 190 × 2.2 MB, so about 420 MB a year, for a file that is nearly the same each time. The job may not delete old copies. What we lose: the words of a recall before DVSA changed them |
| Every vector also goes in the cache | Recalls do not use the cache | Each batch of recalls is saved when it is done, so a run that fails carries on from the rows. The cache would hold each vector a second time, about 56 MB (9,095 × 6,148 bytes) |
| A small set of questions runs before a new generation shows | It comes with step 6 | There is no search in the database before step 6. Until then the check is on counts, sections and vectors |

Our own files still go in `rag_document_versions`, because they are small.

## Packages

| Package | For | Licence | Known faults |
| --- | --- | --- | --- |
| `Microsoft.Extensions.AI.OpenAI` 11.1.0, with `OpenAI` 2.15.0 | Embeddings. Approved in decision 0011 | MIT | None in OSV, 1 January 2027 |
| `CsvHelper` 34.1.0 | The recalls file, in the job and in the recall card, in place of our own reader | MS-PL or Apache-2.0 | None in OSV, 1 January 2027 |

`Microsoft.Extensions.DataIngestion` is still a preview, so we do not take it.

## Two pull requests, then one for the owner

### A. Read the recalls file with CsvHelper

- `RecallCatalogue` reads with CsvHelper, and `ReadCsv` goes.
- A new `RecallTexts` in Core gives one `RecallText` for each recall number: make, models, date, text, hash and kind. The card and the job share the tidying of DVSA's words.
- The kind comes from the letters before the first `/`. The names of the kinds are checked in DVSA's own data guide. Letters that we do not know give the kind `Other`, and the recall still loads.
- Two texts for one number are joined.

### B. The job

1. **Lock.** One PostgreSQL advisory lock for the whole run, on a connection of its own. A second run says "Another run is working" and ends with 1.
2. **Passages.** Each file is one source. Same words and same model as the live generation: nothing to do. Otherwise: get vectors from the cache or OpenAI, then in one transaction write the document, the new generation, and move the pointer. Older generations go, and the one before stays.
3. **Recalls.** Compare the hash of each recall with its row. Ask for vectors only for new and changed ones, 500 at a time, and save after each batch. A recall that is gone from the file is deleted.
4. **Write down** each run for each source in `rag_ingestion_runs`.

A migration fixes the allowed words of `kind`, `state` and `result`, as the review of #669 asked. The tables are empty, so no row can break it.

A passage gets one vector, made from its title, a new line and its search text. That is the version that won the trial of step 3 (`EmbeddingTrial.Winner`), and a test compares the two, so its result counts here too.

### C. The place in production (the owner merges)

A service in `compose.production.yaml` that runs only when it is called, with the measured memory limit and its own two secrets. It is a change of infrastructure, so it is a pull request of its own. The timer, the login and the key are work for infra (#685).

## Rules

- **Licence:** only `OGL-3.0` and `kerbscope-curated`. Any other stops that source before anything is sent.
- **Cap:** 20p for a run, more than twice the first load. Before each call the job counts one token for each byte, which is always more than the call can cost. A call that could pass the cap is not made, what is saved stays, and the run ends with 1. The next run carries on.
- **No second try of its own:** a failed call ends the source's run. The next run carries on.
- **A short recalls file is refused:** fewer than 15,000 lines, or fewer than 9 in 10 of the recalls in the table.
- **DVSA's answer:** the job downloads the file as the API does. DVSA's site refused a plain program on 1 January 2027 (#693). So `ingest --recalls-file <path>` takes a file that a person downloaded. A refused download is written down as failed, the rows stay, and the passages still load.
- **A file of ours that is gone** from the repository: its source gets the state `stopped` and its pointer is emptied, so search stops finding it.
- **No number plate is sent.** The job refuses a passage of ours that holds one. Recall texts are not checked: 125 have part numbers of the same shape, and the file is public and has no plates.
- **Logs** have counts, ids and types of error, never the key.

## Cases and tests

| Case | Test |
| --- | --- |
| CsvHelper reads the sample as our reader did, and quotes, line breaks in a field, a missing column and a cut file | `RecallCatalogueTests` |
| One recall from many lines, two texts, each kind, letters that we do not know | `RecallTextsTests` |
| First run fills both tables. A second run writes no row and makes no call | `IngestionTests`, stand-in counts calls |
| The third batch fails: the live generation stays, saved recalls stay, the next run asks only for the rest | `IngestionTests` |
| A reader during a run sees only the old generation | `IngestionTests` |
| One passage changed: only it is asked for. The generation before stays, an older one goes | `IngestionTests` |
| A file removed, a recall changed, a recall removed | `IngestionTests` |
| A licence that is not allowed, and none | `IngestionTests` |
| A second run at the same time | `IngestionTests` |
| The cap, before and in the middle of a run | `SpendingCapTests` |
| A refused, cut or wrong file | `IngestionTests` |
| The job's login can do all of this with its rights in `docs/DATABASE.md`, and no more | `IngestionTests`, with that role |
| `ingest` with a wrong word starts no web server | `DatabaseStepTests` |

## Measure before the pull request

- The whole file through the old and the new reader: the same lines. By hand, because the file is not in the repository.
- Memory and time of a full run in a container with the stand-in, and the size of the tables.

## Docs

`DATABASE.md`, `RAG_CORPUS.md` section 4, `PRODUCTION.md`, `status.md`, and a line in the decisions register for the recalls file, CsvHelper and the cap.
