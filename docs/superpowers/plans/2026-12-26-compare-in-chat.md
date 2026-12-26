# Compare two cars in the chat (issue #259)

**The owner's words, 26 December 2026:** "needs to be chat first all features we can add a expand button or design it that way", "chat first but still present oure results an response properyl", and "can we not use a large modal that covers the page and can be dismissed? do we need pages again like compare?". Asked which pages should go, the owner chose "Remove tool pages in steps (Recommended)".

**What changes:**

1. **A card in the chat.** The form "Compare with another car" becomes a card in its own place: how the cars differ, with one line for each car, both cars with their main answers, and what we did not check.
2. **"View details" opens a large window** over the chat (`DetailsDialog.tsx`), with every check and the questions for each seller. The close button, Esc, a press beside the window and the Back button close it. The chat stays where it was. Later cards use the same window.
3. **Two plates in one message** ("YP17 KRI or MK15 CLI?") give the same card. So does "compare it with MK15 CLI" when a car is open. "Compare two cars" opens the form, and "compare LD21 VWI with another car" opens it with that plate. None of these calls the AI. A model name such as "A4 TDI" can look like an older plate, so an older plate counts as the second one only beside a joining word, such as "or".
4. **If one plate fails,** the form shows the reason and keeps the other plate.
5. **The page `/compare` goes.** Its address leads to the chat. The car page's "Compare" opens the card in the chat.

A plate still never goes into an address or into storage. The window adds a step to the browser's history with the same address.

**The other pages** (the car, the report card, the quote and the rights) each go when their window in the chat does everything the page does: #260 and #261 first. Home, About, Pricing, Privacy and the guides stay.

## Cases and tests

| Case | Test |
| --- | --- |
| Two plates in a sentence, "compare" with one or no plate, and years and model names that are no plate | `lib/compare/request.test.ts` |
| One line for each car, and how many faults each has when both failed | `lib/compare/difference.test.ts` |
| Typed plates start at once, once; a known car is not read again; one plate fails | `components/CompareForm.test.tsx` |
| The card, the window, the Back button, no AI call, one of the cars opens, a car changes | `app/page.test.tsx` |
| Every way to close, Forward after Back, a selection that ends beside the window, the focus, accessibility, 360 px, very large text, from the car page | `e2e/compare.spec.ts` |
| From the browser to the API | `journeys/compare.spec.ts` |

## Docs checked

- [The `dialog` element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog): `showModal()` keeps the rest of the page out of reach, Esc closes it, and it needs a visible close button.
- [The History API in Next.js](https://nextjs.org/docs/app/getting-started/linking-and-navigating): `pushState` works with its router.
- [Redirects in Next.js](https://nextjs.org/docs/app/api-reference/config/next-config-js/redirects): temporary, so no browser keeps it for ever.

## Checks

`make check`, browser journeys, pictures at three sizes in light and dark, a fresh review, then `@codex review`.
