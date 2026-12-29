# Refuse an impossible first MOT date, and always offer to try the 3D car again (#419)

**Goal:** an impossible date is never shown as DVSA's, and a person can try the 3D car again after any failure to load or draw it.

## What we build

- **The date:** DVSA's first MOT date counts only from the month of first registration to five years after it. Any other date counts as missing, so the page shows its estimate. With no month from DVLA, the date must be within five years of today. `FirstMotDate.cs` in the API and `firstMot.ts` on the page have the same rule, so a page with an older API is safe too.
- **Why five years:** [nidirect](https://www.nidirect.gov.uk/articles/mot-scheme) gives the longest wait, four years for a car in Northern Ireland, and the shortest, "from when they are first used" for a taxi there. The fifth year is our own margin.
- **Try 3D again:** when the 3D code does not download, or the drawing throws, the page shows the picture and the "Try 3D again" button that the other failures already have. A device that cannot draw 3D at all still gets the picture without the button.
- **A real second download:** React keeps a failed download for good, so each failure makes a new lazy component for the next try.
- **The comparison:** the drawing that takes the arrow keys has the role `application`, which tells a screen reader to pass the keys on. The buttons do the same work.

## Tests

| Criterion | Test |
| --- | --- |
| A date before the month, or too long after it, gives the estimate | `firstMot.test.ts`, "uses the estimate in place of ..." |
| The same in the API | `FirstMotDateTests.cs`; `MadeUpCarsTests.cs`, `Audit_LeavesOutAFirstMotDateThatCannotBeTrue` |
| A taxi's early date and four years are kept | `firstMot.test.ts`, "keeps a date ..."; `FirstMotDateTests.cs`, `ADateThatCanBeTrue_IsKept` |
| After a failed download, "Try 3D again" shows and works | `car-window.spec.ts`, "3D code that does not download shows the picture, and trying again loads it" |
| The same when the drawing throws | `Car3dView.test.tsx` |
| The comparison has a role and a name | `PartComparison.test.tsx` |

## Docs checked

- [React `lazy`](https://react.dev/reference/react/lazy): "Both the returned Promise and the Promise's resolved value will be cached, so React will not call `load` more than once."
- [Next.js 16 lazy loading](https://nextjs.org/docs/app/guides/lazy-loading): `next/dynamic` "is a composite of `React.lazy()` and Suspense", so it keeps a failure too. The page describes no way to try again.
- The script loader in our own build tries a failed script a second time by itself, then forgets it. So the browser test refuses the scripts until the page gives up, not only once.
- [WAI-ARIA `application`](https://www.w3.org/TR/wai-aria-1.2/#application).
