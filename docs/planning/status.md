# Status & Handover

**Last updated:** 2026-12-26
**Repository:** https://github.com/olaheavy-dev/kerbscope (public)
**Current `main`:** `7e04828`

## Where we are

- **Pages:** Page 1 (the home page, which is now a chat, with Claude Haiku choosing the specialist and which checked facts an answer shows) and Page 2 (vehicle case file, 6 car shapes, each with "View in 3D" from PR #96, a realistic hatchback (PR #104) and three models under review on the #301 branch, and 15 specific UK models from PR #98) are built. Pages 3 to 5 have approved designs only.
- **Backend:** .NET 11 API with live DVLA and DVSA clients, deterministic checks (`JevVerifiers`, `VehicleArchetypeClassifier`), MCP tool servers, a router with 4 specialist agents, and case files saved in Postgres.
- **Reviews:** a full code review, a visual review and a comparison with the course repository were done in December. Their findings are issues #52 to #65.
- **Trust fixes:** the plan is `docs/superpowers/plans/2026-12-24-trust-fixes.md`. #52 (PR #80, answers built from checked facts, which replaced PR #73), #53 with #70 (PR #76), #54 (PR #67), #55 (PR #68), #56 (PR #66), #57 with #77 (PR #88), #81 (PR #89), the small fixes #78, #79 and #82 (PR #90), the payment form #75 (PR #97), the YamlDotNet fix #71 (PR #83), 3D cars #3 (PR #96), and DVLA/DVSA errors #60 (PR #99) are merged, and so are the honest colours #58, #85 and #101 (PR #108), the first question #59 (PR #109) and the pins #94 (PR #110). Follow-up fixes from their review are merged too (PR #74).
- **Evals:** `make evals` scores search without an AI (#113, PR #115). `make evals-paid` scores the AI that chooses a specialist, on 165 questions, and needs the owner's approval each time. A search question that used to work and stops working fails the check. The paid run needs at least 95 of 100 unseen questions and 60 of 65 others.
- **AI routing:** a small AI chooses the specialist, and the letter about buyer rights comes only from its button (#116, PR #122). When the AI cannot choose, the page asks with four buttons (#123, PR #136, which also did #125 and #87). The AI scored 100 of 100 unseen questions. The plan is `docs/superpowers/plans/2026-12-25-ai-routing.md`.
- **Car page (#111, finished in PR #134):** the answer comes first (PR #112), then a card for each MOT fault beside the car (PR #126), then questions to copy for the seller, the other checks, and the records closed until opened. It says when the records were fetched.
- **Home page (#124, PR #138):** plain words, one form and a sample result with its faults marked on the car. The left menu, the tilted cards and the bottom bar are gone.
- **Sample plates (#137, PR #181):** they end in I, so they cannot belong to a real car. The home page says when only made-up cars are available.
- **C# checks (#117, #84, PR #183):** a .NET warning, a ReSharper warning or a high or critical package security warning now fails `make check` and CI.
- **Frontend packages (PR #185):** updated, apart from the ones held back below.
- **Safari tests (#120, PR #189):** the home page and car page tests also run in Safari's engine. They add 1.8 minutes to CI.
- **Questions and answers (#121, #135, PR #202):** follow-up answers come into view, and fewer questions wait for purchase details.
- **Car page (#140, #141, PR #204):** points for the price talk, and a short list before the next MOT.
- **Name (PR #205):** Kerbside is now Kerbscope, in the pages, the code and the docs, and on GitHub. Old GitHub links still work.
- **Garage quote page (#142, PR #208):** `/quote` checks the sums and the VAT on lines that people type in. It is linked from the home page.
- **Quote lines and the last MOT (#143, PR #212):** with a number plate, `/quote` shows which lines look like items on the last MOT, and says when a match is not clear or not found.
- **Message to the garage (#144, PR #214):** the quote page drafts a message about the lines that the person picks. Copy works only after they confirm the words. Kerbscope never sends it.
- **Fail before a pass (#217, PR #218):** when a car failed and then passed, on the same day or later, the car page, the quote page and the AI answers show what the failed test found, with its date.
- **Whole journeys (#209, PR #210):** `make e2e-journeys` runs a browser against the real API with 8 made-up cars. Every new feature adds one.
- **Page design review (Epic #198, PR #215):** All 11 review and mock-up issues (`#190`, `#206`, `#191` to `#197`, `#199` to `#201`, `#211`) are reviewed, verified across `360`, `390`, `768`, and `1440 px` in light and dark mode (`0` overflow, `0` WCAG 2.2 AA violations), and approved by the owner. Locked rules and the 8 bespoke true-alpha WebP illustrations are registered in [DESIGN_DIRECTION.md](../design-review/DESIGN_DIRECTION.md). Ready for Claude Code fact/accessibility audit and implementation.
- **Shared look (#206, #197, PR #220):** every page has the approved logo, header and footer. The colours follow the device until the person chooses. A picture for shared links waits for the site's address (#219).
- **Your rights (#146, #147, PR #222):** `/rights` asks who sold the car, two dates and how the person paid. It shows which of the three time limits applies, in words, with a link to the law for each statement. A private sale never shows dealer rights.
- **Letter to the dealer (#148, PR #223):** the rights page fills in a letter from the answers and the car's record. Copy works only after the person confirms the words. Kerbscope never sends it.
- **Paying by card or finance (#149, PR #228):** the rights answer says when a credit card company may be responsible too, when that rule does not apply, and what the dealer's words mean on finance. Each statement links to the law.
- **Chat home page, step 1 (#193, #194, PR #225):** the home page is one chat with the car result, the MOT items explained, and answers. The split screen and its example VAT calculator are gone.
- **Chat home page, step 2 (#191, #194, PR #226):** the quote form, its MOT match and the message to the garage open in the chat. The full quote page uses the same code.
- **Chat home page, step 3 (#194, PR #227):** the rights check and the letter open in the chat too. The full rights page uses the same code.
- **Car page look (#192, PR #229):** four checks sit under the car, the chosen marker shows its part's name, and the mileage shows as a line. The question box, the quote, the rights and the letter go on in the chat with the same car, so the page has no second assistant and no purchase form.
- **Garage quote look (#191, PR #238):** the answer about the last MOT is under each line, the car shows under the number plate, and the page has its picture.
- **Not found, error and loading pages (#196, PR #232):** each says what happened and gives one next step. The car page can try again, and keeps places for the answer and the car while it loads.
- **Pricing, About and Privacy pages (#200, #199, #201, PR #235):** built, with no links to them. `/pricing` says that Kerbscope is free: the version with prices is switched off in the code, and the steps for buying are #233. About and Privacy have marked boxes for the owner's words.
- **Car report card (#244):** the car page and the chat open one card about the car at `/cases/<plate>/card`. It says "Good", "Ask about this", "Extra cost", "Problem found" or "Not known" for each check, with no score. It saves as a picture or a PDF on the person's own device, with the plate hidden until they show it.
- **Fewer questions (PR #207):** agents push branches and merge clean pull requests without a prompt. The owner still merges changes to permission settings.
- **Footer links with very large text (#234):** the footer links stay on the screen with very large text.
- **Keyboard focus after "Try again" (#231):** after "Try again" works, the focus goes to the new page's heading. While the page loads, its main part has the focus.
- **Enough mileage readings (#246):** the pages and the AI answers say that no mileage drop was found only when the readings are at least 330 days apart and the newest MOT has one. Otherwise they say why, and the main answer is never "Nothing worrying on its records".
- **Scotland's time limit in the chat answer (#221):** the rights answer in the chat says that the court time limit is usually six years, or five in Scotland, and names the law for each.
- **When a new car's first MOT is due (#203):** a car that is too new for an MOT shows the month its first one is due, and says that we worked it out.
- **A press on a choice near the bottom bar (#250):** the chat page no longer moves while a mouse button is down on a choice, so the press always counts.
- **Car tax on the car page (#247):** a taxed car says that the tax does not come with the car, as the report card does.
- **Compare two cars (#151: #152, #153, #154):** the chat and the car page can put a second car beside the first, in the chat since #259. It shows each car's picture, plate, name and main answer, then the same checks in the same order, with the most serious first. The words come from the report card's rules, so the two pages agree. The plates are not in the address (#61) and a reload clears them. At the top, a short text says how the cars differ. Code writes it, and it never says which car to buy. Plan: `docs/superpowers/plans/2026-12-26-compare-two-cars.md`.
- **A failed save (#264):** when the database is down, a signed-in person still gets the car check or the answer. First step of "Know when something breaks" (#263).
- **Unexpected errors (#265):** one handler gives a plain reply with a reference that is also in the log. The log has the kind of error and the place, not its text. MCP tools use it too.
- **Number plates and the AI (#275):** most older plates typed in small letters, plates split by dots or slashes, and a plate that a tester typed into an MOT item no longer reach the AI. The plan lists what can still get through.
- **Public site (#256, 26 December 2026):** the owner chose the London server that already runs another project's website, real number plates, and sign-in and saved cars before launch. The points without an issue now have one (#270 to #275, #277), under #165.
- **Production-grade chat (#287, 26 December 2026):** the owner agreed its steps. Before launch: the chat answers only questions about buying and owning a used car (#288), a daily limit for the AI bill (#280) and "Was this helpful?" (#281). After the chat cards: conversation memory (#63) with a trial of two ways for the AI to write answers (#278): the course's way, where the AI writes everything, and a safer way, where code fills in the facts. The trial can change decision 0005, so the owner decides from its results.
- **Rivals (26 December 2026):** the owner found Car-Report, the closest rival so far. What it offers, what we take and what we leave is in [product-direction.md](product-direction.md), "Rivals seen on 26 December 2026". The new order after the DVLA and DVSA limits (#277): the comparison card (#259), recalls (#131), similar cars (#132), then the car card (#260) with a logbook warning and a viewing checklist.
- **Guides (#297, 26 December 2026):** the owner agreed five guides, to write after the chat cards and before launch. The first explains what each MOT result means (#292).
- **DVLA and DVSA limits (#277):** every request, retries included, now takes a turn: 2 a second for DVLA and 10 for DVSA. Too long a line gives a clear "wait a few seconds", and "slow down" stops everyone for the time it gives. The limit per visitor is still open, in #62. Next: the comparison card (#259).
- **Compare two cars in the chat (#259):** the comparison is a card in the chat, with "View details" for every check. Two plates in one message start it, with no AI call. The page `/compare` is gone and its address leads to the chat. Plan: `docs/superpowers/plans/2026-12-26-compare-in-chat.md`.
- **Safety recalls (#131):** the chat answers "any recalls on this car?" with a card, with no AI: what DVSA says about this car, which recalls may apply to its model and age, and what to ask the seller. DVSA's file is fetched once a day and kept in memory (about 7 MB, for #256). DVSA said "unknown" for all 8 real cars that we could read, so the list of the model matters. A recall that is not fixed changes the main answer. Plan: `docs/superpowers/plans/2026-12-26-recalls.md`.
- **Our own font files (#308):** Onest and JetBrains Mono are files in `frontend/src/fonts`, so a build no longer fetches them from Google.
- **Car card (#260):** the car result is a short card: the answer, the last MOT in short plain names, a new logbook, and four facts. "View details" opens everything over the chat, with each MOT item in full, the mileage, questions for the seller and a list to tick when viewing the car. The car page stays for links until the window also has "Copy summary". The owner still has to check the words of the viewing list and the short explanations.
- **One waiting state in the chat (#260, follow-up):** a check, a question and a comparison all show the same small moving car, with words for what we are doing. The owner asked for it.
- **Recalls of more cars (#131, follow-up):** the lookup now knows how the MOT records shorten names: "C" is a C-Class, and "R ROVER EVOQUE" a Range Rover Evoque, and "DISCOVERY SPT" a Discovery Sport. Found while counting DVSA's open MOT results for similar cars (#132).
- **Similar cars (#132):** the chat answers "what do cars like this fail on?" with a card, with no AI, from DVSA's open MOT results for 2025. The figures are a 380 KB file that ships with the API and `tools/similar-cars.cs` makes. Plan: `docs/superpowers/plans/2026-12-26-similar-cars.md`. The yearly update is #315.
- **Report card in the chat (#261):** "Report card" on the car card, or a question such as "make a report card", opens it in the chat. It saves as a picture or a PDF from there, with the number plate off until the person turns it on, and "View details" shows the whole card. The page `/cases/<plate>/card` stays for links until the step that removes it. Plan: `docs/superpowers/plans/2026-12-26-report-card-in-chat.md`. Next: the quote and rights windows (#299).
- **One box (#322):** the start page has one box in place of two. It looks like a number plate, and turns into a text box for a question. The button has our logo's car, and says "Go", "Check", "Ask" or "Reading". The chat has the same box at the bottom. Plan: `docs/superpowers/plans/2026-12-27-one-box.md`.
- **No made-up cars outside testing (#314):** a server that is not for development or testing stops at the start when it has no DVLA or DVSA key, or uses DVLA's test service, and says which settings to change. Recruiters get real number plates to try. The words about a demo are gone from the Privacy page.
- **Epics:** each feature is an epic with its steps as sub-issues. The list is in [product-direction.md](product-direction.md). The first plan's issues (#1, #2, #4, #7, #8) are closed, and each names where its unfinished parts went.
- **Real data check:** 8 real cars with 88 MOT tests, on 25 December 2026. It led to #127, #128, #129 and #130. No plates are in the project. All four are fixed (PR #133): worn pads are on the brakes, tester notes are apart from faults, a fail and a pass on the same day are both named, and ULEZ says "probably" from the car's age when DVLA gives no Euro status (not for vans).
- **Better 3D ([#300](https://github.com/olaheavy-dev/kerbscope/issues/300), [#301](https://github.com/olaheavy-dev/kerbscope/issues/301)):** The owner chose the saloon, coupe and smoothed Mint Compact SUV. The SUV combines Mint’s body with the Luxury SUV cabin, wheels and brakes. All three models use the hatchback viewer with right-hand drive, blank UK plates and MOT highlights. The [plan](../superpowers/plans/2026-12-26-realistic-cars.md) covers the tests and [the model credits](../../frontend/src/assets/vehicles/3d/LICENCE.md) explain how to rebuild the files. The next steps are 3D in the chat (#302, after #260), fault examples (#303) and a realistic estate and van (#304).

## Open pull requests

- **[Realistic cars for #301](https://github.com/olaheavy-dev/kerbscope/compare/main...feat/realistic-cars-301)** uses the approved smoothed SUV. The independent review found pin positions, credit links, file credits and the plan needed changes. The fixes passed re-review. Check the GitHub review and CI before merging.

- **Held back ([#187](https://github.com/olaheavy-dev/kerbscope/pull/187), [#188](https://github.com/olaheavy-dev/kerbscope/pull/188)):** ESLint 10, TypeScript 7 and the OpenTelemetry updates. The packages that use them do not support them yet (`@vercel/otel`, the ESLint plugins, `eslint-config-next` and `openapi-typescript`). #186 lists what each waits for.

## Next, in order

The owner chose on 25 December 2026 to do the car page and the home page before the C# checks and the Safari tests. The owner approved the next five batches together the same day: the real data fixes, #111 part 3 and the question box (#123, #125, #87) (all merged), the home page (#124, merged), then the checks (#117, #84, #120), the sample plate and Dependabot. The same day the owner approved merging #117, #120 and Dependabot #11 and #15 without another question, as long as the checks pass.

The owner also chose cartoon stories with AI voices that end in the real app, to explain MOTs and market Kerbscope. They use made-up cars, no government logos and facts from GOV.UK. Posting starts when a public demo is online.

The same day the owner said "yes, start on them and merge each when clean" to these: #121, #135, #140 and #141, then the garage quote steps #142, #143 and #144. A new package, a cost or a product choice still needs a question.

The page design review (#198) is for Antigravity: it reviews the pages, compares them with rivals and makes mock-ups. Claude Code checks each mock-up and builds the one that the owner chooses. The owner added About (#199), Pricing (#200) and Privacy (#201) pages and new home page sections (#193) to it the same day, and later sign-in and saving (#211). All mock-ups and the [illustration prompts and transparent WebPs](../design-review/2026-review/ILLUSTRATION_PROMPTS.md) are approved in PR #215. #64 is closed, because it asked for the older design.

On 25 December 2026 the owner chose how to build the redesign (#215): "New look, keep features". Pages take the approved layouts, logo and colours, and keep every working feature and the checked wording. Markers on phones show numbers only. The findings are in a comment on #215. The owner also chose the order: "Shared look, then rights". So the logo, colours, header and footer come first, then the rights page (#146, #147, #148), then the questions, car, home and quote pages.

The same day the owner approved the whole redesign batch, and all of it is merged (the last part, #191, on 26 December 2026). The choices were: pushes and merges need no question when every condition holds. The rights page covers the whole UK and says where Scotland has a different time limit. Pictures are small on phones. The pricing page is built but switched off. About and Privacy are built but not linked until the owner sends the words for them. No paid AI, new package or new running cost.

Later that day the owner chose "Chat first, keep pages". The home page becomes one chat, and the car results, quote form, rights check and letter open in it as widgets. The full pages stay. This replaces the earlier choice that a plate check opens the car page. The owner approved the mock-up the same evening ("Yes, build it"): the old split screen goes, and the chat comes in small steps.

On 26 December 2026 the owner went further: every feature is chat first, as a short card with an expand button (#258). Next: the comparison (#259), the full car details (#260) and the report card (#261) inside the chat. Later features start as chat cards.

The same day the owner chose a large window over the chat for the detail ("View details"), and "Remove tool pages in steps". `/compare` went first (#259). The car, report card, quote and rights pages each go when their window does everything the page does (#260, #261, then #299). The owner added: "we should apply this if needed to old , existing and future features". Epic #258 lists which cards need the window. Home, About, Pricing, Privacy and the guides stay. This replaces "The full pages stay" above.

1. When the owner sends the words for About and Privacy: fill the marked boxes, link the pages in the footer, and take away `robots` so that search engines can find them.
2. The quote matching is right on 61 of 120 unseen lines, up from 49, and claimed too much on none of them (#216). Longer word lists add less each time, so a better score needs AI, which costs money and waits for the owner.
3. Reading a photo or PDF of a quote (#145) needs paid AI calls, so it waits for the owner.
4. Test the answers on Claude Haiku 5.5, which costs a tenth as much per token as the Haiku 4.5 they use now, though the same text makes about 30% more tokens.
5. Small fixes with an issue: the general hatchback picture in dark mode (#240), the first MOT date from DVSA (#241) and the two browser tests that failed once on CI (#237). For #237, CI must keep the pictures of a failed run, which changes a workflow, so it waits for the owner.
6. The other features in [product-direction.md](product-direction.md): comparing two cars (#151) is done. Safety recalls (#131) and similar cars (#132) are done. The report card is in the chat (#261). Next are the quote and rights windows (#299).

## Blockers

No physical phone or Firefox test yet. Chat integration (#302) waits for #260. A public demo waits for a host (#166), and About and Privacy wait for the owner's words.

## Owner to-dos

- The owner bought kerbscope.com and kerbscope.co.uk on 25 December 2026. Still to do: check the name on the [trade mark register](https://www.gov.uk/search-for-trademark).
- If your local settings name the database, `ConnectionStrings:kerbside` is now `ConnectionStrings:kerbscope`.
- For the new pages: write a few sentences about yourself for About, give a name and contact address for Privacy, say how a person can complain to you, and choose a data supplier before any check is sold. The pricing page (#200) is designed in full with £9.99 for one check and £14.99 for three, and stays behind a feature flag until the owner turns it on.
- Watch the first video draft and say what to change (#172). Nothing is posted and no ad is paid for without the owner.
- Run the paid check of the AI routing once (`make evals-paid`, up to 165 calls, about 1p, already approved).
- Choose where to host the public demo (#166, see [product-direction.md](product-direction.md)).
- Add about 5 more plates to the private list: an electric car, a van, one under 3 years old, one from before 2006, and one off the road or untaxed.
- Decide whether registration numbers may appear in case file URLs (#61).
