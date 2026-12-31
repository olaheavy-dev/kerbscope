# Status & Handover

**Last updated:** 2026-12-31
**Repository:** https://github.com/olaheavy-dev/kerbscope (public)
**Current `main`:** see `git log origin/main`

Read `AGENTS.md` and `.claude/rules/kerbscope.md` first. This file says where the work stands and what comes next. Finished work has its details in its issue, its plan in `docs/superpowers/plans/` and the [decisions register](../decisions/README.md).

## Start of the next session

1. **The owner has answered the choices for accounts step 5** (the Save button and My cars), and approved the sentences and limits of the sign-in page. The answers are choices 11 to 18 in the [accounts plan](../superpowers/plans/2026-12-30-accounts.md#choices-for-the-owner). Steps 1 to 4 have merged, and sign-in is switched off.
2. **Build step 5 in three parts:** #584 (the API: short answer, colour, body shape and the limits on saved things), #585 (the limits on sign-in) and #586 (the Save button and My cars, after the other two). One point waits for #586: an answer that the page itself makes, such as similar cars or a quick recall answer, cannot be saved in a conversation yet. A new token has its own limit of 300 an hour for one visitor (#585).
3. **Beside it,** take a small fault from "Work for any agent".

## Open pull requests

| Pull request | What it does | What it waits for |
| --- | --- | --- |
| [#481](https://github.com/olaheavy-dev/kerbscope/pull/481) | Three package updates in the local development host only | The owner |
| [#509](https://github.com/olaheavy-dev/kerbscope/pull/509) | A new major version of the program that runs the backend tests | A look at its changes, then the owner |
| [#187](https://github.com/olaheavy-dev/kerbscope/pull/187) | TypeScript 6 and three OpenTelemetry packages | Held back until the packages that use them support them. #186 has the list, with ESLint 10 and TypeScript 7 |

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
| Livelier error box, quote and rights cards, answers in words, limits, viewing checklist and hello (#513 to #515) | #528, #541, #550 |
| Back from a chat returns to the page before, and the chat is kept (#526) | #542 |
| The old quote answer stays after a change, marked as old (#517) | #543 |
| A check that refuses a number plate of a real car (#548) | #549 |
| Repairs: old builds, an engine leak at the rear, focus in 3D, the quote window in Safari, small faults of the 3D cars | #495, #496, #497, #498, #504, #523 |
| Even spacing, step 2 (#427) | #486 |
| Tests that failed now and then (#508, #531, #536, #553) | #507, #521, #534, #547, #554 |
| Packages, update settings, memory check, the rule for test runs | #485, #500, #512, #533 |

## Merged in the night of 30 to 31 December 2026

The owner said for this night: "Merges should be automatic in unattended".

| Part | Pull requests |
| --- | --- |
| Accounts step 1: save a car, and save a conversation | #562, #566 |
| Accounts step 2: list, open and delete saved cars | #570 |
| Accounts step 3: check Neon's sign-in token, switched off (#568) | #575 |
| Accounts step 4: the sign-in page, switched off (#567) | #579 |
| The owner's choices for accounts | #558, #561 |
| The web server stays calm when nobody reads its log, and one log line has a limit (#502, #503) | #569, #571 |
| The car card fits a narrow phone with very large text (#530) | #574 |
| Journeys refuse an old API build (#490) | #573 |
| Picture tests fail on an old colour or a missing icon (#447) | #582 |
| One clock for the whole answer (#493) | #581 |
| A security update for a tool of our checks (#576) | #578 |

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
- **Answers:** a small AI chooses the specialist and the facts, and our code writes each sentence (decisions [0006](../decisions/0006-warnings-first-answers.md) and [0010](../decisions/0010-microsoft-agent-framework.md)). The chat uses the last 3 questions of the open chat ([plan](../superpowers/plans/2026-12-30-chat-memory.md)). It answers only questions about buying and owning a used car (#288).
- **Guides (#297):** all five are on `main`, with links in the header and the footer. No lawyer has read the words of #295. The owner knew this when they answered the questions about them.
- **Limits:** £1 a day for the AI, for everybody together (#280). Limits for each visitor (#62, #381). A shared limit for DVLA and DVSA (#277).
- **Privacy:** no number plate in an address, a log or a trace. Records from DVLA and DVSA stay for 24 hours at most (#168). When a person saves a car, our short result stays until they delete it: plate, make and model, colour and body shape, short answer, MOT end date and the day.
- **Safe to go online (#256):** the app runs in containers, the images are public, and the database tables change in a separate step. A live server with an AI key and no database does not start. Outside development and testing, a server without DVLA and DVSA keys does not start either (#314).
- **Built and switched off:** paid checks (#233), Langfuse (#267), and `/mcp` on the live site (#62).
- **Tests of the AI:** `make evals` scores search and is free. `make evals-paid` costs money, stops at 15p, and needs the owner's yes each time. The last paid run chose the right specialist for 99 of 100 unseen questions (28 December 2026).

## Next, in order

On 28 December 2026 the owner said "we can do all before launch", so every batch comes before launch. Batches 1 and 2 are done ([plan 1](../superpowers/plans/2026-12-28-chat-ready.md), [plan 2](../superpowers/plans/2026-12-28-batch-2-safe-online.md)), apart from the parts of batch 2 that are named below.

1. **Finish batch 3, watch it, and add finance and guides:**
   - **Finance card (#551):** it looks flat beside the new cards. Draw options for the owner first. The owner also chooses if the replies to a hello and to a question about something else get a Finance button.
   - **Alerts (#263, #269):** the owner chose "UptimeRobot + Grafana (Recommended)". Sending to Grafana waits for infra. Send it errors only, or change the words on the Privacy page first.
   - **Langfuse (#267):** infra puts the key on the server, then check the first record.
2. **Words that need the owner.** #525 and #539 also ask for a law adviser:
   - **#525:** the rights check and the letter to the dealer leave out points that the guide on returning a car explains.
   - **#539:** plain English for the 19 source passages that the chat shows.
   - **#483:** two sentences in our law notes are less exact than the Act.
   - **#524:** the engine number on the viewing checklist. **#540:** a name in the credits.
3. **Batch 4, accounts (#160, #161, #270):** the [plan](../superpowers/plans/2026-12-30-accounts.md) has the result of the token trial, seven steps and the owner's choices. Steps 1 to 4 have merged, and step 5 is #584, #585 and #586. Every choice is answered except choice 10, the privacy words: check Neon's own sign-in token with NSec, stay with Neon's sign-in, keep our short result for a saved car, send emails with Resend, use Neon's web package, open My cars in a window over the chat, delete the Neon account with a small job every few minutes, keep `/mcp` off, and the choices for step 5 and the limits. The three packages for the token are approved. The trial's code is not in the repository. The delete buttons (#168) and the rest of #62 are in this batch.
4. **Batch 5, conversation:** the memory (#63) and Microsoft Agent Framework (#487) have merged. #488 keeps the fault code in "is that dangerous?", and the free part of #283 is done ([plan](../superpowers/plans/2026-12-31-whole-conversations.md)). It showed that our own code loses the subject in 21 of 28 follow-ups, whatever the AI does. Left, in this order: a separate block "About your earlier question" (the owner chooses from pictures), then the paid run of #283 on that design, and query rewriting only if that still fails too often. Also left: #284, and the trial of two ways to write answers (#278, with the paid run of #282, and #285). That is about 100 questions for under £10. **The owner says yes before any paid call.**
5. **Batch 6, extras:** a quote from a photo or PDF (#145, which needs an example from the owner and a yes to its paid AI calls), running costs (#289), buying a full check (#233, which needs a data supplier) and videos (#171, made before launch and posted after it).
6. **Launch:** the independent security assessment ([#603](https://github.com/olaheavy-dev/kerbscope/issues/603)), the speed and accessibility check (#169), five people try it (#170), then open the site.
7. **No place in the order yet:** our cards inside other AI apps (#516). It comes after #62, and the owner gives it a place.

## Work for any agent

Take an issue that nobody has claimed, and comment first.

- **Launch reviews (#599):** the [defensive review](../reviews/launch-defensive-review.md) records the #423 and #428 handover. The remaining assessment is #603. The owner assigned #600, #580 after #595 merges, #319 and #237 to the same session, in that order.
- **Epic #429, even spacing:** both steps have merged (#466, #486). Look at the pages once more, then close it.

## Rules that stay in force

- **Check an older clone before you work in it.** On 30 December 2026 the owner replaced the history of `main` from 14 December on, to take number plates out of old commit messages (#555). The files are the same, and those commits have new numbers. A clone is current if `git merge-base --is-ancestor 15926a74 main` succeeds. If it fails, the simplest way is a fresh clone. To keep the old one:
  1. Save your own work first. Commit it, and put commits that are only on `main` on a branch: `git branch my-work main`.
  2. Run `git fetch origin`, then `git switch main`, then `git reset --keep origin/main`. Do not use `git pull`: it can join the two histories.
  3. Never push or merge a branch from before, because it would bring the old commits back. Make a new branch from the new `main`, and copy only your own commits to it with `git cherry-pick`.
- The full test run happens on GitHub, not on the owner's Mac before each push. What to run before a push is in `AGENTS.md`, under "Checks".
- Advice, not a rule: on the owner's Mac, run one heavy job at a time (browser tests, Docker or a build), and commit often. The Mac crashed on 30 December 2026 while several ran at once, and we do not know the exact cause.
- Merge with `tools/queue-pr.sh`. Each worktree that runs browser tests uses its own port, for example `E2E_PORT=7100` ([plan](../superpowers/plans/2026-12-28-browser-ports.md)).
- After a change to a page, make its pictures again with `make screenshots-frontend`: it writes every picture that differs at all, also by less than a picture test allows.
- Show the owner pictures of the options before you build a new look.
- Made-up cars are for development and tests only. The one exception is the example on the home page. A sample plate has an I among its last three letters (#137).
- No page links to About and Privacy yet. When the marked boxes on Privacy are filled, add the links in the footer and take away `robots`, so that search engines can find them.
- When sign-in opens, put this promise back on the Privacy page (#168): "the cars and questions that we save will stay until you delete them".
- The quote matching is right on 61 of 120 unseen lines and claims too much on none of them (#216). A better score needs AI.
- For #237, CI must keep the pictures of a failed run. That changes a workflow, so the owner merges it.
- The videos are cartoon stories with AI voices that end in the real app. They use made-up cars, no government logos and facts from GOV.UK. Posting starts when the website is online.

## Blockers

- **Do not launch before [#603](https://github.com/olaheavy-dev/kerbscope/issues/603) is cleared.** The owner reviews the independent assessment and confirms no serious finding remains.

- **The public website** waits for batches 3 to 6, for infra's part of #256, and for the words that are still missing on the Privacy page.
- **Batch 4:** step 5 waits for nothing from the owner. Step 7 waits for choice 10, the privacy words, and a real sign-in waits for infra (the plan lists what).
- **New legal words** (#525 and #539) wait for the owner, and both issues ask for a law adviser. #483 waits for the owner. The finance check (#155) does not wait: the owner chose "Approve as they are", and no lawyer has read it.
- **No test yet** on a physical phone, in Firefox or with a screen reader (#421).

## Owner to-dos

**Most useful now**

- Run `make install` once on each other computer that you use for this project, for the new git hook. This is done on your Mac, and GitHub now requires the number plate check.
- Accounts: set up sign-in with Google in infra. The email account exists already and is shared, so sign-in sends at most 80 emails a day and 2,400 a month (#591). Approve the privacy words later, after the test on Neon ([choice 10](../superpowers/plans/2026-12-30-accounts.md#choices-for-the-owner)). They must name the colour and body shape of a saved car.
- For infra: give the app's database role one more right before the release with #587, or the server does not start: `GRANT DELETE ON public.vehicle_case_runs TO <app_role>;` ([The app's role](../DATABASE.md#the-apps-role)).
- For Privacy: decide which name says who runs the site, and if a postal address goes with it. The page has eight marked boxes that are still to write.
- Find a law adviser for the new words of #525 and #539. Decide if they also read the guide on returning a car (#295).

**To read or choose**

- New words that you have not read: the info texts in the guide on MOT results, the labels in the drawings of the other four guides, the button "Back to your chat" (#526), and three notes in the garage quote (#517): "From before your change", "Choose "Change the quote", then press "Check the quote"." and "The quote has changed. Check it again before you copy this message."
- Look at the painted cars (#383): "You choose, I review (Recommended)".
- The words of the rights check and the dealer letter (#525), the source passages in plain English (#539), and two sentences in our law notes (#483).
- The name in the credits (#540), the engine number (#524), and the finance card (#551).
- Choose how the block "About your earlier question" looks, from pictures. The paid test of whole conversations (#283) is ready and waits for that block. Then say yes or no to its price: likely 1.7p and at most 10p before VAT for today's requests, to be worked out again.
- Choose if the Privacy page names each service in one short list, the AI provider included (#564). Other pages say "an AI provider".
- Choose a new tool that writes the API's types, because ours is no longer maintained (#577). An agent compares the free ones first.
- Make the build of the Docker images a required check on GitHub. It is a repository setting.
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
