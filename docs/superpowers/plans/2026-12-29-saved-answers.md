# Saved answers (#353, #364)

Two small faults about answers that we keep. The first costs one more call to DVLA or DVSA. The second would save an answer that a signed-in person never saw. Sign-in does not exist yet, so nobody is affected today.

## The car cache removes only what it read (#353)

`TryGetDvla` and `TryGetMotProfile` read an old answer and then removed whatever stood under the plate. A new answer that another request saved in between was removed too. Every removal in `VehicleResponseCache.cs` now names the exact entry that was read, also when the cache clears old answers or is full.

| Criterion | Test |
| --- | --- |
| A new answer saved between the read and the removal stays, for DVLA and for DVSA | `ANewAnswerSavedWhileAnOldOneIsRemoved_Stays`. The test's clock saves the new answer at that moment, so no thread has to win a race |
| Old answers still go after 24 hours, and a full cache still removes the oldest | The cache tests that stood there before |

## A saved car holds what the person saw (#364)

**How each side decided before.** The page replaced an answer with the recall card when three things were true: its own reading of the words said "a question about recalls", the specialist was the one for the car's history, and the answer was not a refusal. The API knew nothing of this.

**Now there is one decision.** The page sends what only it knows, `isRecallQuestion`. The API adds the other two facts and answers with `showsRecallCard`. The page shows the card from that answer, and the API saves from it. The reading of the words stays only in `recalls.ts`.

**What is saved.** The question, with the words "Safety recalls" as the answer and the reason code `recall-card`. "Safety recalls" is the name that the product already uses. The card's own answer would need the car's records again, so the short note needs less code. When no car is open, the page asks which car it is and the person has no answer yet, so nothing is saved.

| Criterion | Test |
| --- | --- |
| After a recall question that the assistant reads first, the saved car holds the note and not the replaced answer, from both endpoints | `SavedAnswerTests.ARecallCard_IsSavedAsANote_NotAsTheAnswerItReplaced` |
| Other answers are saved as before: another question, a refusal | `SavedAnswerTests.OtherAnswers_AreSavedAsTheyWereShown` |
| The card also shows after the daily limit, because the car is open already. The note is saved then too | `SavedAnswerTests.ARecallCardAfterTheLimit_IsSavedAsANoteToo` |
| When the page shows a form (a quote, buyer rights) or asks which car it is, nothing is saved, because the person has no answer yet | `SavedAnswerTests.WithNoAnswerOnThePage_NothingIsSaved` |
| The page sends the fact and follows the API's decision | `page.test.tsx`: "shows the recall card when the assistant says that the question is about the car", "shows the answer when the API does not choose the recall card" |

Since #563 the `SavedAnswerTests` named above are in `SavedConversationTests`, and the last of them is `WithNoAnswerOnThePage_ThereIsNoSeal`.

**No new journey.** The journeys run with the AI off, so no question there is read by the assistant first. The recall journeys that exist must still pass.

**An older API** ignores the new field and sends no decision. The page then shows the assistant's answer, which is also what that API saves.

**An older page with a newer API,** for example a tab that stayed open during a release: the page shows the card, but does not send the new field, so the API saves the answer. Only signed-in people have saved cars, and sign-in is not open yet, so nobody is affected.
