# Two source notes that say only what GOV.UK says (#605, #606)

The owner approved both texts on 31 December 2026: "Use the new words (Recommended)".

## Clean Air Zones (#605)

- The note listed Sheffield as a zone with rules for private cars. [GOV.UK](https://www.gov.uk/guidance/driving-in-a-clean-air-zone) lists it as class C, which has no private cars. Only Birmingham and Bristol are class D.
- The first sentence becomes the approved text. The Scottish checker is now at https://vehicleemissionscheck.service.gov.scot/, where the old link already led. The rest stays.
- `docs/architecture/RAG_CORPUS.md` had the same list and is corrected.

## Insurance write-offs (#606)

- The note said that marks "remain permanently" and "reduce resale value", and that the "repair cost exceeded market value". [GOV.UK](https://www.gov.uk/scrapped-and-written-off-vehicles/insurance-writeoffs) says none of these.
- The sentences on categories S and N become the approved text. Categories A and B stay as they are.

## Tests

- `RagPipelineTests.cs` has one test for each note. Each fails on the old text.
- `make evals` must not find less, and every question in the test sets is compared before and after.

## What changes in search

The scored set is the same: 37 of 49. Of 478 questions in the test sets, 13 have other results in the first two. Most gain or move the zone note. One is worse, and nothing scores it:

- "advert says cat s, what is that" had the write-off note first, and now has it second, after the note on brake discs. The approved words do not contain "Cat S". With the AI switched off, the chat shows only the first note.
- "Does Sheffield charge my car?" (not in a test set) finds no note now, because the approved words do not name Sheffield.
