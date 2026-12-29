# Refuse an impossible first MOT date, and always offer to try the 3D car again (#419)

**Goal:** an impossible date is never shown as DVSA's, and a person can try the 3D car again after any failure to load or draw it.

## What we build

- **The date:** DVSA's first MOT date counts only from the month of first registration to five years after it. Any other date counts as missing, so the page shows its estimate. Whole months count, because DVLA gives no day. With no month from DVLA, the date can go back to the year the car was made, or five years if that is missing too, and up to five years from today. `FirstMotDate.cs` in the API and `firstMot.ts` on the page have the same rule, so a page with an older API is safe too.
- **Why five years:** [nidirect](https://www.nidirect.gov.uk/articles/mot-scheme) gives the longest wait, four years for a car in Northern Ireland, and the shortest, "from when they are first used" for a taxi there. The fifth year is our own margin.
- **A car used abroad first:** it can be due before the month it was registered here. [Section 47 of the Road Traffic Act 1988](https://www.legislation.gov.uk/ukpga/1988/52/section/47), (2)(b) and (8), counts three years from the last day of the year it was made. So the date can go back to that December. The first criterion of #419 did not name this case.
- **Try 3D again:** when the 3D code does not download, or the drawing throws, the page shows the picture and the "Try 3D again" button that the other failures already have. A device that cannot draw 3D at all still gets the picture without the button.
- **The focus:** the pressed button goes away, so the focus moves to the 3D car, or to the drawing in the comparison.
- **A real second download:** React keeps a failed download for good, so each failure makes a new lazy component for the next try.
- **The comparison:** the drawing that takes the arrow keys has the role `application`, which tells a screen reader to pass the keys on. The buttons do the same work.

## Tests

| Criterion | Test |
| --- | --- |
| A date before the month, or too long after it, gives the estimate | `firstMot.test.ts`, "uses the estimate in place of ..." |
| The same in the API | `FirstMotDateTests.cs`; `MadeUpCarsTests.cs`, `Audit_LeavesOutAFirstMotDateThatCannotBeTrue` |
| A taxi's early date and four years are kept | `firstMot.test.ts`, "keeps a date ..."; `FirstMotDateTests.cs`, `ADateThatCanBeTrue_IsKept` |
| A car used abroad first keeps its earlier date | `firstMot.test.ts`, "keeps a date before the month ..."; `FirstMotDateTests.cs`, `ACarUsedAbroadFirst_...` |
| Trying again keeps the focus | `Car3dView.test.tsx`, `PartComparison.test.tsx` |
| After a failed download, "Try 3D again" shows and works | `car-window.spec.ts`, "3D code that does not download shows the picture, and trying again loads it" |
| The same when the drawing throws | `Car3dView.test.tsx` |
| The comparison has a role and a name | `PartComparison.test.tsx` |

## Docs checked

- [React `lazy`](https://react.dev/reference/react/lazy): "Both the returned Promise and the Promise's resolved value will be cached, so React will not call `load` more than once."
- [Next.js 16 lazy loading](https://nextjs.org/docs/app/guides/lazy-loading): `next/dynamic` "is a composite of `React.lazy()` and Suspense", so it keeps a failure too. The page describes no way to try again.
- The script loader in our own build tries a failed script a second time by itself, then forgets it. So the browser test refuses the scripts until the page gives up, not only once.
- [WAI-ARIA `application`](https://www.w3.org/TR/wai-aria-1.2/#application).
