# Saved cars: short answer, colour, body shape and limits (#584)

The API part of step 5 of the [accounts plan](2026-12-30-accounts.md). The Save button and My cars (#586) build on it.

## Goal

A saved car also keeps our short answer, its colour and its body shape. One person has a limit on what they can save.

## Decided by the owner

- 30 December 2026: a saved car keeps our own short result, with our short answer. 50 saved cars and 200 saved conversations for each person.
- 31 December 2026: "Yes, save both (Recommended)" for the car's colour and body shape.

## The calls

### `POST /v1/cases/save-car`

```json
{ "registrationNumber": "YP17KRI", "shortAnswer": { "code": "items", "count": 2 } }
```

`shortAnswer` is optional. `code` is the `rule` that `buyerAnswer()` gives, or `"clear"` when `rule` is `null`. `count` is the number in the headline of `items`, from 1 to 999. With every other code, leave it out or send `null`.

The reply is 200:

```json
{
  "registrationNumber": "YP17KRI", "make": "FORD", "model": "FIESTA",
  "motExpiryDate": "2027-03-13", "checkedOn": "2026-12-31",
  "colour": "BLUE", "bodyArchetype": "hatchback",
  "shortAnswer": { "code": "items", "count": 2 },
  "keptEarlier": false
}
```

`make`, `model`, `motExpiryDate`, `colour`, `bodyArchetype` and `shortAnswer` can be `null`. With `keptEarlier: true`, everything in the reply is from the earlier save, the short answer too.

### `POST /v1/cases/save-conversation`

```json
{ "conversationId": "<a UUID>", "answers": ["<saveSeal>", "..."] }
```

The reply is 204. `conversationId` is now required. The browser makes it once for each conversation (`crypto.randomUUID()`) and sends it with every call for that conversation. There are 1 to 10 seals in a call, each as the server sent it.

### `GET /v1/cases/list` and `POST /v1/cases/open-car`

Each car also has `colour`, `bodyArchetype` and `shortAnswer`, as above. For a car with only a conversation they are `null`, and so is `checkedOn`. The list now holds every saved car, and the newest 200 cars that only have a conversation. It held 50 of both together.

### Refusals

| Status | `code` | `error` |
| --- | --- | --- |
| 409 | `too-many-cars` | You can keep up to 50 cars. Delete one to save another. |
| 409 | `too-many-conversations` | You can keep up to 200 conversations. Delete one to save another. |
| 409 | `conversation-full` | One conversation can keep up to 100 answers. Start a new one to save more. |
| 409 | `answers-refused` | This conversation can no longer be saved. Ask your question again to save it. |
| 400 | none | A short answer that is not in the list, or no conversation id. This is a fault in our page, not something to show |

The owner approved the first three sentences on 31 December 2026.

## Choices

| Point | Choice |
| --- | --- |
| Our short answer | A code and a count, never the words. So nobody can write words of their own into a saved car, and the words stay in one file |
| Who sends it | Our web server, from `buyerAnswer.ts`. The API cannot see the difference, so in #586 our web server must work it out and must not pass on one that the browser sends |
| A save with no answer | Empties the earlier one, because that was about the earlier check |
| A car with only a conversation | Not a saved car. It takes none of the 50 places, or a person could lose room for cars by saving conversations. Saving the car itself takes a place |
| The list | Held 50 rows of both kinds, so a saved car could drop out after 50 newer conversations. Now it has every saved car, also after the limit is made lower, and room for one car for each conversation. `hasMore` stays for a person whose conversations are about more cars than that |
| Answers in one conversation | 100, ten full calls. Without a bound, one id could hold everything. The most for one person is then 20,000 answers |
| An answer that is saved already | Stays in its first conversation and does not count again. So saving again under a new id is not refused, and adds nothing |
| All or none | A call that would pass a limit saves nothing |
| The count | In the statement that saves, after the person's lock |
| Rows from before | They have no conversation id, and count as no conversation |
| The limits | Settings from 1 to 1,000, as the owner's answer to choice 8 of the accounts plan says |

## Query plans

Read with `EXPLAIN (ANALYZE, BUFFERS)` on PostgreSQL 17, with 120,000 cars and 220,000 answers of 2,001 people. One of them has the most possible: 200 full conversations with 20,000 answers.

| Query | With `ix_vehicle_case_runs_owner_conversation` | Without it |
| --- | --- | --- |
| Conversations of the person with the most | 2.0 ms, 28 pages read | 10.1 ms, 2,525 pages |
| Conversations of a person with 100 answers | 0.1 ms, 4 pages | 0.4 ms, 104 pages |
| Saved cars of the person with the most | 0.03 ms, by the primary key | No index added |
| The list of the person with the most, 250 cars | 1.6 ms, by the indexes that exist | No index added |

The gain is in the pages, which a database that has just started reads from the disk. All of it runs while the person's lock is held.

## Before the release

The migration adds four columns and one index, and removes nothing. The app's role needs no new right for them, because its rights are for whole tables. Deleting one conversation needs one (below).

**Going back to the release before this one.** That release does not know the short answer, the colour or the body shape. When it saves a car again, it writes a new check and leaves the old short answer beside it. Today nobody can sign in, so this harms nothing. Once accounts are open, empty the old answers before the newer release starts again, as the role that owns the tables:

```sql
UPDATE vehicle_case_files SET short_answer = NULL, short_answer_count = NULL;
```

The cars then show no short answer until they are saved again.

## Tests

| Criterion | Test |
| --- | --- |
| Colour and shape come from the server, and are in every reply | `SavedAnswerTests`, `SavedListTests` |
| Only a known short answer is taken | `SavedAnswerTests`, `ShortAnswerTests` (the same list as the frontend) |
| An outage keeps the earlier answer | `SavedAnswerTests`, `DatabaseAccessTests` |
| The limits, one after the other and at the same moment | `SavedLimitTests`, on both stores |
| One person's id never touches another's conversation | `SavedLimitTests` |
| Rows from before still open | `DatabaseStepTests` |
| The number of commands for each call | `DatabaseAccessTests` |

No page uses this yet, so the journey test comes with #586.

## Delete one conversation (#587)

At the limit of 200 conversations we say "Delete one to save another". Without this call, that could cost a person a saved car.

`POST /v1/cases/delete-conversation` with `{ "conversationId": "<a UUID>" }` answers 204, also when the person has no such conversation. No id, or one that is not a UUID, gets 400. A delete that fails gets 503 with "Could not delete just now. Try again." Each answer in `open-car` and `no-car` now has a `conversationId`, which is `null` in an answer from before #584.

| Point | Choice |
| --- | --- |
| A conversation about several cars | Its answers go from all of them, and from the answers with no car |
| A car that then has nothing saved | It goes in the same step. A saved car stays, with no answers |
| A car saved before #562, with the full records and no day of a check | It stays, and so does every row that the conversation never touched |
| Another person's conversation | Never touched, and the reply is the same |
| Answers from before the ids | They stay readable, and go with their car |

**Before the release:** the app's role needs one new right, or the server does not start: `GRANT DELETE ON public.vehicle_case_runs TO <app_role>;` ([The app's role](../../DATABASE.md#the-apps-role)). Until now it could not delete an answer by itself, only a car with its answers.

**Tests:** `DeleteConversationTests` (both stores), `SaveAndDeleteTests` (a save and a delete that overlap, in both orders), `DatabaseStepTests` (the right), `SaveFailureTests`, `NoAccountTests`.
