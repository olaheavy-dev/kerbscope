# Royal blue as the main colour (#382)

**Goal:** royal blue replaces green as Kerbscope's main colour, and green means only "good".

**Owner's choices, 29 December 2026:** "Royal blue" ("because it is bright and energetic"), over "Keep green (Recommended)"; dark mode "C Royal, white text", over "B Clear blue (Recommended)"; "Before the tidy-up (Recommended)". Pictures: `docs/design-review/royal-blue/`.

## Colours (all in `frontend/src/styles/tokens.css`)

| Token | Light | Dark |
| --- | --- | --- |
| `cta-bg`, `logo-badge` | `#23479E` | `#2F63D8` |
| `cta-ink` | `#FFFFFF` | `#FFFFFF` |
| `cta-hover` | `#193678` | darker or lighter, with white text at 4.5:1 or more |
| `accent-primary`, `text-link`, `focus-ring` | `#23479E` | `#6CB2FF` |
| `accent-primary-hover` | `#193678` | `#9BCBFF` |
| `accent-soft` | `#E6ECFB` | `#16233F` |
| `logo-beam`, `logo-car` | `#DBE5FE`, `#0A1838` | the same |
| `plate-blue` | `#23479E` | `#2F63D8` |
| new `status-success-soft` | `#E6F4EC` | `#132A23` |
| `status-success` | stays `#067647` | stays `#47CD89` |

`dark-panel` takes the dark column. `brand-band` becomes `#172F6B` with `#223F86`, `#D5DFF5` and `#8FA5DA`. A `#2F63D8` button is hard to see on that band, so buttons on the band are white with `#23479E` text. Plate yellow, amber and red do not change. The plate's band takes the blue of the button: the owner asked "Should we match with the blue band on the plate ?" and chose "A: plate takes our blue (Recommended)", over "B: we take the plate's blue" and "Keep two blues".

## What stays green, because it means "good"

Uses `status-success` and `status-success-soft`: the pass style in `CarRecords.tsx`; `clear` in `ReportCardView.tsx`, `chat/cardClasses.ts`, `lib/vehicles/buyerAnswer.ts` and `reportCard/draw.ts`; `good` in `chat/CarResult.tsx`; the good part in `car3d/PartComparison.tsx`; a correct quote in `QuoteResult.tsx`; "Copied" ticks in `SellerQuestions.tsx` and `CopySummary.tsx`. Everything else that uses an accent colour today becomes blue. Decide any other case by its meaning, and list it in the pull request.

## Steps, test first

1. **Contrast test:** one unit test that reads `tokens.css` and checks every pair of text and background, focus rings (3:1) and the logo, in light, dark, `dark-panel` and `brand-band`. See it fail with a wrong colour.
2. **Meaning test:** a unit test that fails if a "clear", "good" or "pass" style uses an accent colour, or if a file outside `tokens.css`, the icon and `draw.ts` holds an old green (`0F5132`, `34D399`, `0C3B26`, `0A3C24`, `6EE7B7`, `145236`).
3. Change the tokens, then the components in the list above.
4. **Logo:** `icon.svg`, `apple-icon.png`, `favicon.ico`, `Logo.tsx` and the drawing in `reportCard/draw.ts`. One test compares the colours of the icon, the drawing and the tokens. Make the two picture files from `icon.svg` with tools that the project already has.
5. **3D and drawings:** the marker and part colours in the car stage, `AskCar`, `DrivingCar`, the light beam in `AskBox`. A selected part must still be easy to tell from a fault.
6. **Plate and button:** the band and the button are one blue on purpose, and the yellow between them keeps them apart. Look at every place where a plate stands beside a button. The band must not look like something to press. A test checks that the two blues are the same in `tokens.css` and `draw.ts`.
7. **Page pictures with green objects:** list each with its page and file. The owner decided on 29 December 2026, after seeing the real pages in blue ("Approve (Recommended)"): "Turn the books blue (Recommended)" for `pricing-hero.webp` and `privacy-hero.webp`, and "Keep them for now (Recommended)" for the grey green cars. Recolour only the covers, and compare the pixels outside them. New prompts in `ILLUSTRATION_PROMPTS.md` ask for blue.
8. **Words:** `UNVIBE.md`, `DESIGN_DIRECTION.md` and `DESIGN_SYSTEM.md`, and decision record `0009` with its line in the index. Correct the contrast in `docs/design-review/2026-review/logo/NOTES.md` (9.7 is 9.4). Old mock-ups and old plans stay as history.
9. New pictures with `make screenshots-frontend`, each one looked at. A picture may change only in colour.

## Not in this change

A new colour for the cars in our pictures, the tidy-up (#373), the home page (#375) and any change of layout or words that people see.
