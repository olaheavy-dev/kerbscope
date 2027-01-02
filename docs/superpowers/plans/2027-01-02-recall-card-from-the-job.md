# The recall card reads what the job loaded (issue #698)

**Status:** reviewed by a fresh agent on 2 January 2027, before any code. Its findings are worked in. The owner answered the two open points the same day: see "The owner's choices".

**What a visitor gets:** the same recall card, with the same recalls. Behind it, one job loads DVSA's file, and nothing else does. The owner's rule of 1 January 2027: "Make sure we set up a proper job for anything we are loading".

## Today

- The web server downloads DVSA's file (about 8 MB) when it starts and then once a day, and keeps it in memory. After a failure it tries again after 30 minutes. The log is the only record of a load, and a restart needs the download again.
- The ingestion job (#670) downloads the same file for the search.
- So there are two downloads that DVSA can refuse (#693), and the two can be of different days.

## The design

### The job

1. **It stores the file.** A new table, `recall_files`, has one row: the bytes as DVSA sent them (`bytea`), their hash, the number of lines that the card uses, and the day on which we had the file from DVSA. Bytes, because PostgreSQL's text refuses some characters, and one of those would stop the load.
2. **The day is the UK day.** A file with the same hash changes only the day. The day never moves back.
3. **It is a source of its own,** `dvsa-recalls-card` in `rag_ingestion_runs`, before the work for the search and under the same lock. The card needs no vectors, so a failure at OpenAI does not stop it. Both steps use one download, and the card's bytes are stored first, because the search changes some of them. A new file counts as one change, so the run says `Published`. When the download is refused, both sources say so.
4. **The file is checked before it replaces the last one,** with the card's own rules of today: the columns we know, at least 10,000 lines that the card uses, and not a tenth fewer than the last file.
5. **A file that a person downloaded needs its day:** `--recalls-file <path> --downloaded-on <yyyy-MM-dd>`. Without it, the card would say that an old copy is from today. A day to come, or one before the day in the table, is refused.
6. **`ingest --only recall-card`** loads only this. It needs no OpenAI key and costs nothing.

### The server

7. **It reads the file from the database** when it starts, and then every 6 hours. It asks for the hash and the day first, and reads the file only when the hash is new.
8. **It tries again after 5 minutes only when the database gave no answer.** An empty table, or a file that cannot be read, is an answer: it waits the 6 hours, and does not read the same bytes again. A look every 5 minutes would keep a hosted database awake all month.
9. **It keeps the file in memory,** as today, so the rules of `RecallCatalogue` do not change. The day is kept beside it, because it can change when the file does not.
10. **It never calls DVSA's recall site.** `RecallFileUpdates` and its HTTP client go. The address and the size limit stay with the job.
11. **It uses the same connection text as `LivePassages`,** so there is no second pool.

## Why the file, and why in memory

Measured on DVSA's file of 1 January 2027, for the 14,962 lines that the card uses. The text is the model, the concern, the defect and the remedy:

| Make | Lines | Text |
| --- | --- | --- |
| Mercedes | 1,835 | 549 KB |
| Ford | 1,211 | 407 KB |
| BMW | 987 | 373 KB |
| Volvo | 1,080 | 341 KB |

| Choice | For | Against |
| --- | --- | --- |
| **The file in one row, read into memory (chosen)** | The matching stays as it is. A car check asks the database nothing, so it does not wait for one that sleeps | The API keeps the 7 MB that it uses today. After a restart it needs the database once, where today it needs DVSA |
| A row for each line, and a query for each car | The API gets 7 MB back | The names are matched by code, so each check reads every line of the make. Each fault of the database empties the card |

## What the card says

| The server has | The card |
| --- | --- |
| A copy | The recalls, and the day on which we had them from DVSA |
| No copy: the job never ran, or the database has not answered since the start | "Unavailable", as today: it cannot check. Never that there is no recall |
| A copy, and the database stops | The copy with its day |
| A file in the table that it cannot read | The copy that it has, and a warning in the log |
| Live keys and no database | "Unavailable", and one line in the log at the start |

## The owner's choices, 2 January 2027

1. **The card when the database stops:** "Last list with its date (Recommended)". #698 first said that the card then cannot check. Now it says so only when there is no copy.
2. **A live site without a database:** "Yes, recalls need a database (Recommended)", over keeping the download as a backup.

## Order of the release

1. `release.sh tables`, which makes the table.
2. The rights for both logins, from `docs/DATABASE.md`. A server without a right stops at its start and names it.
3. `ingest --only recall-card`, with the job's login and no OpenAI key. `compose.production.yaml` refuses that today and must allow it.
4. `release.sh`. So the new server never starts with an empty card.

The daily timer (#685) runs `ingest --only recall-card` until the owner approves the first paid run, and the whole `ingest` after that.

## Tests

| Rule | Test |
| --- | --- |
| The server never asks DVSA's recall site | `RecallFileTests`: a server with live keys and a stand-in for every connection |
| The same recalls as today | The tests of `RecallCatalogue`, the card and its journey, unchanged |
| The same file on a later day: the card has the later day, and the file is not read again | Integration test |
| The UK day, also at 23:30 UTC in July | `RagIngestionTests` |
| No copy means "Unavailable": an empty table, a database that does not answer, no database | `RecallFileTests` |
| A copy stays when the database stops, or the new file cannot be read | Integration test |
| The waiting times: 6 hours after an answer, 5 minutes without one | Unit test with a clock |
| A wrong or short file does not replace the last one, nor one with a day before it or to come | `RagIngestionTests` |
| OpenAI fails, and the card still gets its file. Bytes that the search changes are stored as they came | `RagIngestionTests` |
| `--only recall-card` needs no key and calls nobody at OpenAI | `DatabaseStepTests`, and `check_production.py` for the container |
| Each login has only its rights, and a server without one stops and names it | `DatabaseStepTests` |

## Also to change

- **Tests that know the download:** `MadeUpCarsTests.AsLive` and `NoPlateInLogsTests` (both by the name `RecallFileUpdates`), `ProviderErrorTests`, `VisitorCarCheckTests`, `RecallCatalogueTests`, the sizes of the files in `DatabaseStepTests` and `RagIngestionTests`, and `frontend/journeys/reference.spec.ts`.
- **Tools:** `tools/measure-memory` reads the file from DVSA's stand-in and has no database. It gets a database with a loaded row, and the API and the job are measured again. The API may use 512 MB and the job 256 MB. `tools/check_production.py` gets the new command.
- **Docs:** `DATABASE.md` (the rights inside the two blocks that make a login, and one line for a database that already runs), `PRODUCTION.md`, `RAG_CORPUS.md`, `backend/.env.example`, the register's line of 26 December 2026, `status.md`, and the issues #685 and #693.
- **A developer with live keys** runs the job once on their own computer.

## Not in this step

- An alert when the copy is old (#269, #693). Until then the copy has no age limit, as today, and the card shows its day.
- The search of recalls by meaning (#675).
