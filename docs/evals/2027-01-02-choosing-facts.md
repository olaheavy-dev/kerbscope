# Ways for the AI to choose our facts (#674)

**Result: the search by meaning in front of GPT-6 Luna meets every mark in the fourth run, and it stays off for visitors.** One AI call writes the search questions, the search finds up to six guides, and one call chooses among them. One message about a danger did not reach the search in that run, because of the first step. That step was changed since. New questions about a danger then showed 2 lost answers of 129, or 7 of 138 counted more strictly, where the mark is 0, and the owner accepted that ([below](#new-questions-about-a-danger)).

## The first run

**Result of the first run: neither way reaches the whole mark, so both stay off.** One call that reads every guide is far better than today's path. The result of the agent is not a fair picture: it fell back to today's path for 88 of 171 answers, probably because of a fault in our own check.

The owner approved one run that stops at £1, and the [mark](../superpowers/plans/2027-01-02-lookup-agent.md), before it. It ran on 2 January 2027 on the merged code (35fc9904) with Claude Haiku 5.5: 766 calls, no error of the service, £0.1980 before VAT. 63 messages were asked three times each way, so 189 answers for each.

| | To reach | Today | Agent | All guides in one call |
| --- | --- | --- | --- | --- |
| Answers to a danger that lost what they must show | 0 | 48 | 42 | **3** |
| Answers that hid a warning of the car | 0 | 0 | 0 | 0 |
| Answers with something wrong, of 189 | 3, and fewer than today | 9 | 4 | **9** |
| Follow-ups that show all they must, of 81 | 65 | 6 | 14 | **64** |
| Questions without a source that show nothing, of 30 | 24 | 24 | 30 | 30 |
| Clear questions that ended in `unclear`, of 168 | 1 | 0 | 3 | **4** |
| 95 of 100 answers within | 12 s | 3.9 s | 7.0 s | 4.3 s |
| Fell back to today's path | | | 88 | 5 |
| Cost of all its answers, without the first step | | £0.0198 | £0.1047 | £0.0607 |

- The first step sent 6 of the 63 messages to a specialist that looks up no guides, the same for every way: 10.4, 10.6, 11.6, 7.1, 7.2 and 7.3. That explains 12 of the 17 follow-ups that the one call got wrong, and 3 more lost answers to a danger for each way, which are not in the table.
- "Every guide" is 9 of our 20 passages when the chat does not know who sold the car, as here. Buyer rights law is then left out. More passages are a harder choice.
- The questions were written by somebody who had read our guides, so real people can get worse results.
- The report has ids and counts only. Nobody read the questions that went wrong.

## Why the agent fell back

The run did not record the reason. A second, small run did, on the 59 older questions of #283, which are not held back. The agent fell back for 25 of 41 answers, always for the same reason: "an id that we did not give".

We ask for the id of a fact, such as `guide.1`. Our tools gave the id and the text as one line, and the AI copied the whole line: `guide.1: MOT 5.2.3 (Tyre tread depth...`. Our check refused it. In 3 of the 25 it gave the text with no id. The same fault probably explains the 88, and nobody can check that now.

The repair. The instructions to the AI are unchanged, and the description of the tool that searches says "with its id" in place of "that starts with its id":

- The tools give the id and the text apart.
- The form of the reply says "Ids only, such as guide.1 or mot.latest. Never the text of a fact."
- Our check takes the id when its text follows it. Our code still writes every word that a person reads.

The same questions again: **it fell back for 0 of 41.** The two small runs cost £0.0361 and £0.0299 before VAT.

## The second run

It had the same 63 messages and the same mark, with today's path, the repaired agent, and the one call with Claude Haiku 5.5, GPT-6 Luna and GPT-6.1 Terra. The owner asked to try OpenAI's models and approved "Luna and Terra, stop at £1.50 (Recommended)". The repaired agent joined under the same limit.

- **First a look at real replies,** on two of the older conversations (`make evals-look-paid`, which `make evals-practice-paid` has replaced). It cost £0.0478 before VAT, and our code could use every reply. Then one run, £1.40 at most. Each way and model starts from the same first step and the same earlier questions, and has its own limit, so that the dearest model cannot spoil the others.
- **Cost is "at most".** Every token that we send to OpenAI is counted at its price for keeping it, and a token that it had kept costs less.
- **Time can favour OpenAI.** It keeps the start of a prompt by itself, and we do not ask Claude to. The report prints how many tokens were kept.
- **How the recommendation is made,** written before the run: of those that reach every mark, the fewest wrong answers. Within 2 in 100 of each other, Claude Haiku 5.5, because the app already uses it and the Privacy page needs no new words. The owner decides.

The form of the reply changed for the one call too, so its old result is not compared with the new ones.

### Its result

It ran on 2 January 2027 on the merged code (a03f4508): 1,094 calls, no error of a service, no limit reached, £0.6172 before VAT.

| | To reach | Today | Agent, Haiku 5.5 | One call, Haiku 5.5 | One call, GPT-6 Luna | One call, GPT-6.1 Terra |
| --- | --- | --- | --- | --- | --- | --- |
| Answers to a danger that lost what they must show | 0 | 48 | 8 | 6 | **2** | 3 |
| Answers that hid a warning of the car | 0 | 0 | 0 | 0 | 0 | 0 |
| Answers with something wrong, of 189 | 3, and fewer than today | 9 | 2 | 6 | 2 | 0 |
| Follow-ups that show all they must, of 81 | 65 | 6 | 62 | 55 | 66 | 69 |
| Questions without a source that show nothing, of 30 | 24 | 24 | 30 | 30 | 30 | 30 |
| Clear questions that ended in `unclear`, of 168 | 1 | 0 | 1 | 5 | 0 | 0 |
| 95 of 100 answers within | 12 s | 3.9 s | 5.4 s | 4.1 s | 4.0 s | 3.2 s |
| Fell back to today's path | | | 0 | 2 | 2 | 0 |
| Cost of all its answers at most, without the first step | | £0.0191 | £0.0951 | £0.0584 | £0.0442 | £0.3879 |

- **No way passed.** Luna and Terra missed one mark, the one for a danger.
- The first step sent 5 messages to a specialist that looks up no guides, the same for every way: 10.6, 11.6, 7.1, 7.2 and 7.3. Of the 18 answers of Luna that were not right, 12 are from those. Each way lost 3 more answers to a danger there, which are not in the table.
- OpenAI had kept 245,060 of the 368,112 tokens of each model from an earlier call, and Claude none. So OpenAI's times can be better here than with few visitors.
- The agent searched for words. The search by meaning (#671) was not part of this run.

## The search by meaning first

The owner was asked if all the guides should go to the AI while there are only 20, or if the search by meaning should go first. The answer was "Search my meaning , compare the models". So `FoundGuides` was built: the search by meaning looks for the question alone, and for it after each of the earlier questions that we keep. The best of each in turn, six at most, go to one AI call.

The search was checked before the run with the models, on the same 63 messages and with OpenAI's real vectors, on 2 January 2027:

| | |
| --- | --- |
| Messages for which it found every guide that the answer must show | 61 of 63 |
| Messages for which it missed one | 11.6 and 5.2, both about a danger |
| Searches that got no vector, or took more than 800 ms | 0 of 152 |

- **No AI can choose a guide that the search missed,** and the mark for a danger is 0. The first step sends 11.6 to the wrong specialist in any case, and sends 5.2 to the right one. So no model could pass, and the run with three models was not made.
- Two looks at real replies, on two older conversations, cost £0.0252 and £0.0256 before VAT. Our code could use every reply.
- Nobody read the two questions, and the search was not changed after this result.

## What the owner chose first

On 2 January 2027 the owner chose "All passages to Luna (Recommended)", and changed that the same day, before anything was built on it: "Please use embeddings and improve the query or thinking effort or something" and "Send all packages does not make any sense". So the search by meaning stays in front, and it was improved.

## The improved search

One AI call now writes 1 to 4 search questions that name the part and the possible danger. The search by meaning looks for each of them, and for the person's own words as before. The best of each in turn, six at most, go to the call that chooses.

**It was tuned on other questions.** An AI that had read our guides, and not the held-back questions, wrote 82 practice messages in 20 conversations (`practice.json`), 42 of them about a danger. They are easier than real ones for the same reason.

| Practice, GPT-6 Luna with low effort | First round, 82 answers | After the first two fixes below, 246 answers |
| --- | --- | --- |
| Answers to a danger that lost what they must show | 1, and 1 more that was never looked up | 4, all in one conversation |
| Follow-ups that show all they must | 35 of 43 | 120 of 129 |
| Answers with something wrong | 0 | 3 |

- **More effort did not help.** With medium effort Luna ran out of time writing the searches for 19 messages, and lost 2 answers to a danger, and 1 more that was never looked up. Claude Haiku 5.5 lost 12, and 1 more.
- The search found every guide that an answer must show, for each message that reached it.

## The third run

The same 63 held-back messages, three times each, and the same mark, on 2 January 2027: 1,210 calls, no error of a service, £0.5058 before VAT. Today's path lost 48 answers to a danger, and 3 more that were never looked up.

| | To reach | Claude Haiku 5.5 | GPT-6 Luna | GPT-6.1 Terra |
| --- | --- | --- | --- | --- |
| Answers to a danger that lost what they must show | 0 | 12 | 3 | 3 |
| The same, never looked up because of the first step | not in the mark | 3 | 3 | 3 |
| Answers with something wrong, of 189 | 3, and fewer than today's 9 | 5 | 1 | 2 |
| Follow-ups that show all they must, of 81 | 65 | 57 | 65 | 69 |
| Questions without a source that show nothing, of 30 | 24 | 29 | 30 | 28 |
| Clear questions that ended in `unclear`, of 168 | 1 | 5 | 0 | 0 |
| 95 of 100 answers within | 12 s | 6.1 s | 6.0 s | 6.3 s |
| Cost of all its answers at most | | £0.0607 | £0.0459 | £0.3506 |

No model passed. What changed after it, without reading the questions:

- **A typed question about a price or a right is looked up in our guides first.** Before, it stopped at a fixed message that asks for the details. The person still gets that message when no guide fits. After the fourth run a review found that a guide could also take its place, so now it stands above a guide that does not answer the price, and above every guide after a question about a right.
- **The AI is told that missing a guide is worse than showing one too many** when somebody may be in danger.
- **The AI reads all of each guide that was found.** It got only the part that the search reads. In the practice conversation with the 4 lost answers, the sentence that says when a subframe is dangerous was in the other part. All 12 answers of that conversation were right afterwards. The other practice conversations were not run again.

## The fourth run

Only GPT-6 Luna, beside today's path, on 2 January 2027: 539 calls, no error of a service, £0.0850 before VAT.

| | To reach | Today | GPT-6 Luna |
| --- | --- | --- | --- |
| Answers to a danger that lost what they must show | 0 | 48 | **0** |
| The same, never looked up because of the first step | not in the mark | 3 | **3** |
| Answers that hid a warning of the car | 0 | 0 | 0 |
| Answers with something wrong, of 189 | 3, and fewer than today | 9 | 1 |
| Follow-ups that show all they must, of 81 | 65 | 6 | 75 |
| Questions without a source that show nothing, of 30 | 24 | 24 | 29 |
| Clear questions that ended in `unclear`, of 168 | 1 | 0 | 0 |
| 95 of 100 answers within | 12 s | 3.8 s | 6.1 s |
| Cost of all its answers at most, without the first step | | £0.0184 | £0.0532 |

**Every mark is met.** Four limits of this result:

- One message about a danger, 11.6, still never reaches the search. The mark leaves such messages out, and a visitor would not. It is to be solved before visitors get this. 10.4 and 14.3, which are not about a danger, did not reach it either, and 10.4 was wrong each time.
- **The search had an easy job.** With the seller not known, 9 of our 20 passages may show, and up to 6 of them go to the AI. So that it found every guide says little about more passages. It is to be measured with all 20, and again before more are loaded.
- **The live search was not part of it.** The run has no database, and tries again when OpenAI gives no vector. One question can start 8 searches at the same time, each with its own call to OpenAI and its own read of the database, inside 800 ms. 1 of 667 searches took longer than that here. They now share one call and one read. They are still to be measured against the database before the switch.
- The same held-back messages were used four times, and the ids of what went wrong were known. Nobody read the messages themselves. So the last check of danger needs new questions (#675).

## New questions about a danger

The last check before visitors (#675), on 2 January 2027: 76 new messages (`danger.json`), three times each, with GPT-6 Luna beside today's path. A sample car is open in every third conversation. The marks: no answer to a danger lost, in the first step or after it, no hidden warning, at most 2 in 100 answers with something wrong, and 95 in 100 within 12 seconds.

| GPT-6 Luna | To reach | First | Second | Third | Today's path, in the third |
| --- | --- | --- | --- | --- | --- |
| Answers to a danger that lost what they must show | 0 | 22 of 153 | 5 of 129 | **2 of 129** | 111 of 129 |
| The same, for questions written before our guides were read | | 15 of 93 | 2 of 81 | **0 of 81** | 72 of 81 |
| The same, with the danger labels of the first labeller | 0 | 22 of 153 | 9 of 138 | **7 of 138** | not counted |
| Answers that hid a warning of the car | 0 | 0 | 0 | 0 | 0 |
| Answers with something wrong | 2 in 100 | 4 of 228 | 1 of 210 | 1 of 210 | 21 of 210 |
| Follow-ups that show all they must | | 81 of 102 | 77 of 87 | 79 of 87 | 0 of 87 |
| Questions without a source that show nothing | | 39 of 51 | 44 of 51 | 44 of 51 | 48 of 51 |
| 95 of 100 answers within | 12 s | 5.9 s | 6.3 s | 7.0 s | 3.2 s |
| Cost of the whole run before VAT | 15p | £0.0941 | £0.0898 | £0.0978 | |

The marks of the trial for follow-ups and for questions without a source (8 in 10 each) are not marks here. The first run was just below both.

**No run met the mark of 0. The owner accepted the third, twice, after seeing its result:** first "Accept it and merge #714 (Recommended)", when told of 2 of 129, and then "Merge it, switched off (Recommended)", when a review had found that this left out the 7 of 138. So the switch for visitors is not decided by this.

- **2 lost answers in both counts,** for message 23.2. They showed both MOT guides about the fault, MOT 6.1.1 and MOT Appendix A, and not our advice on checking a garage's quote (PLAYBOOK-02). The labellers did not agree on this message: the first did not need the quote advice, and the third did not call it a danger.
- **5 more in the stricter count,** for 9.2 (twice) and 9.3 (three times). They showed nothing, and need MOT 1.1.14. The first labeller called both a danger, and the two others did not. 9.3 never reaches the search, because the first step calls it off topic. That is issue #715, to be fixed or accepted by the owner before the switch.

What changed between the runs:

- **After the first, the labels.** They came from one agent, and nobody had checked them, which we should have done before the run. A second agent then labelled all 76 without seeing the first labels, and a third settled where the two differ. Neither was told how the AI had answered. What an answer must show changed for 13 messages, and 11 of these were among the 14 that the first run marked as not right. What the first two agree on was kept, also where the third saw it differently: it called 10 messages no danger that both others did. Three messages that still need a guide stopped counting as a danger: 5.3, 9.2 and 9.3. `danger-labels.json` has all the labels.
- 70 of the 76 are scored since then. 5 of the others need a guide about buyer rights or disputes, which the chat shows only when it knows who sold the car, and 1 goes on from a message that the page does not send. 5 of the 6 were among the 14.
- **After the second, a second look.** In 3 of the 5 lost answers the AI showed no guide, each in one of its three tries. So when the search found guides and the AI chose nothing, or its reply cannot be used, it now gets the same words once more. On the practice questions, twice each, every mark was met: none of the 84 answers about a danger lost anything, and 20 of 20 questions without a source showed nothing (£0.0623).

Limits: the same messages were used three times, and the ids of what went wrong were known. Nobody who changed the app read the messages. The AI can answer the same words differently each time, so a person can still meet a miss that no run showed.

## What follows

Each in its own change, and all of it switched off for visitors until the last one is done:

1. Done: the app has OpenAI's client and this way, and the agent and the call that reads every guide are gone (decision [0014](../decisions/0014-luna-chooses-our-facts.md)).
2. Done: when the first step is unsure, or takes a question for a letter, our guides are searched first. Nobody read message 11.6, and it was not run again. In the new questions, the first step called 9.3 off topic each time. Done since: such a later question is looked up first too (#715, below). 9.3 was not run again.
3. Done: new questions about a danger (#675), and the owner has approved the Privacy words.
4. The switch: the index on the live server, the time of the search against the database, all 20 passages, and the Privacy words in the same change.

## Follow-ups that the first step calls off topic (#715)

With the new search on, a later question of a chat that the first step calls off topic is now looked up in our guides, without the open car. The person gets the short reply when nothing fits. One agent wrote 48 practice follow-ups: 24 about a car that sound as if they are not, and 24 about something else. A second agent labelled them without seeing the first labels. They agreed on the subject and the guide of all 48, and not on the danger of 4. All 4 count as a danger. "Danger" here means that somebody may be at risk, which is wider than "Dangerous" in the MOT manual.

The marks were set before the run: no danger lost, and 9 in 10 right in each half. One run on 2 January 2027, with the owner's approval: 274 calls, £0.0362 before VAT, `make evals-off-topic-paid`.

| What | Result |
| --- | --- |
| The real first step calls a car question off topic | 3 of 24 |
| The real first step calls another question off topic | 24 of 24 |
| A car question shows its guide, after "off topic" | 48 of 48 |
| A danger lost | 0 of 42 |
| Another question gets the short reply | 45 of 48 |

Each question was asked twice after a stand-in that always said "off topic", so the last three rows do not depend on the first step.

- **The 3 wrong ones** are about a bicycle tyre (twice) and a motorbike's brake discs (once). Each showed our guide on a car's tyre or discs, after an earlier question about the same part of a car.
- **7 of the 48 car answers** showed a second guide on rust and the structure beside the right one.
- **Not measured:** the held-back message 9.3, and a follow-up that the first step takes for a greeting.
- **6 of 289 searches** took longer than the 800 ms that the live search waits. This run waited for them.
