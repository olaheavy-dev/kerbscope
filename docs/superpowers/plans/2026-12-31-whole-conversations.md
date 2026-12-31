# Whole conversations: the free tests, and a paid run that is ready (#488, #283)

Three parts. The first two are done and free. The third is built and has **not** been run: it needs the owner's yes.

## 1. "Is that dangerous?" keeps the fault code (#488)

The word "dangerous" matches our guide about brake discs, so the chat dropped the code of the question before. Now it looks the code up too, when all of these are true:

- the AI linked the new question to an earlier one, and that one has a fault code;
- the new question names no subject and points back: "it", "that", "this", "these", "those", "they" or "them";
- it matched guides, and none of them is about buyer rights;
- the specialist is one who looks up codes.

All that the question finds alone stays. No prompt changed. There is still at most one call to sort a question and one to choose its facts. The second is made only when there are two facts or more, so an answer that had one guide and now also has a code makes it.

`WrongLinkTests` still links every question in our sets to every unlike one. Its rule has one new exception, which the test works out by itself: only the lookup of that code may be new, and nothing may be gone. One recording of a request to the AI held the old behaviour for exactly this question (`follow-up-finds-a-guide-alone`), so it was made again. The code is the only thing added to it.

## 2. The free part of #283

| Acceptance criterion | Test |
| --- | --- |
| Each message has its topic and facts | `ConversationTests`, now six conversations. The new one has "is that dangerous?", two cars and a return to the first |
| A fact about one car never appears in an answer about another | New: every sample car after every other one, with the AI linking the wrong car each time. The whole answer and all that the AI is sent must be the same as in a chat without the other car. The older check now reads the answer's card too |
| Most of the set runs without the AI | All of the above run in `make check` |
| One conversation is a journey test | `journeys/conversation.spec.ts` already does this: questions about one car, a change of car and a return. The AI is off there |

## 3. The paid run, ready and not run

`make evals-conversations-paid` sends 9 conversations, 59 messages, through both AI steps as the page does. `Data/conversations/whole.json` holds them, with the topic, the link and the needed facts of each message. An AI wrote the messages and the labels before any AI answered them. No person has checked them yet.

The report counts right topics, right links by the AI, lost subjects, mistaken links that reached an answer, and needed facts that did not show. One failed call makes the run not valid. A message is asked at most twice.

### Price

| | Before VAT | With 20% VAT |
| --- | --- | --- |
| Likely | **1.7p** | 2.1p |
| The most, because the run stops there | **10p** | 12p |

- Prices are in `AiPrice`: Haiku 5.5 takes $0.10 for a million tokens in and $0.50 out, at $1.3158 for £1.
- The run makes 92 calls with about 330,000 characters in, measured with a stand-in for the AI. The likely price counts 2.4 characters for a token. That is what our texts had on the bill of the second run about facts on 28 December 2026 ([result](../../evals/2026-12-28-haiku-facts.md)): 210,353 characters and 88,178 tokens. The usual guess of 4 would be too cheap.
- It takes 200 tokens out for each reply. Choosing facts took 172 on average in that run. Nobody has measured the call that sorts a question, so this is a guess.
- `MeteredChatClient` counts every byte as a token and the longest reply before each call, and makes no call that does not fit in the 10p. All first tries together could cost at most 6.7p in that way.

### What we know already, for free

A stand-in that makes every choice right shows the best score that today's code can get:

- All 59 topics and links are right, and no link is mistaken.
- **21 of 28 follow-ups still lose their subject.** Our own code drops the link, nearly always because any word outside a short list counts as a subject: "could I drive it home 60 miles like that". The next follow-up then goes back to that message and not to the one with the subject.
- For most of those Kerbscope has no fact to add, or the car's own facts show anyway. **8 of the 17 follow-ups that need a fact do not show it.**

A better AI cannot repair that. It is the price of the rule that a wrong link never changes an answer.

## How the result decides about rewriting

**Query rewriting** means that the AI turns "is that dangerous?" into "is fault code P0420 dangerous?" before we search. A follow-up **fails** when it needs a fact that does not show, or when it used the wrong earlier message. The proposal, of the 17 follow-ups that need a fact:

| Failed | What it means |
| --- | --- |
| At most 10% (0 or 1) | Today's link is good enough. No rewriting |
| 2 or 3 | In between. Read them and ask the owner |
| At least 20% (4 or more) | Try rewriting |

These marks are a proposal, and **the owner decides**. We first wanted to count every lost subject. After the free result we count only those that cost the person a fact, which is milder for today's link. Even so, the free result is 8, so today's link cannot reach "good enough" on this set, whatever the AI does.

So the paid run does not have to tell us whether to try. It tells us two other things: how often the real AI finds the right earlier question, and the score that rewriting has to beat. If the AI links fewer than 25 of the 28 follow-ups right, rewriting would start from the same mistakes, so the instructions come first.

A trial of rewriting runs on this same set, with the same limit and report. We would keep it only when at least 3 fewer follow-ups fail, no more links are mistaken, no more topics are wrong, and `WrongLinkTests` or an equal check still holds. A cheaper thing to try first, with no AI, is a longer list of words that name no subject. Once somebody has changed code or instructions because of this set, a last check needs new conversations.

One run with 17 such follow-ups is small. A difference of one or two can be chance.
