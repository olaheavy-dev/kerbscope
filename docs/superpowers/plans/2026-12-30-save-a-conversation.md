# Save a conversation only when the person asks (#563)

## Goal

A question saves nothing (#559). A signed-in person can ask to keep a conversation, and only answers that Kerbscope gave are kept.

## How it works

1. `/v1/assistant/run` and `/v1/assistant/stream` add a `saveSeal` to each result that may be saved: the fields to keep and an HMAC-SHA256 over them (`SaveSeals.cs`).
2. The page sends the seals to `POST /v1/cases/save-conversation`.
3. The API checks the sign-in, then every seal, then saves the whole list with one statement. A body that cannot be read gets 400 also without sign-in, as with a car. Nothing is saved or shown.

[docs/DATABASE.md](../../DATABASE.md) says what is kept, the limits and the replies.

## Choices

* The seal proves that the words are ours, so the server need not keep what was asked until somebody saves it.
* The key is only in memory. A restart ends every seal, and the person is asked to ask again.
* The id of a saved run is a hash of the answer's id and the person's. So a copy of a seal reaches no other person's rows, and the reply is the same whoever saved it first. No migration is needed.
* A question with the null letter in it, or a plate of more than 10 letters and figures, gets no seal, because the database cannot keep every such one.

## Tests

`SavedConversationTests.cs`, `SaveFailureTests.cs`, `DatabaseAccessTests.cs` and `VehicleCaseMemoryStoreTests.cs`.

## Left for later

* The page has no button to save yet, so no journey test covers it.
* Step 5: the page must send a long conversation in parts, by size (at most 64 KB) as well as by number (at most 10 answers).
* Step 5: some turns are answered in the page and never reach the API, so they get no seal: quick recall questions, similar cars and report cards with a car open, the rights letter that the page writes and the quote tool. Save must either tell the person what is left out, or the server must make a note for these. This is not decided.
* A limit on saved conversations for each person comes with accounts.
