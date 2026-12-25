# AI routing plan (issue #116)

**Goal:** a question reaches the right specialist, however the driver words it. The AI chooses one of four ids. It writes nothing that users see.

## How it works

1. `SpecialistChooser` asks Claude Haiku 5.5 for one specialist id, using structured outputs, low effort and a 4 second limit.
2. `KerbsideAgentRouter` (word lists) decides instead when the AI is off, slow, down, refuses or returns anything else.
3. Quote lines that the person entered always use the word lists, with no AI call.
4. With purchase details, only the rights or letter specialist can answer. Any other choice becomes rights.
5. The registration number is hidden, and only the first 4,000 characters are sent.

## Cases and tests

| Case | Test |
|---|---|
| Each of the four ids is used | `TheAiChoosesTheSpecialist` |
| Error, slow reply, empty, broken or unknown answer | `TheWordListsDecideWhenTheAiCannot` |
| AI off, assistant off, or quote lines entered: no call | `TheAiIsNotAsked` |
| Purchase details limit the choice | `PurchaseDetailsAllowOnlyRightsOrALetter` |
| Plate hidden, long message cut | `ThePlateIsHiddenAndALongMessageIsCut` |
| The person cancels: the run stops | `CancellingStopsTheRun` |
| Haiku 5.5 gets no temperature | `SendsNoTemperatureUnlessAsked` |
| #72 and #86 wording, without the AI | `Router_HandlesLetterWords` |
| Backup score on both question sets | `Kerbside.Evals` |
| Purchase dates go with the wider rights and letter wording | `consumerRightsIntent.test.ts` |

## Scores, 25 December 2026

One paid run of 165 calls, approved by the owner, cost about 1.06 US cents. An AI wrote and labelled the 100 unseen questions, so real drivers will be harder.

| Way of choosing | Unseen 100 | First 65 |
|---|---|---|
| Word lists before this change | 44 | 36 |
| Word lists after this change, the backup | 66 | 65 |
| Haiku 5.5 | 100 | 65 |

Three unseen questions that the old lists got right now go wrong in the backup, and 25 that were wrong are now right. The lists were tuned on the first 65 only, so their 65 of 65 means little. Do not tune them to the unseen set.
