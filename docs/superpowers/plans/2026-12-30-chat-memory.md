# The chat uses its earlier messages (#63, and the free part of #283)

A follow-up such as "is that expensive to fix?" has no subject of its own. The AI now also gets the last few questions of the open chat, so it can find out what "that" is. The owner decided on 29 December 2026: "Build it don't switch off". So there is no setting for it.

## What is sent, and why so little

| What | Limit | Reason |
| --- | --- | --- |
| The person's last questions | 3 | "It" and "that" nearly always point to one of the last few. Each one more makes every question cost more |
| The words of each | The first 200 characters, after cleaning | About two sentences, which is enough to name a fault |
| The topic of each answer | 1 word | Tells the AI what a correction is about |
| Which question it was about | A number in this list | Finds the start when follow-ups come in a row |
| Which checked facts it showed | Ids such as `mot.defects` | "That" can point to the answer. An id says so without repeating a value |

The answers are not sent. Their figures could then be taken for facts, and they are the longest part.

The page sends whole questions, at most 1,000 characters each, as for a new question. The server refuses longer ones, and more than 3. It cuts to 200 only after it takes the number plates out, so that half a plate never stays. The largest body of a question goes from 16 KB to 32 KB, because each letter can take 6 bytes.

## How it works

1. The page keeps the questions in the open tab only. It sends those about the car that is open, or about no car.
2. The call that already chooses the specialist also returns `follows`: the number of the earlier question that this one goes on from, or `none`. Both are ids from a fixed list, so [decision 0006](../../decisions/0006-warnings-first-answers.md) holds: no text from the AI is shown. There is no extra AI call.
3. Follow-ups can come in a row: "What does P0420 mean?", "is that serious?", "can I still drive with it?". Each answer says which question its own was about (`goesOnFrom`, a number in the list that was sent), or none when it said so itself or started something new. The page keeps that and sends it back. So one step finds the start of a chain, and nobody guesses it from words. "Is this any good?" about the open car starts something new, so a "why?" after it does not bring the old code back. A question without the mark is a stop.
4. The linked question helps only when the new one gives nothing alone: it names no subject, has no fault code, and finds nothing in our guides, buyer rights included. The linked question must also name a subject or a code, because two that name nothing can match a guide by chance. `KerbscopeAgentHarness` decides this in one place. Then the linked question helps to search the guides, and its fault code is looked up again. There is one more case, in the next point. In every other one the checked facts are the ones with no link. The call that chooses among them reads the linked question only when the new one has no subject and no code, so that it knows what "that" is. So "what about the mileage?" leaves the old code behind.
5. "Is that dangerous?" names no subject either, but the word "dangerous" matches a guide about the MOT. So when the new question points back ("it", "that", "this", "these", "those", "they" or "them") and matched guides, none of them about buyer rights, the fault code of the linked question is looked up too (#488). All that the question found alone stays, and its first guide always shows. The code is the only addition. The specialist must be one who looks up codes.
6. The AI that sorts a follow-up is told whether a car is open, never which one. So "is this any good?" is about that car, whatever came before.
7. With no earlier question, both calls send exactly what they sent before, but for number plates that were missed until now. So the scores that were paid for still count.

## Rules

- **Untrusted text.** An earlier question is never evidence. Every fact comes from a check made for the new question, and the answer has only our own sentences. It cannot close its tag or start a new line.
- **The mark** can be forged like the rest. It can only choose an earlier question of the same list and car. Any other number counts as none.
- **One car.** The server drops a question about any car but the one in the request. An earlier question never chooses a car.
- **Seller.** The check of who sold the car does not read earlier questions. A chosen seller stays as chosen.
- **Privacy.** The plate rules for a question also clean the earlier ones. A plate in parts over some questions is no plate in any of them, so an earlier question is left out when it makes one with what is sent after it. Nothing logs or saves them.
- **Not understood.** The AI can answer `unclear`. The person then gets the four topics, as when the AI cannot choose.
- **No AI,** a limit reached or a pressed topic: the earlier questions change nothing.

## Known limits

- **Plates.** `PromptPrivacy` finds a plate by its shape, with any separator, and also when it is encoded or in other letter forms. It does not find:
  - a dateless plate such as "1234 AB", which looks like any other number and word. The plate of the open car is found in any shape, but not with look-alike letters or with words between its parts ("1234 and AB");
  - a plate in parts with other words between them ("it starts with LD21 and ends with VWI"), or with its end first, in one question or over some;
  - a place and an ordinary word, such as "SK14, but", when they are in fact a plate;
  - a plate with a currency or a percent sign between its parts, because "a rim £120" is a price;
  - look-alike letters of another alphabet.
- **Follow-ups in a row.** The subject is lost at the fourth, because only the last 3 questions are sent. With no car open, the person then reads "No matching source found for this question." and what to ask about, unless the words match a guide alone. With a car open, they see that car's facts without the old fault code.
- **A guide found by chance.** "Is that dangerous?" matches our guide about brake discs alone. After a question about a fault code, the code is there too (#488). After a question about a tyre, the guide about tyres is not, and the brake discs stay.
- **A wrong link to a fault code.** "Is this any good?" and "is this dangerous?" can be about the open car. When the AI links one of them to an old code by mistake, the code shows beside the facts of the car. The AI is told that a car is open, but nothing in our code stops this.
- **Five tools for each question.** Three check an open car, which leaves two. A follow-up about a fault code uses them for its own search and the code. So after "P0420 and a worn brake disc", "is that bad?" gives the code but not the guide about brake discs.
- **Subjects.** A word that is not on our short list of words such as "is" and "serious" counts as a subject. The question then gets what it gets alone. This is common in real words: of 28 follow-ups written as drivers ask, 21 lose their subject even when the AI links them right ([plan](2026-12-31-whole-conversations.md)).
- **A wrong link** can still give a question with no subject, such as "is that bad?", a passage about the wrong earlier question, when it finds nothing alone.
- **An AI that obeys an attack** can choose the wrong topic. The answer still has only our sentences, checked facts of this car and its warnings.

## Cost

Prices are in `AiPrice`: Haiku 5.5 takes $0.10 for a million tokens in, at $1.3158 for £1.

- A usual follow-up adds about 800 tokens in: about **£0.00006**, or 0.006p. This is an estimate, at 2.4 characters for a token, which is what a real bill showed ([how](2026-12-31-whole-conversations.md)). The first estimate used 4, and was too low. 1,000 follow-ups add about 6p.
- The most that it can add is below **£0.0004** (0.04p). A test measures this, and counts every byte as a token.
- The reply gets one more short id. How much longer the AI thinks is not measured, but its limit of 1,000 tokens out for each call stays.
- The £1 a day still holds. `MeteredChatClient` counts the whole text of each call before it is made, the earlier questions too.

## Tests

- `ConversationTests`: six conversations of 5 to 8 messages (`Data/conversations.json`) and a test for each rule. A stand-in plays the AI. One stand-in obeys the attack.
- `ChainTests`: every chat of up to 4 questions, each new or going on, with the car opened at each point. The subject is always the one that the chain started with.
- `WrongLinkTests`: every question in our sets, linked to every unlike one, with a car and without. The whole result and the facts to choose from must be the ones with no link, unless the question gave nothing alone. For #488 there is one more exception: when the question points back and matched only guides that are not about buyer rights, the linked fault code may be added, with the first guide, and nothing may be gone. The test names every question that either exception covers.
- `ToolBudgetTests`: every limit from 0 to 8. Each tool that runs has its receipt and its event, and none runs past the limit.
- `PlateCleaningTests`: about 2,800 ways to write a plate, and thousands of ordinary sentences that must stay as they are.
- `ChatMemoryApiTests`: the whole server, with a follow-up, a change of car, the limits and the daily limit.
- `earlier.test.ts` and `page.test.tsx`: what the page sends.
- `journeys/conversation.spec.ts`: one chat about two cars, against the real server. The AI is off there.

## Not in this change

- **The paid part of #283.** It is ready and not run ([plan](2026-12-31-whole-conversations.md)). The tests show what the AI is sent and what our code does with its choice. They do not show how well the real AI chooses.
- **"The case page lists saved runs" in #63.** That page is gone (#61).
- **A price for a repair.** Kerbscope has no source for one. A question about the cost opens the quote check for that car, as it does today.
