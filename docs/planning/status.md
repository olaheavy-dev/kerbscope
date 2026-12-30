# Status & Handover

**Last updated:** 2026-12-30
**Repository:** https://github.com/olaheavy-dev/kerbscope (public)
**Current `main`:** see `git log origin/main`

## Where we are

- **Pages:** Page 1 (the home page, which is now a chat, with Claude Haiku choosing the specialist and which checked facts an answer shows) and Page 2 (vehicle case file, 6 car shapes, each with "View in 3D" from PR #96, a realistic hatchback (PR #104) the saloon, SUV and coupe (PR #312), the estate and van (#304), and 15 specific UK models from PR #98) are built. Pages 3 to 5 have approved designs only.
- **Car pictures (#240, #248):** every car is a plain picture, and only the MOT record adds numbered markers. The [plan](../superpowers/plans/2026-12-29-car-picture-options.md) has the choices, the repairs and the tests.
- **Car colour (#383):** the picture of a checked car takes the colour that DVLA records, in the chat, the car window, the comparison, the quote and the report card. An unknown colour gives a flat grey car. The [plan](../superpowers/plans/2026-12-29-car-colour.md) has the method, the sizes and the tests.
- **Backend:** .NET 11 API with live DVLA and DVSA clients, deterministic checks (`JevVerifiers`, `VehicleArchetypeClassifier`), MCP tool servers, a router with 4 specialists, and case files saved in Postgres.
- **Reviews:** a full code review, a visual review and a comparison with the course repository were done in December. Their findings are issues #52 to #65.
- **Trust fixes:** the plan is `docs/superpowers/plans/2026-12-24-trust-fixes.md`. #52 (PR #80, answers built from checked facts, which replaced PR #73), #53 with #70 (PR #76), #54 (PR #67), #55 (PR #68), #56 (PR #66), #57 with #77 (PR #88), #81 (PR #89), the small fixes #78, #79 and #82 (PR #90), the payment form #75 (PR #97), the YamlDotNet fix #71 (PR #83), 3D cars #3 (PR #96), and DVLA/DVSA errors #60 (PR #99) are merged, and so are the honest colours #58, #85 and #101 (PR #108), the first question #59 (PR #109) and the pins #94 (PR #110). Follow-up fixes from their review are merged too (PR #74).
- **Evals:** `make evals` scores search without an AI (#113, PR #115). `make evals-paid` scores the AI that chooses a specialist, on 225 questions, and needs the owner's approval each time. `SETS=tuning` asks 125 of them, without the unseen ones. A run stops at 15p. A search question that used to work and stops working fails the check. The full run needs at least 98 of 100 unseen questions, 60 of 65 others, 32 of 35 off-topic questions, 9 of 10 greetings, and all 15 vague car questions.
- **AI routing:** a small AI chooses the specialist, and the letter about buyer rights comes only from its button (#116, PR #122). When the AI cannot choose, the page asks with four buttons (#123, PR #136, which also did #125 and #87). The AI scored 100 of 100 unseen questions then, and 99 of 100 on 28 December 2026 with the rule about used cars (#288). The plan is `docs/superpowers/plans/2026-12-25-ai-routing.md`.
- **Car page (#111, finished in PR #134):** the answer comes first (PR #112), then a card for each MOT fault beside the car (PR #126), then questions to copy for the seller, the other checks, and the records closed until opened. It says when the records were fetched.
- **Home page (#124, PR #138):** plain words, one form and a sample result with its faults marked on the car. The left menu, the tilted cards and the bottom bar are gone.
- **Sample plates (#137, PR #181):** they end in I, so they cannot belong to a real car. The home page says when only made-up cars are available.
- **No real number plates (#548):** `make check`, `make check-fast` and a `commit-msg` hook refuse a plate in today's format that could belong to a real car. Run `make install` once on each computer to get the hook.
- **C# checks (#117, #84, PR #183):** a .NET warning, a ReSharper warning or a high or critical package security warning now fails `make check` and CI.
- **Frontend packages (PR #185):** updated, apart from the ones held back below.
- **Safari tests (#120, PR #189):** the home page and car page tests also run in Safari's engine. They add 1.8 minutes to CI.
- **Questions and answers (#121, #135, PR #202):** follow-up answers come into view, and fewer questions wait for purchase details.
- **Car page (#140, #141, PR #204):** points for the price talk, and a short list before the next MOT.
- **Name (PR #205):** Kerbside is now Kerbscope, in the pages, the code and the docs, and on GitHub. Old GitHub links still work.
- **Garage quote page (#142, PR #208):** `/quote` checks the sums and the VAT on lines that people type in. Since #299 it is a card in the chat, not a page.
- **Quote lines and the last MOT (#143, PR #212):** with a number plate, the quote check shows which lines look like items on the last MOT, and says when a match is not clear or not found.
- **Message to the garage (#144, PR #214):** the quote check drafts a message about the lines that the person picks. Copy works only after they confirm the words. Kerbscope never sends it.
- **Fail before a pass (#217, PR #218):** when a car failed and then passed, on the same day or later, the car page, the quote check and the AI answers show what the failed test found, with its date.
- **Whole journeys (#209, PR #210):** `make e2e-journeys` runs a browser against the real API with [9 made-up cars](../../backend/src/Kerbscope.Infrastructure/Providers/MockVehicleDataProvider.cs). Every new feature adds a journey.
- **Page design review (Epic #198, PR #215):** All 11 review and mock-up issues (`#190`, `#206`, `#191` to `#197`, `#199` to `#201`, `#211`) are reviewed, verified across `360`, `390`, `768`, and `1440 px` in light and dark mode (`0` overflow, `0` WCAG 2.2 AA violations), and approved by the owner. Locked rules and the 8 bespoke true-alpha WebP illustrations are registered in [DESIGN_DIRECTION.md](../design-review/DESIGN_DIRECTION.md). Ready for Claude Code fact/accessibility audit and implementation. #420 made the sign-in mock-up (`#211`) royal blue and gave it the words of #392 and #168.
- **Shared look (#206, #197, PR #220):** every page has the approved logo, header and footer. The colours follow the device until the person chooses. A picture for shared links waits for the site's address (#219).
- **Your rights (#146, #147, PR #222):** the rights check (a card in the chat since #299) asks who sold the car, two dates and how the person paid. It shows which of the three time limits applies, in words, with a link to the law for each statement. A private sale never shows dealer rights.
- **Letter to the dealer (#148, PR #223):** the rights check fills in a letter from the answers and the car's record. Copy works only after the person confirms the words. Kerbscope never sends it.
- **Paying by card or finance (#149, PR #228):** the rights answer says when a credit card company may be responsible too, when that rule does not apply, and what the dealer's words mean on finance. Each statement links to the law.
- **Chat home page, step 1 (#193, #194, PR #225):** the home page is one chat with the car result, the MOT items explained, and answers. The split screen and its example VAT calculator are gone.
- **Chat home page, step 2 (#191, #194, PR #226):** the quote form, its MOT match and the message to the garage open in the chat.
- **Chat home page, step 3 (#194, PR #227):** the rights check and the letter open in the chat too.
- **Car page look (#192, PR #229):** four checks sit under the car, the chosen marker shows its part's name, and the mileage shows as a line. The question box, the quote, the rights and the letter go on in the chat with the same car, so the page has no second assistant and no purchase form.
- **Garage quote look (#191, PR #238):** the answer about the last MOT is under each line, the car shows under the number plate, and the page has its picture.
- **Not found, error and loading pages (#196, PR #232):** each says what happened and gives one next step. The car page can try again, and keeps places for the answer and the car while it loads.
- **Price, About and Privacy (#200, #199, #201, PR #235):** About and Privacy are built, with no links to them. The price is a section of the home page, after "How answers are made" (#527, [plan](../superpowers/plans/2026-12-30-home-sections.md)): the owner chose "B: How answers are made, and the price" on 30 December 2026. `/pricing` goes there. On the same day the owner also chose "Add "Finance offer check" (Recommended)" for the free list, and "Add it under "Not checked" (Recommended)" for the advice to get a check from another company. It says that Kerbscope is free: the version with prices is switched off in the code, and the steps for buying are #233. About and Privacy have the owner's approved words, and marked boxes for what is still to write on Privacy.
- **Car report card (#244):** one card sums up the car. It opens in the chat, and the page `/cases/<plate>/card` is gone since #61. It says "Good", "Ask about this", "Extra cost", "Problem found" or "Not known" for each check, with no score. It saves as a picture or a PDF on the person's own device, with the plate hidden until they show it.
- **Fewer questions (PR #207):** agents push branches and merge clean pull requests without a prompt. The owner still merges changes to permission settings.
- **Footer links with very large text (#234):** the footer links stay on the screen with very large text.
- **Keyboard focus after "Try again" (#231):** after "Try again" works, the focus goes to the new page's heading. While the page loads, its main part has the focus.
- **Enough mileage readings (#246):** the pages and the AI answers say that no mileage drop was found only when the readings are at least 330 days apart and the newest MOT has one. Otherwise they say why, and the main answer is never "Nothing worrying on its records".
- **Scotland's time limit in the chat answer (#221):** the rights answer in the chat says that the court time limit is usually six years, or five in Scotland, and names the law for each.
- **When a new car's first MOT is due (#203):** when DVSA supplies no usable date, an eligible new car shows an estimated month and says how we worked it out.
- **A press on a choice near the bottom bar (#250):** the chat page no longer moves while a mouse button is down on a choice, so the press always counts.
- **Car tax on the car page (#247):** a taxed car says that the tax does not come with the car, as the report card does.
- **Compare two cars (#151: #152, #153, #154):** the chat and the car page can put a second car beside the first, in the chat since #259. It shows each car's picture, plate, name and main answer, then the same checks in the same order, with the most serious first. The words come from the report card's rules, so the two pages agree. The plates are not in the address (#61) and a reload clears them. At the top, a short text says how the cars differ. Code writes it, and it never says which car to buy. Plan: `docs/superpowers/plans/2026-12-26-compare-two-cars.md`.
- **A failed save (#264):** when the database is down, a signed-in person still gets the car check or the answer. First step of "Know when something breaks" (#263).
- **Unexpected errors (#265):** one handler gives a plain reply with a reference that is also in the log. The log has the kind of error and the place, not its text. MCP tools use it too.
- **Number plates and the AI (#275):** most older plates typed in small letters, plates split by dots or slashes, and a plate that a tester typed into an MOT item no longer reach the AI. The plan lists what can still get through.
- **Public site (#256, 26 December 2026):** the owner chose the London server that already runs another project's website, real number plates, and sign-in and saved cars before launch. The points without an issue now have one (#270 to #275, #277), under #165. The database must be ready before the AI is switched on, because a live server with an AI key and no database does not start (#280).
- **Production-grade chat (#287, 26 December 2026):** the owner agreed its steps. Before launch: the chat answers only questions about buying and owning a used car (#288, done), a daily limit for the AI bill (#280, done) and "Was this helpful?" (#281, done). After the chat cards: conversation memory (#63) with a trial of two ways for the AI to write answers (#278): the course's way, where the AI writes everything, and a safer way, where code fills in the facts. The trial can change decision 0006, so the owner decides from its results.
- **Rivals (26 December 2026):** the owner found Car-Report, the closest rival so far. What it offers, what we take and what we leave is in [product-direction.md](product-direction.md), "Rivals seen on 26 December 2026". The new order after the DVLA and DVSA limits (#277): the comparison card (#259), recalls (#131), similar cars (#132), then the car card (#260) with a logbook warning and a viewing checklist.
- **Guides (#297, 26 December 2026):** the owner agreed five guides, to write after the chat cards and before launch. The first explains what each MOT result means (#292).
- **DVLA and DVSA limits (#277):** every request, retries included, now takes a turn: 2 a second for DVLA and 10 for DVSA. Too long a line gives a clear "wait a few seconds", and "slow down" stops everyone for the time it gives. The limit for each visitor is in too (#62, #381).
- **Compare two cars in the chat (#259):** the comparison is a card in the chat, with "View details" for every check. Two plates in one message start it, with no AI call. The page `/compare` is gone and its address leads to the chat. Plan: `docs/superpowers/plans/2026-12-26-compare-in-chat.md`.
- **Safety recalls (#131):** the chat answers "any recalls on this car?" with a card, with no AI: what DVSA says about this car, which recalls may apply to its model and age, and what to ask the seller. DVSA's file is fetched once a day and kept in memory (about 7 MB, for #256). DVSA said "unknown" for all 8 real cars that we could read, so the list of the model matters. A recall that is not fixed changes the main answer. Plan: `docs/superpowers/plans/2026-12-26-recalls.md`.
- **Our own font files (#308):** Onest and JetBrains Mono are files in `frontend/src/fonts`, so a build no longer fetches them from Google.
- **Credits window (#422):** "Credits" in the footer, or a typed question such as "who made the car pictures?", opens the credits in the chat: the pictures, 3D cars, records, fonts and icons, each with its licence. The font and icon licence texts are at `/licences.txt`. Plan: `docs/superpowers/plans/2026-12-29-credits-window.md`.
- **Car card (#260):** the car result is a short card: the answer, the last MOT in short plain names, a new logbook, and four facts. "View details" opens everything over the chat, with each MOT item in full, the mileage, questions for the seller and a list to tick when viewing the car. The car page is gone since #61. The owner still has to check the words of the viewing list and the short explanations.
- **One waiting state in the chat (#260, follow-up):** a check, a question and a comparison all show the same small moving car, with words for what we are doing. The owner asked for it.
- **Recalls of more cars (#131, follow-up):** the lookup now knows how the MOT records shorten names: "C" is a C-Class, and "R ROVER EVOQUE" a Range Rover Evoque, and "DISCOVERY SPT" a Discovery Sport. Found while counting DVSA's open MOT results for similar cars (#132).
- **Similar cars (#132):** the chat answers "what do cars like this fail on?" with a card, with no AI, from DVSA's open MOT results for 2025. The figures are a 380 KB file that ships with the API and `tools/similar-cars.cs` makes. Plan: `docs/superpowers/plans/2026-12-26-similar-cars.md`. The yearly update is #315.
- **Report card in the chat (#261, merged in PR #321):** "Report card" on the car card, or a question such as "make a report card", opens it in the chat. It saves as a picture or a PDF from there, with the number plate off until the person turns it on, and "View details" shows the whole card. The page `/cases/<plate>/card` is gone since #61. Plan: `docs/superpowers/plans/2026-12-26-report-card-in-chat.md`.
- **One box (#322, merged in PR #323):** the start page has one box in place of two. It looks like a number plate, and turns into a text box for a question. The button has our logo's car, and says "Go", "Check", "Ask" or "Reading". The chat has the same box at the bottom. Plan: `docs/superpowers/plans/2026-12-27-one-box.md`.
- **Show me around (#407):** a tour of five short steps inside the chat, with one small hint on the first car, quote, rights and comparison card. It starts only when asked, uses no AI and stores nothing. Plan: `docs/superpowers/plans/2026-12-29-chat-tour.md`.
- **No made-up cars outside testing (#314):** a server that is not for development or testing stops at the start when it has no DVLA or DVSA key, or uses DVLA's test service, and says which settings to change. Recruiters get real number plates to try. The words about a demo are gone from the Privacy page.
- **Quote and rights windows (#299):** both checks are now a short card in the chat, with the form and the full answer in a large window. The card shows the result when the window closes. The pages `/quote` and `/rights` are gone, and their addresses open the card. Plan: `docs/superpowers/plans/2026-12-27-quote-and-rights-windows.md`.
- **Daily AI limit (#280):** the AI may cost at most £1 in one UK day, for everybody together. The server sets aside the most that a call can cost before it makes the call, and gives back what was not used. At the limit people choose a topic, and get every checked fact. The total is kept in the database, so a live server with an AI key and no database does not start. A question can have 1,000 characters at most. The alert is a line in the log until #269. Plan: `docs/superpowers/plans/2026-12-27-daily-ai-limit.md`.
- **Typing before the page is ready (#305):** words typed while the page loads stay in the box, and an early Enter no longer loads the page again.
- **One press of Back (#320):** a press of Back straight after a window closes now leaves the chat. The window takes its own step out of the history before it closes.
- **"Was this helpful?" (#281):** each answer from the assistant asks it, with Yes and No, and "No" offers four reasons. A rating holds the topic, the kinds of fact shown, the reasons and the day, with no question, answer or number plate. It is deleted after 90 days. At most 2,000 new ratings are saved in a UK day. `make ratings` prints the share of Yes for each topic.
- **Only used cars (#288):** a question about something else gets one short reply with four topic buttons, and a hello or thanks gets a friendly line. No car facts are shown, and neither reply is saved. It is the same AI call as before, so it costs no extra call. A recall question about something else still gets the recall card (#334).
- **Epics:** each feature is an epic with its steps as sub-issues. The list is in [product-direction.md](product-direction.md). The first plan's issues (#1, #2, #4, #7, #8) are closed, and each names where its unfinished parts went.
- **Real data check:** 8 real cars with 88 MOT tests, on 25 December 2026. It led to #127, #128, #129 and #130. No plates are in the project. All four are fixed (PR #133): worn pads are on the brakes, tester notes are apart from faults, a fail and a pass on the same day are both named, and ULEZ says "probably" from the car's age when DVLA gives no Euro status (not for vans).
- **Better 3D ([#300](https://github.com/olaheavy-dev/kerbscope/issues/300), [#301](https://github.com/olaheavy-dev/kerbscope/issues/301)):** The owner chose the saloon, coupe and smoothed Mint Compact SUV. The SUV combines Mint’s body with the Luxury SUV cabin, wheels and brakes. All three models use the hatchback viewer with right-hand drive, blank UK plates and MOT highlights. The [plan](../superpowers/plans/2026-12-26-realistic-cars.md) covers the tests and [the model credits](../../frontend/src/assets/vehicles/3d/LICENCE.md) explain how to rebuild the files. [PR #312](https://github.com/olaheavy-dev/kerbscope/pull/312) merged.
- **[Estate and van (#304)](https://github.com/olaheavy-dev/kerbscope/issues/304#issuecomment-8104239674)** replaced the last two drawings in [PR #317](https://github.com/olaheavy-dev/kerbscope/pull/317). The [estate](../assets/304/estate-a.png) uses the Sport Sedan with the revised roof, rear windows and tailgate. The [van](../assets/304/tail.png) uses the Mint body with Tevy wheels, discs, callipers and cab. The owner chose the revised glass, lights, panels, sliding door, grille, rear doors and bumper. Both files have blank UK plates and right-hand drive. Windscreen pins use points on the glass on all six shapes. A missing van part keeps its MOT pin without a glow. See the [plan](../superpowers/plans/2026-12-26-estate-van.md) and [rebuild steps](../../frontend/src/assets/vehicles/3d/LICENCE.md). The owner approved Codex for implementation and review of #304.
- **[3D car in chat (#302)](https://github.com/olaheavy-dev/kerbscope/pull/325)** merged in PR #325. “See it on the car” opens the original car facing the chosen MOT item. “View details” still opens the picture first. See the [plan and screenshots](../superpowers/plans/2026-12-27-chat-car.md).
- **[Part comparisons (#303)](https://github.com/olaheavy-dev/kerbscope/pull/363)** completed [#300](https://github.com/olaheavy-dev/kerbscope/issues/300). The owner approved the [pictures and wording](../superpowers/plans/2026-12-28-part-comparisons.md) for brake discs, tyres, coil springs and suspension bushes.
- **[Separate servers for browser tests (#93)](https://github.com/olaheavy-dev/kerbscope/pull/367)** merged as the first step of [#349](https://github.com/olaheavy-dev/kerbscope/issues/349). Two worktrees passed the full checks at the same time on different ports.
- **Finance check mock-ups (#351, under Epic #350):** **Direction A (`Side-by-Side Cost Ledger`)**. The owner confirmed the layout on 29 December 2026: "Yes, both (Recommended)". #420 made it royal blue and corrected its figures and facts. Build from `docs/design-review/2026-review/finance/direction-a.html` and its `NOTES.md`, which has worked examples for the tests. The owner approved the legal and money words on the same day: "Approve as they are". The calculation and the API are built (`#156`, `#157`). The card and the window are next (`#156` to `#158`): [plan](../superpowers/plans/2026-12-29-finance-check.md).
- **Guide page mock-ups (#352, under Epic #350):** **Direction A (`Editorial Handbook with Quick Contents Rail`)**. The owner confirmed the layout on 29 December 2026: "Yes, both (Recommended)". #420 made it royal blue and corrected its facts. Build from `docs/design-review/2026-review/guides/direction-a.html` and its `NOTES.md`. The owner approved the words of the first guide on the same day. It is built (`#292`).
- **Old design pictures (#180, under Epic #350):** Removed the 3 superseded pre-redesign JPGs in `docs/design/` and the 60 superseded pre-#137 PNG renders under `docs/design-review/page-1-home/renders/` to `page-5-recovery-loading/renders/`, updated all five `REVIEW.md` files, and verified every kept picture in `docs/design-review/2026-review/` and `hero-car-cutout.webp` shows no plate that could belong to a real car. Epic #350 is complete.
- **[MOT part examples (#326)](https://github.com/olaheavy-dev/kerbscope/pull/330)** merged in PR #330. They extend the #302 tests. The [plan](../superpowers/plans/2026-12-27-mot-part-examples.md) covers the shared examples, the response reader and all six models. The tests run offline. Keep private lookups local. The [front exhaust fix (#327)](https://github.com/olaheavy-dev/kerbscope/issues/327) puts the pin at the front in all three views and leaves the rear pipe unlit.
- **Microsoft Agent Framework (#487):** both calls to the AI are agents of the framework ([decision 0010](../decisions/0010-microsoft-agent-framework.md)). Our code still writes every sentence and keeps the limits. Workflows are not used now: that is our recommendation, and the owner can change it.
- **Royal blue (#382, #392):** the main colour is royal blue ([decision 0009](../decisions/0009-royal-blue-main-colour.md)). Green only means a good result.
- **Home page and answers (#373, #374, #375):** "Follow one fault" stands below the chat. Each fact stands once, and longer explanations sit behind an info button.
- **Details (#384, #385, #386):** a report card that reads well in a message, our own car part icons, and calm pages for a wrong address and an error.
- **Rust guidance (#371):** the words follow the DVSA manual. The owner approved them.
- **Typing and dates (#409, #413, #417, #419):** a quick person keeps the text cursor, also in Safari, and an impossible first MOT date is refused.
- **Many or very large calls (#388)** cannot stop the servers.
- **Fault places (#418):** an oil, coolant, battery or exhaust fault is marked at an end of the car only when the MOT text clearly gives it. Otherwise the pin is under the middle, and the page says that we could not tell. The plan is `docs/superpowers/plans/2026-12-29-fault-places.md`.

**Release checks (#405).** Choose a commit with both images in the Containers summary. See the [release check plan](../superpowers/plans/2026-12-29-release-images.md). The owner asked to "merge 434 and 444 then continue". The first weekly proposals include Docker (#451), Compose (#450) and NuGet (#453).

**Launch checks (#428).** The [driver report](https://github.com/olaheavy-dev/kerbscope/issues/424#issuecomment-8186522146) closed #424 with no confirmed driver fault. The merged repairs cover HTTP telemetry (#433), Git download limits (#435), icon colours (#438), live startup (#440) and the quick format check (#441). [The heading test](https://github.com/olaheavy-dev/kerbscope/pull/443) checks contrast even when axe cannot decide.

The [coverage report](../superpowers/plans/2026-12-29-coverage.md) ranks ten gaps and records how the tests caught each trial fault (#425). Run `make coverage-frontend` or `make coverage-backend` to see untested lines.

**[Weekly update proposals (#460)](../superpowers/plans/2026-12-30-weekly-proposals.md):** #474, #475 and #485 merged. Keep the tracing proposal separate until #186 clears.

## Open pull requests

- **Held back ([#187](https://github.com/olaheavy-dev/kerbscope/pull/187)):** ESLint 10, TypeScript 7 and the OpenTelemetry updates. The packages that use them do not support them yet. #186 lists what each waits for.

## Start of the next session

1. **Batch 3** is in progress. See the four parts under "Next, in order", and look at the open pull requests and branches first.
2. **Close batch 2** with one short summary for the owner: what merged, the pictures (the painted cars of #383 are for the owner to look at: "You choose, I review (Recommended)"), the new lines to read, and the choices that are left.
3. **Small repairs:** #432 (the quote window jumps in Safari), #459 (an engine leak at the rear), #431 (tests can run on an old build), #447 (a picture test misses a small change), #442, #462, #463 and #471.

## Next, in order

On 28 December 2026 the owner said "we can do all before launch", so every batch comes before launch.

1. **Batch 1, the chat ready for launch:** done ([plan](../superpowers/plans/2026-12-28-chat-ready.md)).
2. **Batch 2, safe to go online** (#256, [plan](../superpowers/plans/2026-12-28-batch-2-safe-online.md)): built. Two parts wait for later batches: the paid run of #282 goes with #278, and the delete buttons of #168 and the rest of #62 go with sign-in.
3. **Batch 3, watch it, and add finance and guides:**
   - Alerts (#263): the owner chose "UptimeRobot + Grafana (Recommended)" for #269. #266 with #355 is built: one log line for each fault, and a reference under a failed check. #513 gives the error box the look of the site next. Sending to Grafana waits for infra, and for its name on the Privacy page.
   - AI time and cost with Langfuse (#267): built (#484), and off. It sends the time, model, tokens, cost and result, and no question, answer or number plate. The owner approved its words, and they are on the Privacy page. Infra puts the key on the server. Before Grafana is connected, send it errors only, or change those words.
   - Finance check (#155): #156 to #158. Build from the approved [design](../design-review/2026-review/finance/NOTES.md). The owner approved its words on 29 December 2026 ("Approve as they are"). No lawyer has read them. The calculation, the API, the card and the window are built. People open it with "Finance offer" beside "Garage quote", or by asking about finance in the chat. The owner chose the button on 30 December 2026: "A: Add it beside Garage quote (Recommended)" (#522, [plan](../superpowers/plans/2026-12-30-finance-button.md)). [Plan of the check](../superpowers/plans/2026-12-29-finance-check.md).
   - Guides (#297): #292 is merged (#501). #293 to #296 are built. No lawyer has checked the words of #295. The owner chose the draft words of all four on 29 December 2026, "Build all four", and answered the questions about them on 30 December 2026.
4. **Batch 4, accounts:** #270 first, with a small trial of its package, then sign-in and saved cars (#160, #161). When sign-in opens, put this promise back on the Privacy page (#168): "the cars and questions that we save will stay until you delete them". #161 must settle what a saved car keeps, because records are kept for 24 hours at most.
5. **Batch 5, conversation:** #63 and the free part of #283 are built on the branch `feat/chat-memory-63`, and #487 on `feat/agent-framework`, which goes after it. Left: the paid part of #283 (how well the real AI understands a follow-up), then #284, and the trial of two ways to write answers (#278, with #282 and #285), about 100 questions for under £10. The owner says yes before any paid call.
6. **Batch 6, extras:** a quote from a photo or PDF (#145, which needs an example from the owner and a yes to its paid AI calls), running costs (#289), buying a full check (#233, needs a data supplier) and videos (#171: made before launch, posted after it).
7. **Launch:** the speed and accessibility check (#169), five people try it (#170), then open the site.

**Work for any agent.** Take an issue that nobody has claimed, and comment first.

- **Epic #428, faults before launch:** #355 goes with #266. The [defensive checks](https://github.com/olaheavy-dev/kerbscope/issues/423#issuecomment-8220518714) and [production limits plan](../superpowers/plans/2026-12-30-production-controls.md) cover part of #423. The independent security hunt remains open.
- **Epic #429, even spacing** (Antigravity): step 1 of #427 merged (#466). Step 2 is F10, F11 and F13 of the [report](../design-review/spacing-audit/REPORT.md), and it can start now. It changes most pictures, so start from the newest `main` and let nobody else change pages at the same time.

**Rules that stay in force**

- The full test run happens on GitHub, not on the owner's Mac before each push. The owner chose this on 30 December 2026: "Full run on GitHub only (Recommended)" (#532). What to run before a push is in `AGENTS.md`, under "Checks".
- Merge with `tools/queue-pr.sh`. Two worktrees can run browser tests at the same time with different ports, for example `E2E_PORT=7100` and `E2E_PORT=7200` ([plan](../superpowers/plans/2026-12-28-browser-ports.md)).
- After a change to a page, make its pictures again with `--update-snapshots=all`: the 1% allowance hides small changes (#447).
- Every feature is chat first: a short card, with the detail in a large window (#258). Home, About, Privacy and the guides stay pages. The price is on the home page (#527).
- The prices are built and switched off, in the price section of the home page. About and Privacy are built, and the footer does not link them yet. The owner's approved words are in. Fill the marked boxes that are left, then add the links and take away `robots`, so that search engines can find them.
- The quote matching is right on 61 of 120 unseen lines and claims too much on none of them (#216). A better score needs AI.
- For #237, CI must keep the pictures of a failed run. That changes a workflow, so the owner merges it.
- The videos are cartoon stories with AI voices that end in the real app. They use made-up cars, no government logos and facts from GOV.UK. Posting starts when the website is online.

## Blockers

- The public website waits for batches 3 to 6, for infra's part of #256, and for a name on the Privacy page.
- No test yet on a physical phone, in Firefox or with a screen reader (#421).
- The [Safari comparison test (#319)](https://github.com/olaheavy-dev/kerbscope/issues/319) timed out in separate runs of PR #317.

## Owner to-dos

**Most useful now**

- For #160: choose the service that sends sign-in emails, and set up sign-in with Google.
- For Privacy: decide which name says who runs the site. The words that you approved give an email address and no name (infra issue 250).

**When it suits**

- Dismiss code scanning alerts 13 and 14 as false alarms. Both are about `tools/measure-memory/Dockerfile`.
- Set a monthly spending limit of about $45 (£34) in the Anthropic account, as a second guard behind the £1 a day.
- Try one real new car privately, for #241. Keep its registration and the response out of the project.
- Add about 5 more plates to the private list: an electric car, a van, one under 3 years old, one from before 2006, and one off the road or untaxed.
- Check the name on the [trade mark register](https://www.gov.uk/search-for-trademark).
- If your own settings still set `Llm__Model` to Haiku 4.5, remove that line (#329). If they name the database, `ConnectionStrings:kerbside` is now `ConnectionStrings:kerbscope`.
- Choose a data supplier before any check is sold (#233).
- Watch the first video draft and say what to change (#172). Nothing is posted and no ad is paid for without the owner.
