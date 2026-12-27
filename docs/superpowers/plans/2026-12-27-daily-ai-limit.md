# The AI stops at £1 a day (issue #280)

**What changes:** the owner chose £1 a day for everybody together. Before each AI call the server sets aside the most that the call can cost, in one database step. After the call it gives back what was not used. When there is no room, the call is not made: the person chooses a topic, and the answer shows every checked fact, as it does when the AI is off.

## How the cost is counted

- **Before the call:** one token for each byte of text (always too high), 1,000 more for what the service adds, and the longest answer allowed. For a normal question this is about 0.6p.
- **After the call:** the number of tokens that the service reports, at its prices, in pounds at HMRC's rate.
- **A call that stops halfway** gives no count, so it counts as the most that it can cost. An error in place of a reply costs nothing, and neither does a call that never reached the service.
- **A model without a price** in `AiPrice.cs` stops the server at the start.
- **Not counted:** VAT, and our own paid tests (`make evals-paid`), which need the owner's yes each time.
- **The exchange rate is a setting.** If the pound falls 5% and nobody changes it, £1 on our count is about £1.05 on the bill.

Money spent and money set aside are kept apart, so the log can tell a spent limit from a busy moment.

## When something is wrong

| Case | What happens |
|---|---|
| Two questions at once, on one server or two | PostgreSQL checks the limit and adds the amount in one statement |
| The database is down or frozen | No AI call. We wait 2 seconds at most for each step, and money set aside too late is given back |
| A restart | The total is in the database (`ai_spend_days`) |
| The server stops during a call | The money set aside for that call stays until midnight. If many such calls fill the limit, the log says "a busy moment" and not that the limit is spent |
| A live server with an AI key and no database | It stops at the start and says which setting is missing |
| A very long question sent straight to the server | Refused over 1,000 characters, the same as the chat box |
| Midnight | A new day starts at midnight in the UK. A call counts on the day that it began |

The log has a warning at 80% spent and an error when the limit has no room, once a day for each server. They become alerts with #269. Each call also logs its model, tokens, cost and time, which #267 will send to Langfuse. The question, the answer and the number plate are never logged.

## Tests

`AiDailyLimitTests.cs` covers each case above. `AiDailyLimitApiTests.cs` runs the whole server with a stand-in for the AI. The journeys already run with the AI off, which is what a person gets at the limit.

The database test is skipped unless `KERBSCOPE_TEST_DATABASE` names a database, because CI has none. It was run on PostgreSQL 18.3: 200 requests from two stores at once stopped at £0.99 of £1.

## Docs checked

- [AI prices](https://platform.claude.com/docs/en/about-claude/pricing) and [token counts in a stream](https://platform.claude.com/docs/en/build-with-claude/streaming), whose last count is the total
- [`DelegatingChatClient`](https://learn.microsoft.com/dotnet/ai/ichatclient#custom-ichatclient-middleware): a step around every AI call
- [`INSERT ... ON CONFLICT DO UPDATE`](https://www.postgresql.org/docs/18/sql-insert.html): one step, also when many run at once
