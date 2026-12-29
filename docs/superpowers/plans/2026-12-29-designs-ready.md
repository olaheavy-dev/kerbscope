# Make the finance, guide and sign-in designs ready to build (#420)

**Goal:** a builder can copy the three designs that are not built yet, and get the right colours, figures and facts.

**Not in this plan:** new layouts, and any page of the site. The owner confirmed the finance and guide layouts on 29 December 2026. They approved the changed legal, money and safety words later that day.

## What changes

1. **Colour.** Direction A of finance, guides and sign-in gets the royal blue of `frontend/src/styles/tokens.css`, a royal blue logo, and two recoloured sign-in illustrations. Green only means "checked and good". Mock-ups of built pages and every direction B stay green as history, and `DESIGN_DIRECTION.md` and their notes say so.
2. **Finance.** The total counts the dealer contribution and the fee. The halfway point follows sections 99, 100 and 189 of the Consumer Credit Act 1974. The person can compare our sum with the printed total. The answer changes on the button, and there is a waiting state.
3. **Guide.** Each sentence follows the MOT inspection manual or GOV.UK, with a link to the exact section. The page asks for the person's own number plate.
4. **Seed file.** The brake disc passage in `dvsa-mot-defects.md` says only what section 1.1.14 of the manual says.
5. **Old plates.** `2026-12-29-fix-old-design-plates.md` describes the old number plates and does not print them.

## Acceptance criteria and their tests

| Criterion | Test |
| --- | --- |
| No old green in a design that is not built yet | `frontend/src/styles/designColours.test.ts`, seen failing on the old colours first |
| A new design folder cannot escape the check | The same file: a folder is checked unless it is on the history list |
| The brake disc passage has no claim beyond the manual | `Section1114SaysOnlyWhatTheManualSaysAboutBrakeDiscs`, seen failing first |
| Finance figures are right | The mock-up's calculation compared with a second, separate one, for 200,000 made-up agreements. The worked examples are in the finance `NOTES.md`, for the tests of #156 and #157 |
| Every state fits at 360, 768 and 1440 px, light and dark | Playwright: no sideways scroll, no broken picture, no target under 44 px, no axe violation |
| No empty, waiting or error state is missing | Finance: empty, half filled, waiting, wrong figures, error. Guides: a list of one |
