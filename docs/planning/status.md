# Status & Handover

**Last updated:** 2026-12-30
**Repository:** https://github.com/olaheavy-dev/kerbscope (public)
**Current `main`:** see `git log origin/main`

Read `AGENTS.md` and `.claude/rules/kerbscope.md` first. This file says where the work stands and what comes next. Finished work has its details in its issue, its plan in `docs/superpowers/plans/` and the [decisions register](../decisions/README.md).

## Start of the next session

1. **Finish the open pull requests** in the table below: #542, #543, #549 and #550.
2. **After #549 has merged,** the owner runs `make repo-settings`, and each computer that is used for this project runs `make install` once (see "Owner to-dos").
3. **Ask the owner the first three choices of batch 4,** the [accounts plan](../superpowers/plans/2026-12-30-accounts.md). Nothing in that plan is approved yet, and its steps 1 to 3 need them.
4. **While you wait for answers,** take a small fault from "Work for any agent".

## Open pull requests

| Pull request | What it does | What it waits for |
| --- | --- | --- |
| [#542](https://github.com/olaheavy-dev/kerbscope/pull/542) (#526) | Back from a chat returns to the home page, and the conversation is kept | Checks and review |
| [#543](https://github.com/olaheavy-dev/kerbscope/pull/543) (#517) | After a change, the old quote answer stays and is marked as old | Checks and review |
| [#549](https://github.com/olaheavy-dev/kerbscope/pull/549) (#548) | Refuses a number plate that could belong to a real car, in files, commit messages and pull requests | The merge. The owner said "Yes, merge it (Recommended)" |
| [#550](https://github.com/olaheavy-dev/kerbscope/pull/550) (#515) | A road for the viewing checklist, and a livelier reply to a hello | Checks and review |
| [#481](https://github.com/olaheavy-dev/kerbscope/pull/481) | Three package updates in the local development host only | The owner |
| [#509](https://github.com/olaheavy-dev/kerbscope/pull/509) | A new major version of the program that runs the backend tests | A look at its changes, then the owner |
| [#187](https://github.com/olaheavy-dev/kerbscope/pull/187) | ESLint 10, TypeScript 7 and OpenTelemetry | Held back until the packages that use them support them (#186) |

## Merged in this batch, 29 and 30 December 2026

| Part | Pull requests |
| --- | --- |
| Conversation memory, always on (#63) | #492 |
| Both AI calls on Microsoft Agent Framework (#487) | #505 |
| AI time and cost with Langfuse, built and switched off (#267) | #484 |
| Browser errors in the log, and a reference under a failed check (#266, #355) | #518 |
| Finance check: the calculation, the card and window, the home page button (#156 to #158, #522) | #479, #519, #537 |
| The five guides (#292 to #296) | #501, #520, #529, #535, #538 |
| Approved words on About and Privacy | #510 |
| How answers are made, and the price, on the home page (#527) | #546 |
| Livelier error box, quote and rights cards, answers in words and limits (#513, #514) | #528, #541 |
| Repairs: old builds, an engine leak at the rear, focus in 3D, the quote window in Safari, small faults of the 3D cars | #495, #496, #497, #498, #504, #523 |
| Even spacing, step 2 (#427) | #486 |
| Tests that failed now and then (#508, #531, #536) | #507, #521, #534, #547 |
| Packages, update settings, memory check, the rule for test runs | #485, #500, #512, #533 |

## The owner's choices of 30 December 2026

The register has the choices about chat memory, the finance button and the home page. The others, in the owner's words:

| About | The owner's words |
| --- | --- |
| The AI framework ([decision 0010](../decisions/0010-microsoft-agent-framework.md)) | "Please use MAF" |
| Where the full tests run (#532) | "Full run on GitHub only (Recommended)" |
| How a guide ends: a link, with no second box for a plate | "Should the guide not just link to the home page instead of another text box" |
| Corrections to the guide on returning a car (#295) | "All 13 (Recommended)", "Use the corrected sentence (Recommended)" and, for faults after 6 months, "Correct it (Recommended)" |
| The guide on garage bills (#296) | "Add the line (Recommended)", for England, Scotland and Wales, and "Total (Recommended)" in place of "sums" |
| The guide on viewing a car (#294) | "Use the new sentence (Recommended)" |
| The free list on the home page, and the advice to get a check from another company | "Add "Finance offer check" (Recommended)" and "Add it under "Not checked" (Recommended)" |
| The error box (#513) | "A: Broken-down car (Recommended)" |
| Which flat parts of the chat to redraw | "All five, in two steps (Recommended)" |
| Quote and rights cards, answers in words, limits (#514) | "A: Drawing from the tour (Recommended)", "A: Answer on a blue panel (Recommended)", "A: Traffic light and night (Recommended)" |
| Viewing checklist, and the reply to a hello (#515) | "A: Car on the road (Recommended)", "A: Drawing and buttons (Recommended)" |
| An old quote answer after a change (#517) | "Keep it, marked as old (Recommended)" |

## What works today

- **The chat is the product (#258).** The home page is one chat with one box, for a number plate or a question. Each feature is a short card, with the detail in a large window. Home, About, Privacy and the guides are pages. The old addresses `/quote`, `/rights`, `/compare` and `/pricing` lead to the right place.
- **Checks in the chat:** a car with its MOT items in pictures and 3D, safety recalls, similar cars, two cars side by side, a report card to save, a garage quote with a message to the garage, buyer rights with a letter to the dealer, and a PCP or hire purchase offer.
- **Answers:** a small AI chooses the specialist and the facts, and our code writes each sentence (decisions [0005](../decisions/0005-checked-facts-answers.md), [0006](../decisions/0006-warnings-first-answers.md) and [0010](../decisions/0010-microsoft-agent-framework.md)). The chat uses the last 3 questions of the open chat ([plan](../superpowers/plans/2026-12-30-chat-memory.md)). It answers only questions about buying and owning a used car (#288).
- **Guides (#297):** all five are on `main`, with links in the header and the footer. A law adviser still has to read #295 before launch.
- **Limits:** £1 a day for the AI, for everybody together (#280). Limits for each visitor (#62, #381). A shared limit for DVLA and DVSA (#277).
- **Privacy:** no number plate in an address, a log or a trace. Records from DVLA and DVSA stay for 24 hours at most (#168).
- **Safe to go online (#256):** the app runs in containers, the images are public, and the database tables change in a separate step. A live server with an AI key and no database does not start. Outside development and testing, a server without DVLA and DVSA keys does not start either (#314).
- **Built and switched off:** paid checks (#233), Langfuse (#267), and `/mcp` on the live site (#62).
- **Tests of the AI:** `make evals` scores search and is free. `make evals-paid` costs money, stops at 15p, and needs the owner's yes each time. The last paid run chose the right specialist for 99 of 100 unseen questions (28 December 2026).

## Next, in order

On 28 December 2026 the owner said "we can do all before launch", so every batch comes before launch. Batches 1 and 2 are done ([plan 1](../superpowers/plans/2026-12-28-chat-ready.md), [plan 2](../superpowers/plans/2026-12-28-batch-2-safe-online.md)), apart from the parts of batch 2 that are named below.

1. **Finish batch 3, watch it, and add finance and guides:**
   - The open pull requests above.
   - **Finance card (#551):** it looks flat beside the new cards. Draw options for the owner first. The owner also chooses if the replies to a hello and to a question about something else get a Finance button.
   - **Alerts (#263, #269):** the owner chose "UptimeRobot + Grafana (Recommended)". Sending to Grafana waits for infra. Send it errors only, or change the words on the Privacy page first.
   - **Langfuse (#267):** infra puts the key on the server, then check the first record.
2. **Words that need the owner, and a law adviser where they are about the law:**
   - **#525:** the rights check and the letter to the dealer leave out points that the guide on returning a car explains.
   - **#539:** plain English for the 19 source passages that the chat shows.
   - **#483:** two sentences in our law notes are less exact than the Act.
   - **#524:** the engine number on the viewing checklist. **#540:** a name in the credits.
3. **Batch 4, accounts (#160, #161, #270):** the [plan](../superpowers/plans/2026-12-30-accounts.md) has the result of the token trial, seven steps and ten choices for the owner. The trial worked, and it needs new packages that are not approved. The trial's code is not in the repository. The delete buttons (#168) and the rest of #62 are in this batch.
4. **Batch 5, conversation:** the memory (#63) and Microsoft Agent Framework (#487) have merged. Left: the paid part of #283 (how well the real AI understands a follow-up), #284, and the trial of two ways to write answers (#278, with the paid run of #282, and #285). That is about 100 questions for under £10. **The owner says yes before any paid call.**
5. **Batch 6, extras:** a quote from a photo or PDF (#145, which needs an example from the owner and a yes to its paid AI calls), running costs (#289), buying a full check (#233, which needs a data supplier) and videos (#171, made before launch and posted after it).
6. **Launch:** the security hunt (#423), the speed and accessibility check (#169), five people try it (#170), then open the site.
7. **No place in the order yet:** our cards inside other AI apps (#516). It comes after #62, and the owner gives it a place.

## Work for any agent

Take an issue that nobody has claimed, and comment first.

- **Small faults that people can see:** #544 (the finance card names a button that it does not have), #545 (the rights window says that it could not check when it is a limit), #530 (the car card scrolls sideways on a narrow phone with very large text), #488 (a follow-up loses the fault code).
- **Server faults:** #502 (the web server uses a full core when its log is closed), #503 (one log line has no limit).
- **Tests:** #447 (a picture test misses a small change), #490 (journeys can run on an old API build), #493 (some code ignores the clock that tests set), #237 and #319 (tests that failed now and then).
- **Epic #428, faults before launch:** the bug hunt is done (#424). Part of #423 is covered by the [defensive checks](https://github.com/olaheavy-dev/kerbscope/issues/423#issuecomment-8220518714) and the [production limits plan](../superpowers/plans/2026-12-30-production-controls.md). The independent security hunt remains.
- **Epic #429, even spacing:** both steps have merged (#466, #486). Look at the pages once more, then close it.

## Rules that stay in force

- The full test run happens on GitHub, not on the owner's Mac before each push. What to run before a push is in `AGENTS.md`, under "Checks".
- On the owner's Mac, run one heavy job at a time (browser tests, Docker or a build). Too many at once can crash it, and work that is not committed is lost. Commit often.
- Merge with `tools/queue-pr.sh`. Each worktree that runs browser tests uses its own port, for example `E2E_PORT=7100` ([plan](../superpowers/plans/2026-12-28-browser-ports.md)).
- After a change to a page, make its pictures again with `--update-snapshots=all`: the 1% allowance hides small changes (#447).
- Show the owner pictures of the options before you build a new look.
- Made-up cars are for development and tests only. The one exception is the example on the home page. A sample plate has an I among its last three letters (#137).
- No page links to About and Privacy yet. When the marked boxes on Privacy are filled, add the links in the footer and take away `robots`, so that search engines can find them.
- When sign-in opens, put this promise back on the Privacy page (#168): "the cars and questions that we save will stay until you delete them".
- The quote matching is right on 61 of 120 unseen lines and claims too much on none of them (#216). A better score needs AI.
- For #237, CI must keep the pictures of a failed run. That changes a workflow, so the owner merges it.
- The videos are cartoon stories with AI voices that end in the real app. They use made-up cars, no government logos and facts from GOV.UK. Posting starts when the website is online.

## Blockers

- **The public website** waits for batches 3 to 6, for infra's part of #256, and for the words that are still missing on the Privacy page.
- **Batch 4** waits for the owner's choices, and later for infra (the plan lists what).
- **The legal and money words** wait for a law adviser before launch: the guide on returning a car (#295), the finance check (#155), and the new words of #525 and #539.
- **No test yet** on a physical phone, in Firefox or with a screen reader (#421).

## Owner to-dos

**Most useful now**

- After #549 has merged: run `make repo-settings`, so that GitHub requires the new number plate check. Then run `make install` once on each computer, for the new git hook. Keep this order. If the rule comes first, every pull request waits for a check that does not exist.
- Answer the [ten choices for accounts](../superpowers/plans/2026-12-30-accounts.md#choices-for-the-owner). Choices 1 to 3 let the work start: the packages, staying with Neon's sign-in, and what a saved car keeps. Set up sign-in with Google when step 4 is near.
- For Privacy: decide which name says who runs the site, and if a postal address goes with it. The page has eight marked boxes that are still to write.
- Find a law adviser to read the words named under "Blockers".

**To read or choose**

- New words that you have not read: the info texts in the guide on MOT results, the labels in the drawings of the other four guides, and the button "Back to your chat" (#542).
- Look at the painted cars (#383): "You choose, I review (Recommended)".
- The name in the credits (#540), the engine number (#524), and the finance card (#551).
- Say yes or no to a paid test of real follow-up questions (#283).
- Pull requests #481 and #509.

**When it suits**

- Dismiss code scanning alerts 13 and 14 as false alarms. Both are about `tools/measure-memory/Dockerfile`.
- Set a monthly spending limit of about $45 (£34) in the Anthropic account, as a second guard behind the £1 a day.
- Try one real new car privately, for #241. Keep its registration and the response out of the project.
- Add about 5 more plates to the private list: an electric car, a van, one under 3 years old, one from before 2006, and one off the road or untaxed.
- Check the name on the [trade mark register](https://www.gov.uk/search-for-trademark).
- If your own settings still set `Llm__Model` to Haiku 4.5, remove that line (#329). If they name the database, `ConnectionStrings:kerbside` is now `ConnectionStrings:kerbscope`.
- Choose a data supplier before any check is sold (#233).
- Watch the first video draft and say what to change (#172). Nothing is posted and no ad is paid for without you.
