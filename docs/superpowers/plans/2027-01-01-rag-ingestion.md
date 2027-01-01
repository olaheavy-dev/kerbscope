# The job that fills the search tables (#670)

Step 5 of the RAG design (#653, decision [0011](../../decisions/0011-full-rag-on-agent-framework.md)). Nothing that a visitor sees changes: the API does not read these tables before step 6.

**What it does:** `dotnet Kerbscope.Api.dll ingest` reads our passages and DVSA's recalls, asks OpenAI for the numbers (the embedding) of each new or changed text, and writes them to the tables. Then it ends. A timer starts it once a day. A release runs `ingest --only passages` after `migrate`, and goes on when that fails.

**No run in this plan costs money.** All tests use a stand-in for OpenAI. The first real run waits for the owner's yes.

## Measured first

DVSA's file of 1 January 2027, 7,857,796 bytes:

| | |
| --- | --- |
| Lines, and recalls | 18,040 and 9,095. A recall has a line for each model and run of build dates |
| Two makes or two dates for one number | None. 2 numbers have two texts |
| Text of one recall | 331 characters in the middle, 2,303 at most |
| All texts, each once | About 3.1 million characters, so about 0.8 million tokens, at 4 characters a token (an estimate) |
| Days in 2026 with a new recall | 192, with 430 recalls |
| The file when packed small | 2.2 MB |

What it costs to run is in `olaheavy-dev/kerbscope-business#3`.

Our 20 passages are 10 files with 36,815 bytes.

## Three changes to the design

| The design says | This plan | Why |
| --- | --- | --- |
| Keep each version of the recalls file | Keep the current words of each recall, and save the old words of one that DVSA changes or removes, with the day, in `rag_document_versions`. The owner chose this on 1 January 2027: "Keep only what changed (Recommended)" | A copy for each changed day is about 192 × 2.2 MB, so about 425 MB a year, for a file that is nearly the same each time |
| Every vector also goes in the cache | Recalls do not use the cache | Each batch of recalls is saved when it is done, so a run that fails carries on from the rows. The cache would hold each vector a second time, about 56 MB (9,095 × 6,148 bytes) |
| A small set of questions runs before a new generation shows | It comes with step 6, and is written in #671 | There is no search in the database before step 6. Until then the check is on counts, sections and vectors |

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
- A new `RecallText` in Core gives one `RecallText` for each recall number: make, models, date, words and kind. The card and the job share the tidying of DVSA's words.
- The kind comes from the letters before the first `/`. We found no list of DVSA's letters, so the names of the kinds are ours, read from the makes under each. Letters that we do not know give the kind `Other`, and the recall still loads.
- Two texts for one number are joined.
- The separator is set to a comma, because CsvHelper 34 guesses it. We keep our own `Trim()`, because CsvHelper does not trim. Checked on the real file: all 18,041 rows, with the header, are the same as from our reader.

### B. The job

1. **Lock.** `pg_try_advisory_xact_lock` in one open transaction on a connection of its own, with another number than `migrate`. Neon's pooled connections do not support a lock for a session. The job uses that connection before each batch, so that it does not count as idle, and stops when it is lost. A second run says "Another run is working" and ends with 1.
2. **Passages.** Each file is one source. The hash of the whole file and the model are as in the live generation: nothing to do. Otherwise get the vectors from the cache or OpenAI, and save them in the cache first. Then, in one transaction, write the document if it is new, write the new generation, and move the pointer. The new number is the highest stored one plus 1, also after a file was gone and came back. The generation before stays, and older ones go.
3. **Recalls.** Compare make, models, date, kind and words with the row. Any change gets a new vector: most need one, and the others are few. Batches of 500, each saved when it is done. Removed recalls go last, and only after every batch was saved. The old words are saved first, in the same transaction as the change.
4. **Write down** each run for each source in `rag_ingestion_runs`. A file of ours with a licence that is not allowed, or with none, cannot have a row, so the job says so in its log and ends with 1.

**A recall's vector** is made from its make, models and words, as tidied for the card. So a new model line needs a new vector too.

**A new model** writes its rows beside the old ones. Every count is for one model. The rows of an older model go only by a later step that a person starts.

A migration adds `kind` to `rag_recall_chunks`, and fixes the allowed words of each `kind`, of `state` and of `result`, as the review of #669 asked. The tables are empty, so no row can break it.

A passage gets one vector, made from its title, a new line and its search text. That is the version that won the trial of step 3 (`EmbeddingTrial.Winner`), and a test compares the two, so its result counts here too.

### C. The place in production (the owner merges)

A service in `compose.production.yaml` that runs only when it is called, with the measured memory limit, and its own two secrets. A file downloaded by hand comes in as input, so the server needs no folder for it. `tools/release.sh` starts it for the passages, after the new site answers. It is a change of infrastructure, so it is a pull request of its own. The timer, the login and the key are work for infra (#685).

## Rules

- **Licence:** only `OGL-3.0` and `kerbscope-curated`. Any other stops that source before anything is sent.
- **Cap:** a limit in pounds for each run, as a setting. Before each call the job keeps back one token for each byte, which is always more than the call can cost. After the call it counts the tokens that OpenAI reports instead. A call that could pass the cap is not made, what is saved stays, and the run ends with 1. The next run carries on.
- **No second try:** OpenAI's client tries again up to three times by default, so this is set to 0. A failed call ends that source's run.
- **Model:** `text-embedding-3-large`, with `Dimensions` set to 1,536. Its default is 3,072, which the column refuses.
- **A short recalls file is refused:** fewer than 8,000 recalls, fewer than 9 in 10 of the recalls in the table for this model, or a newest recall that is older than the newest in the table, which an old download would have.
- **DVSA's answer:** the job downloads the file as the API does. DVSA's site refused a plain program on 1 January 2027 (#693). So `ingest --recalls-file <path>` takes a file that a person downloaded. A refused download is written down as failed, the rows stay, and the passages still load.
- **A file of ours that is gone** from the repository: its source gets the state `stopped` and its pointer is emptied, so search stops finding it.
- **No number plate is sent.** `tools/check_plates.py` and a test of the trial (`NoTextOfTheTrial_HoldsANumberPlate`) refuse one in our passages before they reach `main`, so the job has no check of its own. Recall texts are not checked: 125 have part numbers of the same shape, and the file is public and has no plates.
- **No check of all tables at the start,** as the app has: the job's login may not read the others.
- **Logs** have counts, ids and types of error, never the key.

## Cases and tests

| Case | Test |
| --- | --- |
| CsvHelper reads the sample as our reader did, and quotes, line breaks in a field, a missing column and a cut file | `RecallCatalogueTests`, `RecallTextTests` |
| One recall from many lines, two texts, each kind, letters that we do not know | `RecallTextTests` |
| First run of the full size stays under the cap and fills both tables. A second run writes no passage, recall, document or vector, and makes no call | `RagIngestionTests`, stand-in counts calls |
| The third batch fails: the live generation stays, saved recalls stay, the next run asks only for the rest | `RagIngestionTests` |
| A reader during a run sees only the old generation | `RagIngestionTests` |
| One passage changed: only it is asked for. The generation before stays, an older one goes | `RagIngestionTests` |
| A file removed and brought back, a recall with new words, one with a new model line, one removed, and the old words kept | `RagIngestionTests` |
| A licence that is not allowed, and none | `RagIngestionTests` |
| A second run at the same time, and a run that loses its lock | `RagIngestionTests` |
| No files at all, and two files with one source | `RagIngestionTests` |
| The database stops a refresh half way: nothing of it stays. A run that fails takes no recall away | `RagIngestionTests` |
| A recall with a day still to come, and a character that PostgreSQL refuses | `RagIngestionTests` |
| The cap, before and in the middle of a run | `CappedEmbeddingGeneratorTests` |
| A new embedding model: both sets of rows, and the next daily file is not refused | `RagIngestionTests` |
| A refused, cut, wrong or older file | `RagIngestionTests` |
| The job's login can do all of this with its rights in `docs/DATABASE.md`, and no more | `DatabaseStepTests`, with that role |
| `ingest` with a wrong word starts no web server | `DatabaseStepTests` |

## Measure before the pull request

- The whole file through the old and the new reader. Done on 1 January 2027, by hand, because the file is not in the repository: all 14,962 rows that the recall card keeps are the same, in 46 ms in place of 142 ms, with 31 MB in place of 33 MB allocated.
- Memory and time of a full run in a container with the stand-in, and the size of the tables. Done on 1 January 2027: at most 217 MB in a limit of 256 MB, 61 seconds, and 77 MB for the recalls ([RAG_CORPUS.md](../../architecture/RAG_CORPUS.md#the-job-that-fills-the-tables)).

## Docs

`DATABASE.md`, `RAG_CORPUS.md` section 4, `PRODUCTION.md`, `status.md`, and a line in the decisions register for the history of recalls, CsvHelper and the cap.

## Review

A fresh agent reviewed this plan on 1 January 2027, before any code. It found five P1, seven P2 and two P3. All are worked in above.

Another fresh agent reviewed the job itself on the same day. It found two P1, three P2 and seven P3, and all are fixed.
