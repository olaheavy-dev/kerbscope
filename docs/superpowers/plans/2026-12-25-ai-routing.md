# AI routing plan (issue #116)

**Changed by #123 on 25 December 2026:** the word lists are deleted. When the AI cannot choose, the page asks "What do you need help with?" with four buttons, and `topic` sends the same question straight to that specialist. The parts below that name `KerbscopeAgentRouter`, word lists or a backup score describe the first version.

**Goal:** a question reaches the right specialist, however the driver words it. The AI chooses one of four ids. It writes nothing that users see.

## How it works

1. `SpecialistChooser` asks Claude Haiku 5.5 for one specialist id, using structured outputs, low effort and a 4 second limit.
2. `KerbscopeAgentRouter` (word lists) decides instead when the AI is off, slow, down, refuses or returns anything else.
3. Quote lines that the person entered always use the word lists, with no AI call.
4. The page sends completed purchase details with every typed question. They never change the AI's choice. In the word lists they decide only when the question names nothing else.
5. A message that the assistant will refuse (too long a conversation, or "send this email") costs no AI call.
6. Only the "Draft complaint letter" button makes a letter that quotes buyer rights law, and only with the purchase details. The page sends `dealerLetter: true`, which goes straight to the letter specialist with no AI call. A typed request gets a neutral draft with blanks, and the answer says to use the button. Kerbscope does not try to work out from typed words who a letter is for.
7. A private sale still gets the explanation and no letter (#53).

## What Anthropic receives

Two calls can run for one question. This car's registration number is hidden from both. Another plate, a name or a phone number that the person types is not hidden.

- **Choosing the specialist (new):** the question only, cut at 4,000 characters. It runs for typed questions and for the other fixed buttons, but not for the letter button, a question with quote lines or a request that will be refused. Before, letter requests and questions that stopped for missing details sent nothing.
- **Choosing the facts (as before):** the whole question, the checked facts and any source passages found. Those can include quote totals, and dates worked out from the purchase details.

## Cases and tests

| Case | Test |
|---|---|
| Each of the four ids is used | `TheAiChoosesTheSpecialist` |
| Error, slow reply, empty, broken or unknown answer | `TheWordListsDecideWhenTheAiCannot` |
| AI off, assistant off, or quote lines entered: no call | `TheAiIsNotAsked` |
| Purchase details do not change the choice | `PurchaseDetailsDoNotChangeTheChoice`, `Router_PurchaseDetailsDecideOnlyWhenNothingElseIsNamed` |
| A refused request costs nothing | `ARequestThatWillBeRefusedCostsNothing` |
| Refusal or cut-off reply from Anthropic | `ARefusedOrCutOffReplyUsesTheWordLists` |
| The log holds no question or reply | `TheLogNeverHoldsTheQuestionOrTheReply` |
| The letter button skips the choice | `TheLetterButtonGoesStraightToTheLetterSpecialist` |
| No law in a letter without details, or in a typed one | `ALetterWithoutPurchaseDetailsQuotesNoLaw`, `ATypedLetterQuotesNoLawEvenWithPurchaseDetails` |
| Plate hidden, long message cut | `ThePlateIsHiddenAndALongMessageIsCut` |
| The person cancels: the run stops | `CancellingStopsTheRun` |
| Haiku 5.5 gets no temperature | `SendsNoTemperatureUnlessAsked` |
| #72 and #86 wording, without the AI | `Router_HandlesLetterWords` |
| Backup score on both question sets | `Kerbscope.Evals` |
| Completed details go with any typed question, half-filled ones do not | `case-file.test.tsx` |

## Scores, 25 December 2026

One paid run of 165 calls, approved by the owner, cost about 0.8p (1.06 US cents). An AI wrote and labelled the 100 unseen questions, so real drivers will be harder.

| Way of choosing | Unseen 100 | First 65 |
|---|---|---|
| Word lists before this change | 44 | 36 |
| Word lists after this change, the backup | 55 | 63 |
| Haiku 5.5 | 100 | 65 |

One unseen question that the old lists got right now goes wrong in the backup, and 12 that were wrong are now right. An earlier version scored 66, but it wrote letters nobody asked for and asked for quote lines or dates when the person wanted facts about the car. The wider wording now runs only when the old lists find nothing. The lists were tuned on the first 65 and on messages from our own reviews, so their 63 of 65 means little. Do not tune them to the unseen set.

## The extra wait

The owner ran 20 calls on 2026-12-25, one after another, from their own computer. The fastest took 0.64 seconds, the middle one 0.72 and the slowest 1.11. All 20 gave a usable answer, and none came near the 4 second limit. The test called Claude Haiku 5.5 directly with the same settings, so it leaves out Kerbscope's own time. A hosted server may see different times.
