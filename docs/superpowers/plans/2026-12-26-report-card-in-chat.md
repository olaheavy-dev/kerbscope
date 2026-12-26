# The report card inside the chat (issue #261)

**What people see:** "Report card" on the car card opens a short card in the chat, with the picture, the answer and each result. People save it as a picture or a PDF there, and "View details" shows the whole card in the large window. "Make a report card for YP17 KRI" does the same. No AI takes part.

## Rules

1. The number plate is off in the card, the window and the file until the person turns it on. The card and the window share that choice.
2. The file is made on the person's device. The code that draws it comes only when somebody saves.
3. The chat and the page at `/cases/<plate>/card` use the same card, the same drawing code and the same saver (`useCardSaver.ts`), so they cannot differ. The page stays for people who open a link.
4. A request for a letter, a quote, the V5C or a recall is not a request for this card.
5. The short card also says that the picture is an illustration, and what we did not check.

## Tests

`page.test.tsx` (the card, the window, both files, the plate, a question with no car), `question.test.ts`, `ReportCardPage.test.tsx` (the page as before), a journey that saves both files from the chat, and `e2e/report-card-chat.spec.ts` (access checks in both themes, a 320 px phone).

## Docs checked

- [Lazy loading in Next.js](https://nextjs.org/docs/app/guides/lazy-loading): `import()` in an event handler loads the code on the press.
- [HTMLCanvasElement.toBlob](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob), used as before.
