# Ways for the AI to choose our facts (#674)

**Result: one call to GPT-6 Luna that reads every guide goes on, and it stays off for visitors.** It missed one mark of the seven, the one for a danger. The search by meaning in front of it missed a needed guide for 2 of 63 messages, both about a danger, so it waits until there are more guides than fit in one call.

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

- **First a look at real replies,** on two of the older conversations (`make evals-look-paid`). It cost £0.0478 before VAT, and our code could use every reply. Then one run, £1.40 at most. Each way and model starts from the same first step and the same earlier questions, and has its own limit, so that the dearest model cannot spoil the others.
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

## What the owner chose

On 2 January 2027 the owner chose "All passages to Luna (Recommended)", over a wider search and over a run that could not pass. What follows, each in its own change:

1. The app gets OpenAI's client and this way, and the agent goes.
2. The first step stops sending questions to a specialist that looks up no guides.
3. New questions check the mark for a danger, also with all 20 guides, before visitors get it (#675). The Privacy words come first.

The search by meaning goes in front when the guides no longer fit in one call, such as with the whole MOT manual (#679).
