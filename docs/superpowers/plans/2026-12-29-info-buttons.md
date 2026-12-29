# Info buttons and shorter cards (#374)

**Goal:** a short explanation sits behind one small button, so that it does not fill the card. The recalls, rights, quote, compare and similar cars windows lose their repeats.

**Starts from:** step 1, [say each thing once](2026-12-29-say-it-once.md) (#373). The owner approved the mock-ups on 29 December 2026: "Approve (Recommended)", and "Short line plus button (Recommended)" for dealers.

**Rules that stay:** no legal sentence, warning or source of a fact changes. These never go behind the button: the answer, a safety warning, a limit of a private sale, "not checked", a price, a source with its date, "Sample data, not a real car", or what a person needs to fill in a field. A card has at most two buttons.

## The button

`InfoButton` is the browser's own [popover](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API), with no new package.

- **`popover="auto"`, not `"hint"`.** Safari has "auto" from version 17, and "hint" only from 27.3 ([MDN data](https://github.com/mdn/browser-compat-data/blob/main/html/global_attributes.json)).
- **Our code gives the text its place.** Safari has CSS anchors only from 26 ([MDN data](https://github.com/mdn/browser-compat-data/blob/main/css/properties/anchor-name.json)), so an older iPhone would show the text in the wrong place.
- **It opens above or under the words that it explains,** which the nearest `data-explained` element holds. With very large letters it scrolls in its own box.
- **The browser closes it** with Escape or a press outside, and leaves the window open.
- **Without the popover, the text opens in the page.** Next.js 16 [runs from Safari 16.4](https://nextjs.org/docs/app/getting-started/installation#system-requirements), and Safari has the popover from version 17. In such a browser the same button opens and closes the text under its line, closed at first, with the same names for a screen reader. Escape closes it, and there our code takes the key. A mouse that passes and a press elsewhere do nothing, because the page would move.
- **A screen reader** gets the text as the button's description, without a press.

## What changes

1. **Recalls card.** Only recalls that say "do not drive" show on the card, all of them, with the whole fault text. The others are in "View details". "How we match recalls" is the first info button.
2. **Rights window, before an answer.** "Anyone who sells cars as a business." stays under "A dealer", and "About dealers" is the second info button. The three time limits start closed.
3. **Compare window.** A question for both sellers stands once, under "Ask both sellers".
4. **Garage quote window.** The date of the last MOT stands once, above the lines. When the items come from tests on two days, each keeps its own date.
5. **Similar cars window.** "How we count" is a closed row. The source and its year stay in view.
6. **Report card.** Nothing more to take out: #373 did it.

## Acceptance criteria and their tests

| Criterion | Test |
| --- | --- |
| One component, 44 px, named for what it explains, opens with hover, tap, Enter and Space, and a press keeps it open | `InfoButton.test.tsx`, `e2e/info-button.spec.ts` |
| Escape, a second press and a press outside close it, and Escape leaves the window open, in Chromium and WebKit | `e2e/info-button.spec.ts`, also in `playwright.safari.config.ts` |
| WCAG 2.2, 1.4.13, and axe | `e2e/info-button.spec.ts`: the mouse moves slowly onto the text; axe closed and open, light and dark |
| It stays on the screen and never covers its words, at 320 and 360 px, with 200% text; reduced motion; forced colours | `e2e/info-button.spec.ts` |
| Recalls card | `infoButtons.test.tsx`: 4 answers from DVSA by 10 lists of recalls; `journeys/info-buttons.spec.ts`: every sample car |
| Rights window, before an answer | `infoButtons.test.tsx`, `RightsTool.test.tsx`, `journeys/info-buttons.spec.ts` |
| Smaller repeats | `infoButtons.test.tsx` (compare: 20 pairs; similar cars), `QuoteTool.test.tsx` |
| Never behind the button, and at most two on a card | `infoButtons.test.tsx`: it also holds the name of every info button, so a new one fails until somebody weighs it |
| A visitor opens an explanation | `journeys/info-buttons.spec.ts` |
| A browser without the popover | `InfoButton.test.tsx`, `RightsTool.test.tsx` (check your rights), `page.test.tsx` (start again), `e2e/info-button.spec.ts` |
| Pictures | Reference pictures of the recalls card, the compare window and the similar cars window |

## Words before and after

Counted in Chromium at 390 px, on the sample cars: only words that a person can see. A closed row counts its title.

| Place | Before | After |
| --- | --- | --- |
| Recalls card, MK15 CLI (6 recalls) | 229 | 165 |
| Recalls card, YP17 KRI | 206 | 107 |
| Recalls card, LB20 EVI | 254 | 106 |
| Recalls card, WN16 VDI | 64 | 64 |
| Recalls window, MK15 CLI | 521 | 506 |
| Rights window, before an answer | 328 | 239 |
| Similar cars window | 259 | 166 |
| Compare window | 530 | 513 |
| Quote window, after a check | 430 | 424 |
| Report window | 306 | 306 |

The mock-up of the recalls card for MK15 CLI had 166 words. The words of a recall that says "do not drive" are DVSA's, and they stay.

With its text open, "How we match recalls" adds 20 words to a card.
