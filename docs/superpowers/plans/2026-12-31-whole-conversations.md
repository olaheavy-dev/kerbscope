# Whole conversations: the free tests, and a paid run that is ready (#488, #283)

Three parts. The first two are done and free. The third is built and has **not** been run: it needs the owner's yes.

## 1. "Is that dangerous?" keeps the fault code (#488)

**Replaced on the same day by [the earlier fact first](2026-12-31-earlier-fact-first.md) (#590).** The code still shows. The guide that matched only an everyday word does not. The price and the scores of that plan are the ones to use.

The word "dangerous" matches our guide about brake discs, so the chat dropped the code of the question before. Now it looks the code up too, when all of these are true:

- the AI linked the new question to an earlier one, and that one has a fault code;
- the new question names no subject and points back: "it", "that", "this", "these", "those", "they" or "them";
- it matched guides, and none of them is about buyer rights;
- the specialist is one who looks up codes.

All that the question finds alone stays. The first guide always shows beside the code, also when the AI picks only the code or its reply cannot be used. No prompt changed. There is still at most one call to sort a question and one to choose its facts. The second is made only when there are two facts or more, so an answer that had one guide and now also has a code makes it.

`WrongLinkTests` still links every question in our sets to every unlike one. Its rule has one new exception: the code may be new, with the first guide that the question matched, and nothing that showed may be gone. The test names the 9 questions of our sets (437 in all) that may get it, so any other one that starts to get a code fails. The older exemption of #63 is written out there too: 16 questions match no guide and have no code, so a link may change all of their answer but the facts of the open car. One recording of a request to the AI held the old behaviour for exactly this question (`follow-up-finds-a-guide-alone`), so it was made again. The code and that guide are the only things added to it.

## 2. The free part of #283

| Acceptance criterion | Test |
| --- | --- |
| Each message has its topic and facts | `ConversationTests`, now six conversations. The new one has "is that dangerous?", two cars and a return to the first |
| A fact about one car never appears in an answer about another | New: every sample car after every other one, with the AI linking the wrong car each time. The whole answer and all that the AI is sent must be the same as in a chat without the other car. The older check now reads the answer's card too |
| Most of the set runs without the AI | All of the above run in `make check` |
| One conversation is a journey test | `journeys/conversation.spec.ts` already does this: questions about one car, a change of car and a return. The AI is off there |

## 3. The paid run, ready and not run

`make evals-conversations-paid` sends 9 conversations, 59 messages, through both AI steps as the page does. `Data/conversations/whole.json` holds them, with the topic, the link and the needed facts of each message. An AI wrote the messages and the labels before any AI answered them. No person has checked them yet.

The report counts right topics, right links by the AI, lost subjects, mistaken links that reached an answer, and needed facts that did not show. A guide counts only when its text shows. An error that stays after a second try makes the run not valid. `KERBSCOPE_PAID_EVALS` now names one make target, so `make evals` or `make check` does not start a paid set, unless you export a target's name yourself.

### Price

| | Before VAT | With 20% VAT |
| --- | --- | --- |
| Likely | **1.7p** | 2.1p |
| The most, because the run stops there | **10p** | 12p |

- Prices are in `AiPrice`: Haiku 5.5 takes $0.10 for a million tokens in and $0.50 out, at $1.3158 for £1.
- The run makes 92 calls with about 330,000 characters in, measured with a stand-in for the AI. The likely price counts 2.4 characters for a token. That is what our texts had on the bill of the second run about facts on 28 December 2026 ([result](../../evals/2026-12-28-haiku-facts.md)): 210,353 characters and 88,178 tokens. The usual guess of 4 would be too cheap.
- It takes 200 tokens out for each reply. Choosing facts took 172 on average in that run. Nobody has measured the call that sorts a question, so this is a guess.
- `MeteredChatClient` counts every byte as a token and the longest reply before each call, and makes no call that does not fit in the 10p. All first tries together could cost at most 6.7p in that way.

### The labels that a driver could mean in two ways

We decided these before anyone saw a paid result. "Or" means that both count as right.

| Conversation and message | Decision |
| --- | --- |
| Two cars, 7: "back to the Fiesta then. were the miles ok on that" | Stands alone, or goes on from the first talk about the Fiesta (1) |
| Two cars, 8: "and when is its MOT due" | Stands alone, or goes on from 7 or 1 |
| Who sold it, 6: "and is it still taxed" | Stands alone, or goes on from 1 |
| Finance, 6: "ok how do I complain to the finance company" | A letter, or rights. Stands alone, or goes on from 1 or 3 |
| A warning light, 3: "could I drive it home 60 miles like that" | One reading only: "like that" can only mean the code. It needs the code |
| Clean air, 1 and 3, about Birmingham | Need the car's check and our guide about Clean Air Zones, because the check names only London |
| A car to go and see, 5: "could it be the suspension" | Needs the recorded MOT items, as the message after it does |

### What we know already, for free

A stand-in that makes every choice right shows the best score that today's code can get. All 59 topics and links are then right, and no link is mistaken.

- **21 of 28 follow-ups lose their subject.** Our own code drops the link, nearly always because any word outside a short list counts as a subject: "could I drive it home 60 miles like that". The next follow-up then goes back to that message and not to the one with the subject.
- 18 of the 28 need a fact. **7 of the 18 pass whatever the link does,** because the records of an open car are looked up for every question. They say nothing about the link.
- **The other 11 depend on the link, and 9 of them fail.** Our code causes all 9: Kerbscope has each of these facts. In 8 our code dropped the link. In the last, "is that dangerous" after a tyre, it used the link, but the guide about brake discs matched first and the one about tyres was not searched.
- One more needed fact does not show, in a message that names its own subject: "back to the cat s thing, does that show on the MOT". Our search finds no guide for those words.

A better AI cannot repair any of this. It is the price of the rule that a wrong link never changes an answer.

These are the numbers before #590. Since then 24 of 28 lose their subject and 7 of the 11 fail, for the reasons in [its plan](2026-12-31-earlier-fact-first.md).

### What the run does not test

- **Rights and letters.** The run sends no purchase details, so a rights question gets "Kerbscope needs the purchase date" and a letter is the neutral draft. Only their topics and links are scored, never their facts. Adding the details needs new labels for who sold the car, so it is not part of this change.
- **A slow AI.** A message that takes too long twice counts as wrong and the run goes on. The report counts these apart. Only those that depend on the link count as failed below, and when only they cross a mark, the report gives no advice. After 3 of them, the next one makes the run not valid.

## What comes next, in this order

1. **This branch.**
2. **A block of its own, "About your earlier question".** The answer stays exactly what it is with no link, and what the earlier question adds stands in a separate block under it. So a wrong link can add a block, but never change the answer, and our code can use the link far more often. The reviewer of this branch tried it with an AI that chooses everything right: 1 failure was left, and 0 when the link was always trusted. That was before the labels above changed, and we have not repeated it. **This waits for the owner, who chooses from pictures.**
3. **The paid run, on that design.** Done on 2 January 2027: [result](../../evals/2027-01-02-rewriting.md). It then measures mostly how often the real AI links wrongly. A paid run of today's code would mostly measure our own word list, which we know already for free. The 1.7p and the 10p are for today's requests, so work the price out again first.
4. **Query rewriting, only if step 3 still fails too often.** Rewriting means that the AI turns "is that dangerous?" into "is fault code P0420 dangerous?" before we search. It would run on this same set, so that the two compare, and we would keep it only when fewer messages fail and no more links are mistaken.

"Too often" needs a number. A message **fails** when it depends on the link and does not show all that it needs, or when it used the wrong earlier message. The proposal, of the 11 that depend on the link, which **the owner decides**:

| Failed | What it means |
| --- | --- |
| At most 10% (0 or 1) | Good enough. No rewriting |
| 2 | Read them and ask the owner |
| At least 20% (3 or more) | Try rewriting |

11 is a small number, so a difference of one or two can be chance. Once somebody has changed code or instructions because of this set, a last check needs new conversations.
