# Car report card (issue #244)

**Goal:** a buyer can save one clear card about a car, to keep, send to a friend or show the seller. The owner approved the mock-up on 26 December 2026.

## How it works

1. `/cases/<plate>/card` reads the same records as the car page. The car page and the chat link to it.
2. `lib/reportCard/card.ts` turns the records into the card's words. The page, the picture and the PDF all read it, so they always agree. The answer, the faults and the questions come from the code that the car page uses.
3. "Save as a picture" draws the card on a canvas in the browser. "Save as a PDF" puts that picture on one page, with the same words behind it as unseen text, so people can search it and copy from it. It has no headings for a screen reader. The page has them.
4. No new package, no cost, and no car details leave the device to make the file.

## Rules

- "Good" needs a check that ran and found nothing. Anything unread, missing or estimated is "Not known". The mileage follows the shared rule in `checks.ts` (#246). The green main answer is never above a row that is not "Good", except when ULEZ is an estimate from the car's age, which the row says. There is no score.
- Problems come first. A recent fail is never beside a plain "Good" for the MOT.
- If a tester typed the plate in a fault, the card hides it there too.
- The plate is hidden until the person shows it. It is never in the file's name or its title.
- A saved card is read later, so it gives dates and never says "today".
- The saved card is always light, because people print it.

## Other ways that we did not choose

- **Next.js `ImageResponse`:** it makes the picture on the server, so the page would have to send it the car's records.
- **The browser's print window for the PDF:** browsers can print the page's address, and ours has the plate in it.

## Cases and tests

| Case | Test |
|---|---|
| Each word for each check, order, missing records, dates, no plate in the words | `lib/reportCard/card.test.ts` |
| A PDF that programs can read, page sizes, letters outside the font | `lib/reportCard/pdf.test.ts` |
| Plate hidden, one file at a time, a save that fails, a wrong plate | `components/ReportCardPage.test.tsx` |
| Saves in Safari, very large text on a narrow phone | `e2e/report-card.spec.ts` |
| Accessibility and pictures in light, dark and on a phone | `e2e/pages.spec.ts` |
| Sample cars against the real API, from the car page and the chat. The PDF has every word on the page | `journeys/report-card.spec.ts` |

## Docs checked

- [`ImageResponse`](https://nextjs.org/docs/app/api-reference/functions/image-response), Next.js 16
- [`HTMLCanvasElement.toBlob`](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob), [`FontFaceSet.load`](https://developer.mozilla.org/en-US/docs/Web/API/FontFaceSet/load) and [`roundRect`](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/roundRect), which Firefox 111 does not have
- GOV.UK, [buying a vehicle](https://www.gov.uk/sold-bought-vehicle): the tax does not pass to the buyer
- PDF 1.7 (ISO 32000-1), for pictures, text and the file's table

## Checks

`make check`, a fresh review, pictures at 360 to 1280 px, then `@codex review`.
