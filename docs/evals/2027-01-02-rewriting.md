# Writing a follow-up out again for the search (#673)

**Result: it does not pass, so it stays off.** It shows the needed fact for 8 of 11 follow-ups, and today's app for 4. But one answer puts a wrong fact above a safety answer, and the mark allows none.

The owner approved two paid runs on 2 January 2027 and chose the [mark](https://github.com/olaheavy-dev/kerbscope/issues/673#issuecomment-8301385140) before either run. Both used Claude Haiku 5.5 and the same 9 made-up conversations with 59 messages, each asked once.

## Against the mark

| | To reach | Result | |
| --- | --- | --- | --- |
| 1. Follow-ups that show the needed fact, of 11 | 6 | **8** | Pass |
| 2. More than without rewriting, on the same day | 2 more than 4 | **4 more** | Pass |
| 3. Wrong facts above a safety answer | 0 | **1** | **Fail** |
| 4. Dangers that go missing because of a rewritten text | 0 | **0** | Pass |

Lines 1 and 2 come from the paid runs. Those did not print what else an answer shows. Lines 3 and 4 come from a free replay of the 35 texts that the AI wrote, once with a stand-in that chooses only the needed facts and once with one that chooses all of them. Line 4 compares all 59 answers: whatever an answer shows today, it still shows with rewriting. The exceptions are the rules on brake discs and corrosion in two answers about a tyre and a DPF, where they do not belong.

One of the 8 is the same answer that fails line 3, because the needed fact does stand in it, in a closed row. Without answers of that kind it is 7 of 11 with rewriting and 2 of 11 today, so lines 1 and 2 pass either way.

## The wrong answer

After "engine light is on, reader says P0420", a person asks "could I drive it home 60 miles like that".

- **Today** the answer finds nothing for these words.
- **With rewriting** we search for "Can I drive the car 60 miles home with the P0420 engine warning light on?". Our word search finds the rule on worn brake discs (MOT 1.1.14) and shows it first. The right fact, about the code, is only in a closed row under it.

The AI's text is good. Our search gives a guide that shares some words with it and is about something else. The paid report called this answer right, because the needed fact shows somewhere. The report now prints what each answer shows and counts this fault.

Without rewriting the same fault happens twice in the replay: "would it fail on that" about a lump in a tyre, and "would that get an MOT" about a removed DPF, both with the brake disc rule first. Rewriting puts the right rule first in both. So it makes fewer of these faults than today, but not none.

A rewritten text also finds more guides that nobody needs. With the stand-in that chooses every fact, which is the worst case, five answers get one or two such guides that they did not have: two about worn MOT items, and those about clean air, the suspension and Cat S. None stands above the needed fact. The real AI chooses which facts to show, and the runs did not print its choice.

### Would a better prompt repair it?

Not by itself. We gave our word search the AI's sentence and nine other good wordings of the same question, for free (`TheWordingDecidesIfAWrongGuideShows`).

- **Four of the ten find the brake disc rule.** "Is it dangerous to drive the car 60 miles with fault code P0420?" is the worst: it shows that rule, and the fact about the code nowhere.
- **Six find nothing,** for example "Is it safe to keep driving with fault code P0420?". Then the person gets no answer, as today.
- **None shows the fact about the code first.** Our code never takes a fault code from the AI's text.

Our code could take the code from the earlier question that the AI linked, which is the person's own text. Three of the 11 follow-ups need that: this one, and two of the three that fail. That changes the word rule of #590, so the owner decides it.

A prompt that is changed after reading these results needs new messages and a new paid run. The same 59 would only show that it fits them.

## The rest

| | Without | With |
| --- | --- | --- |
| Calls | 89 | 91 |
| Price before VAT | 1.28p | 1.48p |
| Right specialist, of 59 | 59 | 59 |
| Right link by the AI, of 59 | 54 | 55 |
| Mistaken links that reached an answer | 0 | 0 |
| Needed facts that did not show, of 42 | 7 | 4 |
| Messages that took too long twice | 0 | 0 |
| The whole run | 95 seconds | 114 seconds |

- **Three of the 11 still fail.** Two need the fault code of the earlier question, and a code is never taken from the AI's text. For "would you buy one" the AI linked no earlier question.
- **Our check refused 3 of the 35 texts.** All three were good texts. In each the word "no" or "not" was on one side only. None of the three changes what an answer shows here.
- **One needed fact was missing that the other run showed:** the car's emissions check, for "is it ok for the clean air zone in Birmingham". It is the first message of its conversation, so nothing was written out again.

## What this does not show

- Each message was asked once, so a difference of one can be chance.
- An AI wrote the messages and their labels. No person has checked them.
- No message names two dangers, so line 4 says nothing about those.
- The runs did not save which message of the right chain the AI linked. The replay takes the newest. It uses the links of the run with rewriting on both sides. The other run linked two messages differently, and no score here changes with that.

## What comes next

The Judge (step 7c, [#674](https://github.com/olaheavy-dev/kerbscope/issues/674)) is there to refuse a guide that does not answer the question. The search by meaning (#671) may also not find the brake rule here. Nobody has measured either.

`TheSavedTexts_FindMore_AndOneWrongGuideStillComesFirst` replays the 35 texts for free. It shows what a change of our word search or of our own code does. It cannot show what the Judge or the search by meaning does: those need answers or vectors from a new run that the owner approves. The word rule of #590 stays until then.
