# 0014. An AI writes the searches, and GPT-6 Luna chooses our facts

Date: 2027-01-02
Status: Accepted

Takes the place of the Judge, and of the Rewrite with a second search, in point 1 of [0011](0011-full-rag-on-agent-framework.md). The other points of 0011 stand.

## Context

Today's path searches with the person's words. In our test it answers 6 of 81 follow-ups, such as "is that safe?", with the fact that they need, and it loses a guide or a code that a question about a danger needs in 48 answers after a search.

Four ways were tested on the same held-back messages, with a mark that the owner approved before the first run ([report](../evals/2027-01-02-choosing-facts.md)):

- an agent of Microsoft Agent Framework that looks things up with two tools
- one call that reads every guide
- the search by meaning, and then one call that chooses among up to six guides
- the same, with an AI that writes the search questions first

Only the last one met every mark, in a run with OpenAI's GPT-6 Luna alone: 75 of 81 follow-ups, one wrong answer in 189, and no answer to a danger lost after a search.

## Decision

1. **One AI call writes 1 to 4 search questions.** The person's own words are searched for too, so a poor question from the AI does not hide what the words alone find.
2. **The search by meaning ([0013](0013-search-by-meaning.md)) finds up to six guides.** All the searches of a question share one call to OpenAI and one command to the database.
3. **One AI call chooses among them, the facts of the open car and the fault codes.** It returns ids only. Our code checks each id and writes every word. When the search found guides and the AI chose nothing, or its reply cannot be used, it gets the same words once more, and never a third time.
4. **Both calls go to GPT-6 Luna at low effort,** through the daily limit, with no hidden retry and with `store` off. Another model needs a run of the same test first.
5. **A failure never leaves a person without an answer.** When the AI writes no searches, the person's own words are searched. When the search by meaning fails, today's search for words finds the guides, which was not measured. When the AI cannot choose, today's path answers. Today's path is also what people get while `AgentHarness__ChooseWith` is `Steps`, which is the default.
6. **When the first step is unsure who should answer, our guides are searched before the person is asked for a topic.** So are they when it calls a later question of a chat off topic, and the person hears that we cannot help only when nothing is found (#715). A question that it takes for a letter gets its guide too, and the same letter as before.
7. The agent with tools and the call that reads every guide are removed.

The owner chose this on 2 January 2027: "Please use embeddings and improve the query or thinking effort or something", and "Send all packages does not make any sense". Told that the next step puts Luna in the app, switched off, and deletes the agent and the way that sends everything, the owner said: "Can we not do the three steps now".

## Consequences

- **OpenAI gets the question itself, and not only a text to search for.** It also gets the earlier questions, the facts of the open car and the guides, all without the number plate. The Privacy page must say so, in words that the owner approves, before this is on for visitors.
- A question makes three AI calls, where today there are two. A typed request for a letter, and a question that the first step is unsure about, go from one call to three, and OpenAI gets their words too. A second look adds one. In the last run, 95 of 100 answers took 7.0 seconds or less.
- OpenAI's package for the chat is the one that we already use for the embeddings.
- **What the test does not show** is in the report: the search had at most 9 guides to choose from, and the database was not part of it.
- **New questions about a danger missed the mark of 0 (#675):** 2 of 129 answers were lost, where today's path lost 111. Both showed the two MOT guides about the fault and not our advice on a garage's quote. With the danger labels of the first labeller it is 7 of 138: 5 more answers showed no guide, 3 of them because the first step calls the question off topic (#715). The owner accepted this on 2 January 2027, after seeing both figures: "Merge it, switched off (Recommended)". #715 is fixed, or accepted by the owner, before the switch.

## Alternatives considered

- **The agent with tools:** more calls and more parts, and it missed the mark.
- **Every guide to the AI:** it answered 66 to 69 of 81 follow-ups with OpenAI's models, and missed the mark for a danger. It also grows with each guide that we add.
- **Claude Haiku 5.5 for the choice:** in the third run it lost 12 answers to a danger and gave 5 wrong ones, where Luna had 3 and 1.
- **GPT-6.1 Terra for the choice:** ten times the price of Luna, and in the third run it lost as many answers to a danger. Neither model was run again after the last repair, when the AI got the whole guide.

## Sources

- The runs, their marks and their limits: [Ways for the AI to choose our facts](../evals/2027-01-02-choosing-facts.md)
- OpenAI prices: https://developers.openai.com/api/docs/pricing
- OpenAI, what is kept and for how long: https://developers.openai.com/api/docs/guides/your-data
- Issue [#674](https://github.com/olaheavy-dev/kerbscope/issues/674)
