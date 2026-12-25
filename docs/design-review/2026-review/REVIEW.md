# Kerbscope Design Review (2026)

**Date:** 25 December 2026
**Issue:** [#190](https://github.com/olaheavy-dev/kerbscope/issues/190) (under Epic [#198](https://github.com/olaheavy-dev/kerbscope/issues/198))
**Reviewer perspective:** A UK driver who has never seen Kerbscope, standing next to a used car with a phone, asking: *"Can I trust this, and what do I do now?"*

**Scope checked:** Home (`/`), Car page (`/cases/YP17KRI`, `/cases/LD21VWI`, `/cases/MK15CLI`), the Chat workspace that opens after submitting a plate on Home (`ActiveSplitWorkspace`), Not Found (`/a-page-that-does-not-exist`), Error (`error.tsx`), and Loading (`VehicleCaseFileClient` loading state). Inspected across `360`, `390`, `768`, `1024`, `1440`, and `1920 px` in light and dark mode using only made-up sample plates ending in `I`. No code was changed.

---

## 1. Rivals and plain-English benchmarks (observed 25 December 2026)

All six UK car checkers and two non-car plain-English benchmarks were inspected on their free public pages with no accounts created and no real number plates submitted.

| Product | URL(s) seen on 25 December 2026 | Visual identity & layout | What it does well | Where it falls short |
| :--- | :--- | :--- | :--- | :--- |
| **Motty** | [askmotty.co.uk](https://www.askmotty.co.uk/) | Lowercase navy wordmark `motty.` with blue full stop (no icon). Neo-brutalist thick dark borders and hard offset shadows on pale blue-white ground. | Plain "honest mate" tone; clear "Always free, Instant results, No account needed" trust line; zero upsells; sample verdicts explain MOT notes in plain words. | Outdated `GB` plate badge; generic emojis in cards; entrance fade-in briefly lowers first-paint contrast; flags old fixed MOT fails without dating them. |
| **AutoAid** | [auto-aid.app/used-car-check](https://auto-aid.app/used-car-check), [auto-aid.app/quote](https://auto-aid.app/quote) | Dark navy rounded square with white front-facing car outline + `AutoAid`. Calm ice-grey SaaS cards. | Unusually honest about what free checks exclude; strong mobile bottom navigation bar; structured two-path garage quote checker ("I have a quote" / "I don't"). | Oversized cookie modal covers half the first screen; plain-text reg field with low-contrast CTA; £6.99 full-report card dominates above the fold; quote checker does not check arithmetic or match lines to MOT history. |
| **VehicleScore** | [vehiclescore.co.uk](https://vehiclescore.co.uk/) | Two-tone `VehicleScore` wordmark (no icon). Deep dark navy hero with studio car photo transitioning to crisp white lower page. | Highest commercial visual polish among car checkers; clean `REG \| VIN` tab switcher; clear sample report separating free DVLA/DVSA data from paid hidden history. | Headline `x/999` score is a black box until you scroll; dark glossy dealer/fintech feel rather than calm consumer advocate; funnels users toward paid Hidden History upsells. |
| **Vehicle Smart** | [vehiclesmart.com](https://vehiclesmart.com/) | Teal/blue front-facing car icon with tick/clock badge. Dated white hero above heavy dark teal lower band. | Instantly recognisable yellow UK plate input; clear data guarantee lower down. | Competing `Register` and `Log in` buttons in the header; muted low-contrast `Search` button; mixes car checks, Theory Test app and B2B API; footer still reads `© 2016`. |
| **Car Tax Check** | [cartaxcheck.co.uk](https://cartaxcheck.co.uk/), [cartaxcheck.co.uk/mot-pre-check/](https://cartaxcheck.co.uk/mot-pre-check/) | Bright blue top bar with centred white front-car + tick icon (no wordmark). Corporate utility blue. | Fast above-the-fold flow; focused `/mot-pre-check/` page; strong volume and review proof directly under the CTA. | Missing brand wordmark in header; confusing dual green ("Full Check") and blue ("Free Check") buttons; outdated `GB` plate badge; dense SEO text lower down. |
| **The MOT Files** | [motfiles.co.uk](https://motfiles.co.uk/), [motfiles.co.uk/mot-checklist](https://motfiles.co.uk/mot-checklist) | White folder icon containing a number plate + `The MOT Files`. Dark charcoal editorial theme with sky-blue links. | Deepest plain-English MOT guides; clear anti-paywall stance; scannable `QUICK ANSWER` callout; practical printable Pre-MOT checklist. | Google AdSense consent banner feels like a content blog; dark-only UI feels heavy in daylight; no overall buying verdict, tax or ULEZ synthesis. |
| **Wise UK** *(benchmark)* | [wise.com/gb/](https://wise.com/gb/) | Forest-green arrow-flag + bold `WISE`. High-contrast tabular numbers on crisp white cards over dark/lime framing. | Gold standard for transparent maths: every fee, rate and saving is named and explained in plain words with tabular alignment. | Large initial cookie modal obscures the interactive calculator until dismissed. |
| **Citizens Advice UK** *(benchmark)* | [citizensadvice.org.uk/consumer/](https://www.citizensadvice.org.uk/consumer/) | Royal-blue speech-bubble circle with stacked `citizens advice`. Pure white canvas, WCAG-first contrast. | Unmatched plain-English consumer-rights framing organised by real human situations ("Buying a used car", "Problem with a car repair"). | Persistent cookie confirmation bar pushes content down; directory wall of links lacks an interactive starting point. |

---

## 2. Executive score summary (1 to 5, where 5 is best)

| Page | 5-sec clarity | Trust | Phone reading | Visual quality | What to do next | Accessibility | Memorable | Average | Closest rival avg |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Home page (`/`)** | 4 | 4 | 4 | 3 | 4 | 4 | 4 | **3.9** | Motty **3.9** / VehicleScore **3.9** |
| **Car page (`/cases/[reg]`)** | 4 | 4 | 4 | 3 | 4 | 4 | 4 | **3.9** | AutoAid **3.4** / VehicleScore **3.7** |
| **Chat workspace (post-check)** | 2 | 3 | 2 | 2 | 2 | 3 | 2 | **2.3** | AutoAid **3.4** |
| **Not found, error & loading** | 2 | 2 | 3 | 1 | 2 | 4 | 1 | **2.1** | Citizens Advice **3.9** |

**Headline verdict:** Kerbscope's **substance** (plain-English verdict first, faults pinned on the car, dated records, honest disclosure of what is not checked, seller questions, and price-talk points) already beats every UK car checker on honesty and usefulness. What holds it back from feeling clearly better than rivals are four fixable design issues:
1. **Submitting a plate on Home drops drivers into the cluttered Chat workspace instead of the much cleaner Car page.**
2. **Three different brand identities** (mini plate on Home, green `K` square on Car page, no logo on Chat, Not Found, or Error).
3. **Dark mode as the default** (with a white primary CTA button instead of Racing Emerald), which looks like a developer tool in daylight on a forecourt.
4. **Unfinished recovery states** (bare text on 404 and Error, generic pulse blocks on Loading) and an **empty left column** on clean or post-retest cars (`LD21VWI`, `MK15CLI`).

---

## 3. Page-by-page scored review

### Page 1: Home page (`/`)

**Closest rivals:** [Motty](https://www.askmotty.co.uk/) (same plain-English free verdict promise) and [VehicleScore](https://vehiclescore.co.uk/) (highest visual polish). Observed 25 December 2026.

| Criterion | Kerbscope | Motty | VehicleScore | Concrete reason |
| :--- | :---: | :---: | :---: | :--- |
| **Understood in 5 seconds** | 4 | 5 | 4 | Kerbscope's headline ("What car are we checking today?"), 2-line explainer, yellow UK plate input and live sample Fiesta make the purpose clear at a glance. Motty's "Should you buy this car? Enter the reg. Get the verdict." is even sharper. |
| **Trust** | 4 | 4 | 4 | Kerbscope earns high trust by stating immediately: *"Free, with no account. The records come from DVLA and DVSA. We do not check for money owed on the car, theft or write-offs."* Missing a footer with About, Privacy, and open-source provenance lowers institutional trust slightly. |
| **Reading on a phone** | 4 | 4 | 4 | At `390 px`, the plate input and form fit on the first screen with zero horizontal overflow. However, the optional question field plus 3 suggestion chips sit *above* the primary "Check this car" button, pushing the main CTA down the screen. |
| **Visual quality** | 3 | 4 | 5 | Clean typography (`Onest` + `JetBrains Mono`) and honest flat surfaces, but the header logo is a tiny 24×14 px yellow/blue rectangle that feels placeholder-grade, the sample car sits in a flat grey box (`#e9edf3`), and dark mode switches the primary button from British Racing Green to plain white. |
| **What to do next** | 4 | 5 | 4 | Clear single primary action ("Check this car") plus a one-tap `Try YP17 KRI` sample button. The optional question chips compete visually with the primary submit action before the user has even entered a plate. |
| **Accessibility** | 4 | 3 | 4 | Strong WCAG 2.2 AA contrast in light and dark, clear labels, visible focus rings, `>= 44 px` buttons, and honest error text. Dark mode default is harder to read outdoors in bright sunlight than Cool Chalk light. |
| **How memorable it is** | 4 | 4 | 4 | The live sample Fiesta with numbered fault pins (`1`, `2`) and plain-English "What it means / Where it is / Ask the seller" breakdown is genuinely distinctive and unlike any rival. |

**What to keep**
- Authentic yellow UK plate input with blue `UK` band and large tabular monospace characters.
- Upfront honesty line directly below the form naming DVLA/DVSA and explicitly stating that finance, theft and write-offs are not checked.
- The live made-up sample Fiesta with pinned faults beside the form (labelled clearly as made up).

**Three changes that would help a driver most**
1. **Put "Check this car" directly under the number plate input, and tuck the optional question below it (or behind a collapsed toggle).** A driver standing on a forecourt wants to type 7 characters and tap one button without scrolling past three question chips first.
2. **Replace the placeholder mini-plate header mark with the unified Kerbscope logo (#206) and add a calm footer** linking to About, Pricing (when ready), Privacy, and the open-source code, plus brief below-the-fold sections ("How it works in 3 steps", "What we check vs what we don't", common questions).
3. **Float the sample car cleanly on the stage and keep British Racing Green / Racing Emerald as the primary button colour in both light and dark modes**, removing the flat grey box around the sample Fiesta and the jarring white button in dark mode.

**One idea no rival has**
- **Interactive "Tap a pin to preview" on the home page sample car** where tapping pin `1` (front brake disc) or pin `2` (rear tyre) smoothly highlights the exact part on the car and shows a one-line "What to ask the seller" script right there, proving Kerbscope's unique value before the driver types a single letter.

---

### Page 2: Car page (`/cases/YP17KRI`, `/cases/LD21VWI`, `/cases/MK15CLI`)

**Closest rivals:** [AutoAid](https://auto-aid.app/used-car-check) (closest in dated timeline + seller questions) and [VehicleScore](https://vehiclescore.co.uk/) (strongest structured report visual hierarchy). Observed 25 December 2026.

| Criterion | Kerbscope | AutoAid | VehicleScore | Concrete reason |
| :--- | :---: | :---: | :---: | :--- |
| **Understood in 5 seconds** | 4 | 3 | 4 | Putting one plain-English answer banner at the top (*"Worth a look, but ask about 1 thing"*, *"Nothing worrying on its records"*, *"Walk away unless the seller can explain the mileage"*) beats AutoAid (no overall answer) and VehicleScore (opaque `x/999` number). |
| **Trust** | 4 | 4 | 3 | Strong: dated records, OGL v3.0 notice, explicit "What we did not check" card, and honest refusal to invent repair prices. **One major trust gap on `MK15CLI`:** the car failed its MOT on 18 June 2026 with **major sill corrosion**, then passed on 20 June 2026, yet the main MOT section says *"The car passed on 20 June 2026, with no faults and nothing to watch on the record"* with zero pins on the car, burying a major structural repair 2 days earlier inside the collapsed MOT history accordion. |
| **Reading on a phone** | 4 | 4 | 4 | At `390 px`, the verdict, car picture, fault cards, seller questions, price-talk points, and other checks stack cleanly with zero horizontal overflow. Long pages require scrolling past 8 separate cards to reach "Ask about this car". |
| **Visual quality** | 3 | 4 | 4 | Solid typography and colour semantics, but three visual weaknesses stand out: (1) On clean or post-retest cars (`LD21VWI`, `MK15CLI`), the left column beside the car picture is a large empty void on desktop (`1440 px`); (2) the car sits inside a grey box with `Whole car / Front wheels / Underneath` tabs even when there are zero pins; (3) the lower half repeats the same rounded white card 7 times for very different jobs (questions, price points, checks, next MOT, disclaimers, records, chat, switcher). |
| **What to do next** | 4 | 3 | 3 | "Before you pay, ask the seller" with one-tap `Copy the questions`, "When you talk about the price", and "Before the next MOT" are genuinely actionable. Having `"Back to chat"` in the top right when the user arrived directly or from Home is confusing. |
| **Accessibility** | 4 | 4 | 4 | Single `h1`, live `role="status"` announcements when pins open cards, `>= 44 px` controls, strong contrast, and honest `"Illustration: representative image, not this specific car"` caption. |
| **How memorable it is** | 4 | 3 | 4 | Fault pins on the actual car model plus optional 3D view and ready-to-copy seller questions give Kerbscope a clear signature that rivals lack. |

**What to keep**
- Verdict-first banner with honest colour coding (green clear, amber watch, red walk-away) and plain-English headline.
- Fault cards beside the car with "What it means", "Where it is", and "Ask the seller" (plus "See it on the car" on mobile).
- "Before you pay, ask the seller" with `Copy the questions`, "When you talk about the price", and the transparent "What we did not check" block.
- Representative-image honesty label and OGL v3.0 attribution.

**Three changes that would help a driver most**
1. **Surface recent major failures that passed on retest (like `MK15CLI`'s sill corrosion 2 days before passing) right beside the car**, clearly labelled *"Failed on 18 June 2026, passed retest 2 days later: ask for the welding/repair invoice"*. Never tell a buyer there is "nothing to watch" when structural corrosion was repaired 48 hours before the pass.
2. **Eliminate the empty desktop void on clean cars (`LD21VWI`, `MK15CLI`) and hide view tabs when there are no pins.** When the latest MOT has zero faults, move the "Other checks" summary (mileage, MOT, tax, ULEZ) up beside the car so the first screen stays balanced and information-rich without dead whitespace.
3. **Vary the layout below the car instead of repeating the same bordered card 7 times**, grouping the page into three clear chapters: (a) **The car and its faults**, (b) **Your forecourt toolkit** (seller questions, price-talk points, before the next MOT), and (c) **Official records & ask a question** (with a clean mileage sparkline visible without opening an accordion).

**One idea no rival has**
- **A "Forecourt Mode" one-page shareable/printable viewing sheet** (`Copy viewing checklist` or compact mobile card) that combines the car's verdict, its exact MOT fault locations, the 3 seller questions, and a simple tick-off box for the buyer to check off while standing next to the car (V5C matches, invoice for the sill repair seen, cold-start test done).

---

### Page 3: Chat workspace (`ActiveSplitWorkspace`, opened after submitting a plate on Home)

**Closest rival:** [AutoAid](https://auto-aid.app/used-car-check) (calm utility layout + guided tools). Observed 25 December 2026.

| Criterion | Kerbscope | AutoAid | Concrete reason |
| :--- | :---: | :---: | :--- |
| **Understood in 5 seconds** | 2 | 4 | Submitting a plate on Home does *not* open the clean Car page; it drops the driver into a dense 40/60 developer split-view with three stacked widgets (`Records we checked`, `Vehicle check summary`, and an unrelated `Add VAT to a garage quote` demo widget with hardcoded £220/£145 example rows). A first-time driver wonders why a garage VAT calculator appeared when they just asked to check a Fiesta. |
| **Trust** | 3 | 4 | Showing "Records we checked" is honest, but hardcoded "Example rows" (`£220` / `£145`) mixed right inside a real vehicle check undermines confidence in what is real vs made up. |
| **Reading on a phone** | 2 | 4 | At `390 px`, the left column stacks 4 dense widgets and truncated 1-line MOT buttons (`#1 Nearside and offside front br... ADVISORY`) before the user reaches the chat composer or car visual. |
| **Visual quality** | 2 | 4 | Feels like an internal AI prototype rather than a consumer product: no Kerbscope logo in the header, `10px` uppercase eyebrow labels (`MOT STATUS`, `RECORDED MOT TESTS`, `TO PAY, WITH 20% VAT`), middot separators (`·`), and cramped borders. |
| **What to do next** | 2 | 3 | Too many competing actions at once: `<` back arrow, `Case file` pill, `+` button, accordion, MOT buttons, Keep/Removed quote toggles, and chat composer. The cleanest page in the app (`/cases/[reg]`) is hidden behind a tiny `Case file` pill. |
| **Accessibility** | 3 | 4 | Good button heights (`min-h-11`) and `aria-pressed` states, but truncated MOT strings hide crucial defect wording until clicked, and `10px` uppercase labels fail comfortable readability. |
| **How memorable it is** | 2 | 3 | Looks like a generic AI split-pane chat wrapper rather than Kerbscope's calm British motoring handbook. |

**What to keep**
- Streaming grounded answers backed strictly by checked facts (`AnswerDetails` and the 4 plain-English topic buttons when intent is unclear).
- The ability to ask follow-up questions about the active car without re-entering the registration plate.

**Three changes that would help a driver most**
1. **Make the Car page (`/cases/[reg]`) the default landing page after checking a plate**, and turn the assistant into a clean, focused **Questions & Answers** view or slide-over panel (removing the duplicate verdict card and duplicate car stage).
2. **Remove the hardcoded `Add VAT to a garage quote` example widget from the vehicle check stream** and give Garage Quote its own dedicated page (#191) where drivers enter their actual quote lines.
3. **Fix all `UNVIBE.md` regressions in the Q&A view:** remove `10px` uppercase eyebrows, remove middots (`·`), replace truncated 1-line MOT buttons with readable plain-English summaries, and show the unified Kerbscope logo in the header.

**One idea no rival has**
- **Cited "Source-backed answers" where every sentence in an assistant reply links directly to the exact MOT test date or Consumer Rights Act 2015 section** (similar to Wise's transparent fee breakdown + Citizens Advice's plain-English rights framing), so a driver can tap any claim and show the seller the official wording on their phone.

---

### Page 4: Not Found, Error, and Loading states

**Closest benchmark:** [Citizens Advice UK](https://www.citizensadvice.org.uk/consumer/) (calm, clear recovery and navigation). Observed 25 December 2026.

| Criterion | Kerbscope | Citizens Advice | Concrete reason |
| :--- | :---: | :---: | :--- |
| **Understood in 5 seconds** | 2 | 4 | `not-found.tsx` and `error-message.tsx` are clear in wording ("Page not found", "Something went wrong"), but give zero brand context (no header, no Kerbscope logo) so the user cannot tell if they are still on Kerbscope. |
| **Trust** | 2 | 5 | A bare white/black screen with 3 lines of unstyled text looks like a broken deployment rather than a trustworthy UK consumer tool. The `case-error` state on `/cases/[reg]` is better (keeps the header), but `not-found` and `error.tsx` strip the shell completely. |
| **Reading on a phone** | 3 | 4 | Legible text and no overflow, but `Go to the home page` in `not-found.tsx` is a plain underlined text link (`< 44 px` height), not a comfortable thumb target. |
| **Visual quality** | 1 | 4 | Zero visual craft: no header, no Kerbscope mark, no plate recovery input, and the loading state in `VehicleCaseFileClient.tsx` is just two generic grey `animate-pulse` rectangles that cause layout shift when the real car stage loads. |
| **What to do next** | 2 | 4 | `error-message.tsx` offers only `Try again` (no link back to Home or checking another plate). `not-found.tsx` offers only a text link to Home instead of letting the driver type a plate right away. |
| **Accessibility** | 4 | 5 | Clean single `h1`, good contrast, `motion-reduce:animate-none` on the loading pulse, and safe error digest handling (never leaking stack traces). Needs `>= 44 px` touch target on the `not-found` home link. |
| **How memorable it is** | 1 | 3 | Completely generic Next.js starter recovery pages, even though [page-5-recovery-loading](../page-5-recovery-loading/) already has an approved concept (`404 ERR` plate, zero-CLS skeletons). |

**What to keep**
- Plain, blame-free British English copy and hiding raw technical error messages behind a quotable reference digest.
- Respecting `prefers-reduced-motion: reduce` on loading animations.

**Three changes that would help a driver most**
1. **Keep the Kerbscope header (with logo and theme toggle) on 404 and Error pages**, and add a direct **"Check a number plate"** input or primary button alongside "Go to the home page" so a mistyped `/cases/...` URL recovers in one tap.
2. **Replace the two generic grey pulse boxes in `VehicleCaseFileClient.tsx` with an exact-geometry zero-CLS skeleton** matching the verdict banner + car stage + fault cards, accompanied by calm plain-English progress ("Checking DVLA vehicle details and DVSA MOT history...").
3. **Give 404 and Error pages a quiet, branded Kerbscope treatment** (for example a tasteful `404 ERR` UK plate badge and clear "Try again" + "Back to home" buttons, both `>= 44 px` tall).

**One idea no rival has**
- **Smart plate-typo recovery on 404 and plate-not-found states:** if a driver mistypes a plate (such as confusing `0` and `O`, or `1` and `I`, or landing on `/cases/BADPLATE`), explain the exact UK plate format in one friendly line and offer one-tap re-entry without losing their place.

---

## 4. Rules in `UNVIBE.md` or `DESIGN_DIRECTION.md` to revisit with the owner

Per the brief, no rule was broken here, and two locked rules in [DESIGN_DIRECTION.md](../DESIGN_DIRECTION.md) currently hold back a better driver experience and need an owner decision before the mock-ups:

1. **Default theme: Matte Obsidian Dark (`#111215`) vs Cool Chalk Light (`#F6F7F9`)**
   - *Where it is locked:* `DESIGN_DIRECTION.md` sets Dark as default (while `UNVIBE.md` Rule 7 lists Cool Chalk Light first), and `frontend/src/styles/tokens.css` uses a plain white primary CTA (`#ffffff`) in dark mode instead of Racing Emerald (`#34D399`).
   - *Why it holds back the design:* Most Kerbscope users stand outdoors next to a used car on a phone in daylight, where dark screens glare and feel like a developer console rather than a calm British consumer handbook. Making **Cool Chalk Light the default** (or respecting the phone's system light/dark setting) while keeping Dark equally polished with Racing Emerald CTAs will feel immediately more trustworthy and readable on a forecourt.
2. **Post-check destination: 40/60 Split Chat (`ActiveSplitWorkspace`) vs Car Page (`/cases/[reg]`)**
   - *Where it is locked:* `DESIGN_DIRECTION.md` (Page 1 v5.1) specifies that submitting a plate on Home auto-collapses into a 40/60 split chat canvas.
   - *Why it holds back the design:* Since PR #134 and PR #204, the Car page (`/cases/[reg]`) has become dramatically clearer, calmer, and more useful than the split chat view. Sending drivers straight to the Car page on submit (with "Ask about this car" integrated cleanly) removes a confusing split between two competing results pages.

---

## 5. Owner decisions locked on 25 December 2026

1. **Logo (#206):** **Direction A (`Spotlight Reveal Badge`)**, side-profile car illuminated by a diagonal spotlight inside a British Racing Green / Racing Emerald rounded badge, paired with the outlined Onest Bold wordmark.
2. **Theme:** **Follow the user's phone/OS setting (`prefers-color-scheme`)** automatically on first visit, with a simple Light/Dark toggle (no separate System option) and **Racing Emerald (`#34D399`)** for primary buttons in Dark mode instead of plain white.
3. **Post-check destination:** **Go straight to the Car page (`/cases/[reg]`)** after submitting a plate on Home, designed cleanly across desktop (`1440 px`), tablet (`768 px`), and mobile (`390 px` / `360 px`), with "Ask about this car" integrated on the page and Garage Quote on its own dedicated page (#191).
