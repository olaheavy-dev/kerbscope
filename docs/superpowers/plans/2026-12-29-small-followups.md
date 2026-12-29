# Two small follow-ups: the database check (#393) and the web server's log (#395)

**Goal:** the database check sees a column that may or may not be empty against the model, and lets an older app start on a newer database. The web server's log says why the API could not be reached.

## What we build

- **Empty columns:** `DatabaseSchema.cs` asks the EF Core model if each column may be empty, and compares it with the database, both ways.
- **A newer database:** when the history holds a migration later than the app's own last one, the check leaves out types and empty values. A missing table, column, key or right still stops the app. An unknown migration that is not later changes nothing.
- **The log:** `console-lines.ts` prints the `code` of an error's cause, only in the form that the error's own code must have (`CODE`). `CODE` now also takes `UND_ERR_...`, the codes of Node's own `fetch`. It also reads one cause deeper, because Next.js wraps the error of an answer that is cut in the middle.
- **The proxy:** `frontend/src/lib/api/proxy.ts` answered 502 or 504 and dropped the error, so the log never had it. It now logs the error first, but not when the person left. No other catch in the web server hides a failed call to the API.
- **The last line of `migrate`:** it says when types and empty values were not compared, because the database is newer.

## Tests

| Criterion | Test |
| --- | --- |
| A column that may be empty, or may not, against the model is named | `DatabaseStepTests.cs`, `AColumnThatMayBeEmpty_OrMayNot_AgainstTheModel_IsNotReady` |
| An older app starts when a later release widened a type or let a column be empty | `DatabaseStepTests.cs`, `AnOlderApp_StartsOnANewerDatabase` |
| An unknown migration hides no missing column or key, and an earlier one excuses no type | `DatabaseStepTests.cs`, `AnUnknownMigration_HidesNoMissingColumnOrKey` |
| Without a newer migration, types are still exact | `DatabaseStepTests.cs`, `TablesWithAnotherTypeOrWithoutAKey_AreNotReady` |
| `ECONNREFUSED` of a cause shows | `console-lines.test.ts`, "shows the code of its cause" |
| A number plate as the code of a cause stays hidden, and no cause is fine | `console-lines.test.ts`, "leaves out a code or a digest of another form" |
| A failed call to the API is logged, and one that the person left is not | `proxy.test.ts`, "answers 502", "answers 504" and "logs nothing when the person leaves" |
| The built server prints the kind and `ECONNREFUSED` or `UND_ERR_SOCKET`, and never the address | `traces.spec.ts`, "the console says why the API gave no answer" |
| `migrate` says when it did not compare types | `DatabaseStepTests.cs`, `AnOlderApp_StartsOnANewerDatabase` |
| A cause with a getter that throws gives the fixed line | `console-lines.test.ts`, "never throws" |

## Left as it is

- A later migration that makes a column need a value, where the older app leaves it empty, does not stop the older app at its start. `docs/DATABASE.md` already says that the last release must work with the changed tables.
- Our own time limit prints as `DOMException` with its place, because its code is a number.
- `proxy.ts` comes from `house-template-nextjs`, so this fix belongs there too.
