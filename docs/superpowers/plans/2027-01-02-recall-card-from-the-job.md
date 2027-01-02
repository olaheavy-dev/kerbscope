# The recall card reads what the job loaded (issue #698)

**Status:** first version, before its review.

**What a visitor gets:** the same recall card, with the same recalls. Behind it, one job loads DVSA's file, and nothing else does. The owner's rule of 1 January 2027: "Make sure we set up a proper job for anything we are loading".

## Today

- The web server downloads DVSA's file (about 8 MB) when it starts and then once a day, and keeps it in memory. The log is the only record of a load, and a restart needs the download again.
- The ingestion job (#670) downloads the same file for the search.
- So there are two downloads that DVSA can refuse (#693), and the two can be of different days.

## The design

1. **The job stores the file.** A new table, `recall_files`, has one row: the file as DVSA sent it, its hash, and the day on which the job last had it from DVSA. A file with the same hash changes only the day.
2. **The job does this before the work for the search, as a source of its own** (`dvsa-recalls-card` in `rag_ingestion_runs`). The card needs no vectors, so a failure at OpenAI must not stop it. Both steps use the one download.
3. **The file is checked before it replaces the last one,** with today's rules of the card and the job: the columns we know, at least 10,000 lines that the card uses, not a tenth fewer than the last file, and not older than it.
4. **The server reads it from the database:** when it starts, and then every 6 hours. It asks for the hash and the day first, and reads the file only when the hash is new. After a failure it looks again after 5 minutes.
5. **The server keeps the file in memory,** as today, so `RecallCatalogue` and the card's rules do not change.
6. **The server has no address of DVSA's file any more.** `RecallFileUpdates` and the download in `DvsaRecallFile` go.
7. **`ingest --only recall-card`** loads only this, and needs no OpenAI key. It costs nothing.

## Why the file, and why in memory

Measured on DVSA's file of 1 January 2027, for the 15,006 lines that are about cars and vans:

| Make | Lines | Text |
| --- | --- | --- |
| Mercedes | 1,835 | 639 KB |
| Ford | 1,211 | 466 KB |
| BMW | 1,031 | 435 KB |

| Choice | For | Against |
| --- | --- | --- |
| **The file in one row, read into memory (chosen)** | The matching stays as it is. A car check asks the database nothing. A short fault of the database changes nothing for visitors | The API keeps the 7 MB that it uses today |
| A row for each line, and a query for each car | The API gets 7 MB back | The names are matched by code, so each check reads every line of the make: up to 639 KB. Each fault of the database empties the card |
| The makes and models worked out by the job | Small queries | A change in our matching needs a new load, and the two can differ |

## What the card says

| The server has | The card |
| --- | --- |
| A copy | The recalls, and the day on which the job had them from DVSA |
| No copy: the job never ran, or the database does not answer since the start | "Unavailable", as today: it cannot check. Never that there is no recall |
| A copy, and the database stops | The copy with its day |
| A file in the table that cannot be read | The copy that it has, and a warning in the log |

The issue says "With the database stopped, the card says that it cannot check". With a copy in memory that is true only until the first read. A card with the right recalls and their day is better for the visitor, so the criterion becomes: with no copy, it cannot check.

## Order of the release

The card is empty until the job has run once on the server. `ingest --only recall-card` can run as soon as the table is there, because it costs nothing. The setup of the server (#685) needs the rights for the new table.

## Tests

| Rule | Test |
| --- | --- |
| The server never asks DVSA's recall site | Acceptance test: a server with live keys and a stand-in for every connection |
| The same recalls as today | The existing tests of `RecallCatalogue`, the card and its journey |
| The day is the one on which the job had the file | Unit test on a real database |
| No copy means "Unavailable" | Integration test with the database stopped, and with an empty table |
| A copy stays when the database stops, or the new file cannot be read | Integration test |
| A new file is read, and one with the same hash is not read again | Integration test that counts the statements |
| A wrong, short or older file does not replace the last one | `RagIngestionTests` |
| OpenAI fails, and the card still gets its file | `RagIngestionTests` |
| `--only recall-card` needs no key and calls nobody at OpenAI | Acceptance test |
| Each login has only its rights | `DatabaseStepTests` |
| No fault stops the server | `RecallFileTests` |

## Not in this step

- An alert when the copy is old (#269, #693).
- The search of recalls by meaning (#675).
