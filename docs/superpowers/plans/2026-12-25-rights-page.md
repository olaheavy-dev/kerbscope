# Rights page plan (issues #146 and #147)

**Goal:** a person who bought a faulty car sees what they can ask for today, and until when.

The owner approved direction A of the mock-up (#195), with "New look, keep features". The page covers the whole UK and says where Scotland differs.

## What changes

- **New page `/rights`**, linked from the header and the footer. A phone shows the link in the footer only, because the header has room for one link.
- **Four questions:** who sold the car, when the person got it, when they first noticed the fault, and how they paid. A private sale needs only the first.
- **The API works out the stage and the last days.** `POST /v1/verifiers/cra-window` now also gives `lastDayToReject` and `lastDayOfSixMonths`. The page only puts them in words.
- **The three time limits** show with the person's place marked "You are here".
- The letter is the next step (#148), then card and finance in full (#149).

## Where the page differs from the mock-up, and why

| Mock-up                                                   | Page                                    | Reason                                                                                            |
| --------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Uses the MOT advisories as the fault                      | Asks when the person noticed the fault  | An advisory is not proof of a fault, and the buyer may have known about it (s.9(4))               |
| Asks for the purchase date                                | Asks when the person got the car        | The 30 days start after ownership and delivery (s.22(3))                                          |
| Does not say who must show the fault in the first 30 days | Says that the buyer may need to show it | The six month rule does not cover a return in the first 30 days (s.19(14))                        |
| "6 years in England & Wales"                              | Six years, or five in Scotland          | Limitation Act 1980 s.5, SI 1989/1339 art. 4, Prescription and Limitation (Scotland) Act 1973 s.6 |

## Cases and tests

| Case                                                                             | Test                                                                                                                                                          |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Real calendar months, month ends and leap years                                  | 60 worked examples in `rights-cases.json`, `RightsCasesTests`                                                                                                 |
| A date in the future, a fault before the purchase, a date before the law started | "explains a date that cannot be right" in `rights.test.tsx`                                                                                                   |
| The last day                                                                     | "says when today is the last day"                                                                                                                             |
| The fault showed in time, but six months are over now                            | "still helps when the fault showed in the six months"                                                                                                         |
| Five and six years ago                                                           | "warns when it may be too late for court"                                                                                                                     |
| A buyer on HP or PCP deals with the finance company (s.7)                        | "tells a finance customer to deal with the finance company"                                                                                                   |
| Every statement, source and quoted word of the law                               | `rights.test.ts` keeps a copy, so any change shows in review                                                                                                  |
| A half typed date, an answer from yesterday, dates that the API refuses          | Three tests in `rights.test.tsx`                                                                                                                              |
| A private sale never shows dealer rights                                         | "never shows dealer rights for a private sale"                                                                                                                |
| Each statement links to legislation.gov.uk, and the law's words start closed     | "keeps the law's own words closed"                                                                                                                            |
| 360, 768 and 1440 px, contrast, focus, 44 px on a phone                          | `e2e/rights.spec.ts`, also in Safari's engine                                                                                                                 |
| Whole journey against the real API                                               | "your rights: a dealer sale moves through the time limits" in `journeys/features.spec.ts`. It needs no sample car, because this step does not look up a plate |

## Docs checked

- Consumer Rights Act 2015, sections [2](https://www.legislation.gov.uk/ukpga/2015/15/section/2), [9](https://www.legislation.gov.uk/ukpga/2015/15/section/9), [19](https://www.legislation.gov.uk/ukpga/2015/15/section/19), [20](https://www.legislation.gov.uk/ukpga/2015/15/section/20), [22](https://www.legislation.gov.uk/ukpga/2015/15/section/22), [23](https://www.legislation.gov.uk/ukpga/2015/15/section/23) and [24](https://www.legislation.gov.uk/ukpga/2015/15/section/24), and its [start date](https://www.legislation.gov.uk/uksi/2015/1630/article/3/made)
- [Sale of Goods Act 1979, section 13](https://www.legislation.gov.uk/ukpga/1979/54/section/13), for private sales
- [Consumer Credit Act 1974, section 75](https://www.legislation.gov.uk/ukpga/1974/39/section/75)
- [Image component](https://nextjs.org/docs/app/api-reference/components/image), Next.js 16

## Checks

`make check`, a fresh review, then `@codex review`.
