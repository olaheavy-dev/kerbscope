# Write a follow-up question out again for the search (#673)

Step 7b of [#653](https://github.com/olaheavy-dev/kerbscope/issues/653). **Switched off.** The paid run of 2 January 2027 [did not pass](../../evals/2027-01-02-rewriting.md), so it stays off.

## The problem

"Would it fail on that?" does not say what "that" is. Our search of the guides gets only those words, so it finds nothing, or a guide about something else.

**Query rewriting** means that an AI first writes the question out again with its subject. After "there's a lump in my tyre", the search gets "Would a tyre with a lump fail the MOT?".

## How it works

1. The first AI call already sorts the question and links it to an earlier one. With `AgentHarness__RewriteFollowUps=true`, the same call also returns `search`, one short sentence. So there is no extra call, but the reply is longer.
2. Our code checks that sentence, and then searches the guides for it in place of the typed words.
3. It only finds passages. A passage that it finds shows with **every** part, because only the person's own words may leave a part out. Otherwise, after "2 mm of tread and a lump", an AI that asks only about the tread would get an answer that sounds like an all clear.
4. Nothing else uses it. It is never shown, saved or logged, and it never looks up a car or a fault code. The AI that chooses the facts still gets the person's own words.

## When the question is searched as typed

- There is no earlier question, or the AI linked none.
- A topic button was pressed. The button skips the AI call, and a new call only for this costs money. This issue had to decide that.
- It is a letter. A letter prints its sources.
- The AI's text is empty, no text, or longer than 300 characters.
- The person said "no" or "not" in any of the questions that the page sent, and the AI's text does not. "No lump, just worn" must not become a search for a lump. Our code reads those questions in full, and the AI gets only the first 200 characters of each.
- The AI's text says "no" and the person never did.

Number plates are taken out of the sentence again, because an AI could put one together from two turns.

"About your earlier question" (#590) stays as it is. The paid run did not pass, so rewriting does not replace its word rule.

## What it can gain, measured for free

`AStandInThatRewrites_ShowsWhatRewritingCanGain` runs our 9 conversations with a stand-in that follows our labels and puts the linked question before the new one. That is no good sentence, so a real AI can do better, and it can do worse.

| 11 follow-ups that depend on the earlier question | The needed fact is shown |
| --- | --- |
| Today | 4 |
| With rewriting | 8 |

Three stay lost. Two need the fault code of the earlier question, and a code is never taken from the AI's text. One, "would you buy one", was linked to "is it safe", which does not name its subject either.

## Tests

| Criterion of #673 | Test |
| --- | --- |
| Off: the recordings are unchanged | `AiRecordingTests`, `SwitchedOff_TheAiIsNotAskedForIt_AndOneThatSendsItChangesNothing` |
| A denial stays a denial, also with a second subject in between | `ADenialStaysADenial`, `ADenialInAnyTurn_StaysADenial`, `ADenialIsSeen_HoweverItIsWritten` |
| A danger that the AI leaves out still shows | `ADangerThatTheAiLeavesOut_StillShows` |
| A plate goes out of the text again | `APlateInTheWrittenOutQuestion_IsTakenOutAgain`, `ThePlateOfTheOpenCar_IsTakenOutInAnyFormat` |
| It fails or cannot choose | `WhenTheAiCannotChoose_ThePersonIsAsked`, `ATextThatIsNoSentence_IsNotUsed` |
| A planted instruction | `AnInstructionInAnEarlierMessageCannotUseTheSearchTextToShowAnything` |
| It helps in more than 4 of the 11, and puts no wrong fact above a safety answer | **Not met.** 8 of 11, but one wrong guide stands above a safety answer ([result](../../evals/2027-01-02-rewriting.md)). `TheSavedTexts_FindMore_AndOneWrongGuideStillComesFirst` replays the AI's texts for free |

## Limits

- The check for "no" looks at words. An AI that keeps a "no" but moves it to another thing passes it.
- The same check also refuses good texts: after "no, a dealer sold it", after "is that expensive to get fixed", after an earlier "I had the brakes replaced", after "that's a fail isn't it" without a comma, and "with no MOT" for "my MOT ran out". The question is then searched as typed, as today. In the paid run it refused 3 of 35, all of them good texts, and no answer changed.
- Every part of a passage that was found shows, but a danger of another passage can be missing. After "2 mm of tread and a cracked brake disc", an AI that asks only about the tread finds the rule on tyres alone. The paid run had no such case, and few of its messages name two dangers.
- When the AI fails or cannot choose, the person is asked what the question is about, as today (#123). #673 says "searched as typed" there, but without a specialist nothing is searched.
- With the search by meaning on (#671), the text goes to OpenAI in place of the typed words, without plates. So it can carry words of an earlier question there. The Privacy words for OpenAI have to say that.
- A longer reply takes more time, and the choice has a limit of 4 seconds. In the paid run no message took too long twice.
