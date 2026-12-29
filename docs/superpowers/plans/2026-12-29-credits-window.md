# The Credits window (#422)

**Goal:** a person can see who made the pictures, the 3D cars, the fonts and the icons, and where the car records come from, in one window inside the chat.

**The owner's words, 29 December 2026:** "Can we not credit in about", "Can we make credits a tool too ?", then "Credits window (Recommended)".

## What changes

- **A "Credits" link in the footer** of every page. Its address is `/#credits`. It adds a short card to the chat, and the window opens by itself. Back, Esc and Close leave the window, and the card stays, with a "View credits" button.
- **Typed questions** such as "Who made the car pictures?" open the same card. Our code decides (`lib/credits/question.ts`), so no AI is called. "Who made this car?" and "Can I buy it on credit?" go on as before.
- **One card at a time:** a second request takes the place of the first.
- **One typed list** (`lib/credits/credits.ts`) holds every fact, and the window shows nothing else. It reads like the credits of a film: what it is on the left, who made it on the right.
- **Two new licence files.** `src/assets/LICENCE.md` lists each picture. `src/components/LICENCE.md` lists the icons that have the shapes of Lucide and Feather, which nothing credited before, with the two licences.
- **The licence texts travel with the site.** `public/licences.txt` holds the texts of the two fonts, Lucide and Feather. A test compares it with the texts beside the files.
- **The bar of every large window** puts Close on a line below when very large text leaves no room for the longest word of the title.
- No new button in the main row, and no credit beside the cars. No new package.

## What the licences ask for

| Licence | It asks for | Where it is |
| --- | --- | --- |
| [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode.en#s3a), section 3(a) | The maker, a link to the work, the licence and its link, and what we changed. A copyright or warranty notice only when the maker gives one | Each 3D car. The credit is the maker's own line, `"Hot Hatchback" by vinish.dev, CC BY 4.0`. The maker's download has no copyright line and no warranty notice (read on 29 December 2026) |
| CC BY 4.0, section 2(a)(6) | Nothing that suggests that the maker endorses us | The last line of the window |
| [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | Nothing | We name Mint and Tevy all the same |
| [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) | The source, a link, and its own sentence when the source gives none | "Car records" |
| SIL Open Font License, ISC and MIT | The copyright line and the whole licence text, in every copy | The window has the line. The licence names link to `/licences.txt`, which this site serves with the whole texts |

On 29 December 2026 every link in the list answered (status 200), read by hand and not in a test. The address in the published licence of Onest, `github.com/googlefonts/onest`, does not (404). The list uses `github.com/simpals/onest`, the address inside our own font file.

## Criteria and tests

| Criterion | Test |
| --- | --- |
| The footer link opens the window from the home page, another page and a wrong address. Back closes it | `e2e/credits.spec.ts` |
| Its address opens it, once, also after a reload and when the person comes back | `e2e/credits.spec.ts`, `app/credits.test.tsx` |
| Typed questions open it with no AI call, and others do not | `lib/credits/question.test.ts` (made from ways to ask and things to ask about, for and against), `app/credits.test.tsx`, `e2e/credits.spec.ts` |
| Each line has its maker, licence and changes | `app/credits.test.tsx` |
| A picture, 3D car or font with no line in a licence file fails. So does a source in a licence file with no credit | `lib/credits/credits.test.ts`. For a 3D car it also reads the maker inside the file |
| The served licence texts are the same as ours, and each name links to them | `lib/credits/credits.test.ts`, `e2e/credits.spec.ts` |
| The words of a window's title stay whole at 360 px with 200% text | `e2e/credits.spec.ts`, for "Credits" and "Your rights" |
| No new button in the main row | `app/credits.test.tsx` |
| Keyboard, 360 px, 200% text, 44 px targets, axe, light and dark, also in the engine of Safari | `e2e/credits.spec.ts`, with two reference pictures |
| A person with a checked car reads the credits and goes on with the car, YP17 KRI | `journeys/credits.spec.ts` |

## Not here

- The words "Car picture: vinish.dev, CC BY 4.0" on the saved report card come with the new car pictures (#248).
- When those pictures arrive, their `LICENCE.md` takes the place of the "Car pictures" part of ours, and the row "Cars" in the list gets their sources. The test names each source that is still missing.
