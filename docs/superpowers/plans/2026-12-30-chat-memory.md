# The chat uses its earlier messages (#63, and the free part of #283)

A follow-up such as "is that expensive to fix?" has no subject of its own. The AI now also gets the last few questions of the open chat, so it can find out what "that" is. The owner decided on 29 December 2026: "Build it don't switch off". So there is no setting for it.

## What is sent, and why so little

| What | Limit | Reason |
| --- | --- | --- |
| The person's last questions | 3 | "It" and "that" nearly always point to one of the last few. Each one more makes every question cost more |
| The words of each | The first 200 characters, after cleaning | About two sentences, which is enough to name a fault |
| The topic of each answer | 1 word | Tells the AI what a correction is about |
| Which checked facts it showed | Ids such as `mot.defects` | "That" can point to the answer. An id says so without repeating a value |

The answers are not sent. Their figures could then be taken for facts, and they are the longest part.

The page sends whole questions, at most 1,000 characters each, as for a new question. The server refuses longer ones, and more than 3. It cuts to 200 only after it takes the number plates out, so that half a plate never stays. The largest body of a question goes from 16 KB to 32 KB, because each letter can take 6 bytes.

## How it works

1. The page keeps the questions in the open tab only. It sends those about the car that is open, or about no car.
2. The call that already chooses the specialist also returns `follows`: the number of the earlier question that this one goes on from, or `none`. Both are ids from a fixed list, so [decision 0006](../../decisions/0006-warnings-first-answers.md) holds: no text from the AI is shown. There is no extra AI call.
3. Only that one question goes to the call that chooses the facts. It also helps to search our guides, and a fault code in it is looked up again.
4. With no earlier question, both calls send exactly what they sent before. So the scores that were paid for still count.

## Rules

- **Untrusted text.** An earlier question is never evidence. Every fact comes from a check made for the new question, and the answer has only our own sentences. It cannot close its tag or start a new line.
- **One car.** The server drops a question about any car but the one in the request. An earlier question never chooses a car.
- **Seller.** The check of who sold the car does not read earlier questions. A chosen seller stays as chosen.
- **Privacy.** The plate rules for a question also clean the earlier ones. Nothing logs or saves them.
- **Not understood.** The AI can answer `unclear`. The person then gets the four topics, as when the AI cannot choose.
- **No AI,** a limit reached or a pressed topic: the earlier questions change nothing.

## Cost

Prices are in `AiPrice`: Haiku 5.5 takes $0.10 for a million tokens in, at $1.3158 for £1.

- A usual follow-up adds about 500 tokens in: about **£0.00004**, or 0.004p. This is an estimate, at 4 characters for a token. 1,000 follow-ups add about 4p.
- The most that it can add is below **£0.0004** (0.04p). A test measures this, and counts every byte as a token.
- The reply gets one more short id. How much longer the AI thinks is not measured, but its limit of 1,000 tokens out for each call stays.
- The £1 a day still holds. `MeteredChatClient` counts the whole text of each call before it is made, the earlier questions too.

## Tests

- `ConversationTests`: three conversations of 5 to 8 messages (`Data/conversations.json`) and a test for each rule. A stand-in plays the AI.
- `ChatMemoryApiTests`: the whole server, with a follow-up, a change of car, the limits and the daily limit.
- `earlier.test.ts` and `page.test.tsx`: what the page sends.
- `journeys/conversation.spec.ts`: one chat about two cars, against the real server. The AI is off there.

## Not in this change

- **The paid part of #283.** The tests show what the AI is sent and what our code does with its choice. They do not show how well the real AI chooses.
- **"The case page lists saved runs" in #63.** That page is gone (#61).
- **A price for a repair.** Kerbscope has no source for one. A question about the cost opens the quote check for that car, as it does today.
