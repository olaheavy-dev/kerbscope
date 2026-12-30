# Save a conversation only when the person asks (#563)

## Goal

A question saves nothing (#559). A signed-in person can ask to keep a conversation, and only answers that Kerbscope gave are kept.

## How it works

1. `/v1/assistant/run` and `/v1/assistant/stream` add a `saveSeal` to each result that may be saved: the fields to keep and an HMAC-SHA256 over them (`SaveSeals.cs`).
2. The page sends the seals to `POST /v1/cases/save-conversation`.
3. The API checks the sign-in, then every seal, then saves the whole list with one statement.

[docs/DATABASE.md](../../DATABASE.md) says what is kept, the limits and the replies.

## Choices

* The seal proves that the words are ours, so the server need not keep what was asked until somebody saves it.
* The key is only in memory. A restart ends every seal, and the person is asked to ask again.
* The id of a saved run is a hash of the answer's id and the person's. So a copy of a seal reaches no other person's rows, and the reply is the same whoever saved it first. No migration is needed.
* A question with the null letter in it gets no seal, because the database cannot keep it.

## Tests

`SavedConversationTests.cs`, `SaveFailureTests.cs`, `DatabaseAccessTests.cs` and `VehicleCaseMemoryStoreTests.cs`.

## Left for later

* The page has no button to save yet, so no journey test covers it.
* A limit on saved conversations for each person comes with accounts.
