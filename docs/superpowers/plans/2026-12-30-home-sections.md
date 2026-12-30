# How answers are made, and the price, on the home page (#527)

**Why:** the owner chose from pictures on 30 December 2026: "B: How answers are made, and the price". Their words: "prices, how it works e.t.c are on the home page, pages that can stand alone should stand alone".

## What changes

1. `HowAnswers` holds "How answers are made" and its three steps. The About page and the home page both use it.
2. `Pricing` becomes a section of the home page, with the id `pricing`, after `HowAnswers`. Its switch, `PAID_CHECKS_ON`, still shows the prices there.
3. `/pricing` has no page of its own. Its address goes to `/#pricing` (status 307). It is not a permanent redirect: a browser keeps one for ever, and the page may come back when paid checks open.
4. Both sections stand under the chat, so they go when a chat starts.
5. The picture of the price section is not part of the start of the page. The browser asks for it when the person comes near it, and decides how near that is.

## What the price section leaves out

"What we do not check" is higher up on the home page already. The button "Check a car" goes, because the box is on the same page. The words that stay are the same words.

## Tests

| What | Test |
| --- | --- |
| Both sections, the order of the headings, the list, and no price while the switch is off | `frontend/src/app/info-pages.test.tsx` |
| The prices with the switch on | `frontend/src/app/info-pages.test.tsx` |
| The old address, 320 px and wider, 200% text, forced colours, axe, a started chat, the late picture | `frontend/e2e/home-sections.spec.ts` |
| The way from the old address to a checked car | `frontend/journeys/features.spec.ts` |
