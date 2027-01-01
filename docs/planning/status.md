# Status & Handover

**Last updated:** 2027-01-01
**Repository:** https://github.com/olaheavy-dev/kerbscope (public)
**Current `main`:** see `git log origin/main`

Read `AGENTS.md` and `.claude/rules/kerbscope.md` first. This file says where the work stands and what comes next. Finished work has its details in its issue, its plan in `docs/superpowers/plans/` and the [decisions register](../decisions/README.md).

## Start of the next session

The batch of 31 December 2026 is finished. The owner set this order for the next one:

1. **Steady and faster tests ([#646](https://github.com/olaheavy-dev/kerbscope/issues/646)).** The first step is done (#648): GitHub ran 4 groups for Chrome, 4 for Safari and 2 for the backend. A run then took 9 to 11 minutes, and a change about 20 minutes to reach `main`, because all the tests run on the pull request and again in the merge queue. On 1 January 2027 the owner chose "6 groups each (Recommended)": 6 groups for Chrome and 6 for Safari ([plan](../superpowers/plans/2027-01-01-six-browser-groups.md)). It merged as #656. Two runs took 9.3 and 9.4 minutes, not the 7 to 8 of the estimate. One group, Chrome 5/6, took 9.1 and 9.2 minutes and decides the time of a run, and the other 11 took 4.3 to 7.7 minutes: Playwright gives whole files to a group in their order, and the slow files of the phone size came into one group. No group waited for a free machine, with 23 jobs at once. So the owner chose groups of even time, with "Playwright's weights (Recommended)": `mk/ci.mk` gives each group its number of tests ([plan](../superpowers/plans/2027-01-01-even-browser-groups.md)). Two runs with them took 8.6 and 8.0 minutes, so they save about a minute, and not the two of the estimate: the time of a test file changes from run to run with the machine that GitHub gives a group. Work the numbers out again, as the plan says, only when the same group is clearly slower than the others in several runs. The unsteady tests, on 1 January 2027: the slow connection test (#615) is fixed, its wait now runs on a clock that the test moves. The one in `FinanceCard.test.tsx` was a time limit on a computer that stood still, and the owner chose "Write it down, change nothing (Recommended)". The dark Chromium hang (#621) has no cause yet: the owner chose "Catch it next time (Recommended)", so a browser test that runs out of time now writes lines that start with `[stuck]` to the job log (`frontend/e2e/when-stuck.ts`). Read them at the next hang. The time of each job is measured and is in #646, with more ways to make it shorter that wait for the owner: all the tests once, three browser workers on a machine, and one build that the groups share. The aim is 10 minutes from a push to `main`. The issue has the ways to get there. Changes to workflows wait for the owner.
2. **"Is that dangerous?" on its own must find no rule ([#620](https://github.com/olaheavy-dev/kerbscope/issues/620)).** Today it can find the rule on worn brake discs, which can read as an all clear.
3. **A full RAG system in place of today's search ([#645](https://github.com/olaheavy-dev/kerbscope/issues/645)),** before launch and after the tests are steady. The owner said "I think we need embeddings for this this method was never going to work", "A proper system", and chose "After the unsteady tests". Write the design first, for the owner to approve: rewrite a follow-up so that it says what it is about, search by meaning and by words, put the best passage first, show only our checked text, and say so when nothing fits. It names the free and paid choices with their memory, cost and privacy. It replaces today's search only if it finds more on the same questions and loses no safety answer.

**Then the batch "Accounts and security":**

4. **A real sign-in with the owner,** in one session of about 20 minutes, on Neon's test branch: email link, Google, saving, My cars, coming back, deleting, signing out. The [accounts plan](../superpowers/plans/2026-12-30-accounts.md#what-waits-for-infra) lists the settings. The owner chose "When My cars is ready (Recommended)", and it is. It still waits for infra's settings: if they are not ready, start with item 5.
5. **The security check ([#603](https://github.com/olaheavy-dev/kerbscope/issues/603)),** by a fresh reviewer on a local copy with made-up cars. What it finds goes to the owner in private, never in this repository.
6. **Delete my account** (step 6 of the accounts plan), then the last words for the Privacy page (choice 10) and step 7. Then the reviewer checks what changed since item 5, before #603 is cleared.

## Open pull requests

| Pull request | What it does | What it waits for |
| --- | --- | --- |
| [#481](https://github.com/olaheavy-dev/kerbscope/pull/481) | Three package updates in the local development host only | The owner |
| [#509](https://github.com/olaheavy-dev/kerbscope/pull/509) | A new major version of the program that runs the backend tests | A look at its changes, then the owner |
| [#187](https://github.com/olaheavy-dev/kerbscope/pull/187) | TypeScript 6 and three OpenTelemetry packages | Held back until the packages that use them support them. #186 has the list, with ESLint 10 and TypeScript 7 |
| [#637](https://github.com/olaheavy-dev/kerbscope/pull/637) | A report on five pretend buyers | Do not merge it: #636 has the newer report. The agent that opened it can close it |

## Merged on 1 January 2027

| Part | Pull requests |
| --- | --- |
| The slow connection test is steady (#615), the C# check needs a fresh Release build and runs before a push with C# changes, and a browser test that runs out of time writes `[stuck]` lines (#621) | #655 |
| The browser tests run in 6 groups for each browser (#646) | #656 |

## Merged on 31 December 2026

| Part | Pull requests |
| --- | --- |
| Accounts step 5: a short answer with each saved car, limits, deleting one conversation, the Save button and My cars (#584 to #587). Sign-in is still switched off | #588, #589, #592, #595, #629 |
| Plain words first in answers from our sources, with "Read the full rule" (#539, #626) | #631, #644, #651 |
| A follow-up keeps the fault code, and the fact about the earlier question comes first (#488, #590) | #594, #650 |
| The finance card as a road (#551) | #628 |
| A question that is too long keeps all its words, and the box says so (#634) | #643 |
| Corrected law notes, the date in the letter, clean air zones and write-offs (#593, #605, #606) | #598, #622, #624 |
| Very large letters, and the picture switch of the 3D car | #627, #639, #641 |
| Checks before launch: official rules, the words for visitors, five sample buyers, the review method, speed and accessibility (#599) | #604, #607, #613, #616, #635, #636, #642 |
| One clock in the backend (#580), failure pictures in CI (#237), where business plans go (#623) | #614, #619, #625 |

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

## The owner's choices of 31 December 2026

The issues have them word for word, and the register has the ones that change the order of the work.

| About | Where |
| --- | --- |
| All plain words for the 20 source passages. New words must be right for the whole UK: "Make sure they all in the context of the uk" | #539 |
| The earlier fact first, "D: Earlier fact first (Recommended)", its sentence and its labels | #590 |
| The Save button, My cars, its sentences, and "Keep the ticks (Recommended)" at sign-out | #586, accounts plan |
| The finance card, "B: The agreement as a road (Recommended)", and a Finance button in the replies to a hello and to a question about something else | #551 |
| Keep both tools that write the API's types, "Keep both for now (Recommended)". Move to Kubb on a security warning or with TypeScript 6 | #577 |
| Each service in one short list on the Privacy page only, "On the Privacy page only (Recommended)" | #564 |
| GitHub runs the tests in more groups at the same time, and a check refuses a group that no required check looks at | #648 |
| The tax amounts show until 31 March 2027 and then stop by themselves. Check the new rates each March | #539 |

## What works today

- **The chat is the product (#258).** The home page is one chat with one box, for a number plate or a question. Each feature is a short card, with the detail in a large window. Home, About, Privacy and the guides are pages. The old addresses `/quote`, `/rights`, `/compare` and `/pricing` lead to the right place.
- **Checks in the chat:** a car with its MOT items in pictures and 3D, safety recalls, similar cars, two cars side by side, a report card to save, a garage quote with a message to the garage, buyer rights with a letter to the dealer, and a PCP or hire purchase offer.
- **Answers:** a small AI chooses the specialist and the facts, and our code writes each sentence (decisions [0006](../decisions/0006-warnings-first-answers.md) and [0010](../decisions/0010-microsoft-agent-framework.md)). The chat uses the last 3 questions of the open chat ([plan](../superpowers/plans/2026-12-30-chat-memory.md)). It answers only questions about buying and owning a used car (#288).
- **Search:** our own code finds a passage by its words and by similar spelling. There are no embeddings yet (#645). The website shows the plain words for MOT defects, road tax, zones, write-offs and garage quotes. **The words for buyer rights, finance, buying online and complaints do not show there yet:** the rights card answers those questions, and only `/mcp`, which is off, can return the passages. If the rights card should show them is a choice for the owner (#525).
- **Follow-ups:** the fact about the earlier question comes first only when the new question clearly points back and nothing else came between. It helps in 4 of our 11 test messages. The earlier warning also stays when the new answer shows another part of the same rule. That is on purpose: a looser rule hid safety answers (#590).
- **Guides (#297):** all five are on `main`, with links in the header and the footer. No lawyer has read the words of #295. The owner knew this when they answered the questions about them.
- **Limits:** £1 a day for the AI, for everybody together (#280). Limits for each visitor (#62, #381). A shared limit for DVLA and DVSA (#277).
- **Privacy:** no number plate in an address, a log or a trace. Records from DVLA and DVSA stay for 24 hours at most (#168). When a person saves a car, our short result stays until they delete it: plate, make and model, colour and body shape, short answer, MOT end date and the day.
- **Safe to go online (#256):** the app runs in containers, the images are public, and the database tables change in a separate step. A live server with an AI key and no database does not start. Outside development and testing, a server without DVLA and DVSA keys does not start either (#314).
- **Built and switched off:** sign-in with saving and My cars (#160), paid checks (#233), Langfuse (#267), and `/mcp` on the live site (#62).
- **Tests of the AI:** `make evals` scores search and is free. `make evals-paid` costs money, stops at 15p, and needs the owner's yes each time. The last paid run chose the right specialist for 99 of 100 unseen questions (28 December 2026).

## Next, in order

"Start of the next session" has the next steps: three short tasks, then "Accounts and security". After that, one batch is left before launch.

1. **Accounts and security,** as above.
2. **Launch:**
   - **Alerts (#263, #269):** the owner chose "UptimeRobot + Grafana (Recommended)". Sending to Grafana waits for infra. Send it errors only, or change the words on the Privacy page first.
   - **Langfuse (#267):** infra puts the key on the server, then check the first record.
   - **The words that are still missing on the Privacy page** (#564), and the rights check (#525, #618).
   - **Look at how pictures are sent to the browser (#649), and five people try the site (#170).** The speed and accessibility check is done, with [good results](../reviews/speed-and-accessibility.md) (#169). Then open the site.

**Conversation tests that cost money** wait for the owner's yes each time: whole conversations (#283), then #278, #282 and #285. The [plan of #283](../superpowers/plans/2026-12-31-whole-conversations.md) says likely 1.7p before VAT, for the design before the strict rule, and the run stops at 10p. Work it out again first. It cannot pass its old mark any more, because the strict rule helps in fewer cases on purpose. Set a new mark first.

**After launch** ("Yes move to after launch"): a quote from a photo or PDF (#145), running costs (#289) and buying a full check (#233). Videos (#171) are made beside the work and posted after launch.

**No place in the order yet:** our cards inside other AI apps (#516), after #62, and two specialists for one question (#284).

## Work for any agent

Take an issue that nobody has claimed, and comment first.

- **Launch reviews (#599):** the [defensive review](../reviews/launch-defensive-review.md) records the #423 and #428 handover. The remaining assessment is #603. The other checks are done, and #599 is closed.
- **Small test tasks:** #609, #610, #611 and #612 add tests at exact limits.
- **Small faults:** #608, #630, #647 and #649.
- **Epic #429, even spacing:** both steps have merged (#466, #486). Look at the pages once more, then close it.

## Rules that stay in force

- **Business plans go in a private repository** (31 December 2026, #623): `olaheavy-dev/kerbscope-business`. Rule 10 in `.claude/rules/kerbscope.md` says what goes there and how to point to it.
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
- Before a push with C# changes, run `dotnet build backend/Kerbscope.slnx --configuration Release`, then `tools/inspect-backend.sh`. GitHub runs it, and `make check-fast` does not. The pre-push hook runs both for a push with C# changes, which the owner chose on 1 January 2027: "Pre-push only, C# changes (Recommended)". Without a fresh Release build the script stops and says what to run (#646).
- When sign-in opens, put this promise back on the Privacy page (#168): "the cars and questions that we save will stay until you delete them".
- The quote matching is right on 61 of 120 unseen lines and claims too much on none of them (#216). A better score needs AI.
- The videos are cartoon stories with AI voices that end in the real app. They use made-up cars, no government logos and facts from GOV.UK. Posting starts when the website is online.

## Blockers

- **Do not launch before [#603](https://github.com/olaheavy-dev/kerbscope/issues/603) is cleared.** The owner reviews the independent assessment and confirms no serious finding remains.

- **The public website** waits for the two batches above, for infra's part of #256, and for the words that are still missing on the Privacy page.
- **Accounts:** a real sign-in waits for the owner's 20 minutes and for infra's settings. Step 7 waits for choice 10, the privacy words.
- **New legal words** (#525, #618) wait for the owner. No law adviser is needed for the free site, the owner decided on 31 December 2026: "Make sure our paraphrases are simple , easy to understand and the context is not lost". No lawyer has read the finance check, the guides or the plain words.
- **No test yet** on a physical phone or with a screen reader (#421). Firefox shows the 3D car well.

## Owner to-dos

**Most useful now**

- Run `make install` once on each other computer that you use for this project, for the new git hook. This is done on your Mac, and GitHub now requires the number plate check.
- Accounts: set up sign-in with Google in infra. The email account exists already and is shared, so sign-in sends at most 80 emails a day and 2,400 a month (#591). Approve the privacy words later, after the test on Neon ([choice 10](../superpowers/plans/2026-12-30-accounts.md#choices-for-the-owner)). They must name the colour and body shape of a saved car, and the chat that stays in the tab for up to 30 minutes during a sign-in.
- For infra: give the app's database role two more rights before the next release, or the server does not start: `GRANT DELETE` on `vehicle_case_files` and on `vehicle_case_runs` ([The app's role](../DATABASE.md#the-apps-role)).
- For Privacy: decide which name says who runs the site, and if a postal address goes with it. The page has eight marked boxes that are still to write.
- Keep about 20 minutes for the real sign-in test, when you are ready.

**To read or choose**

- New words that you have not read: the info texts in the guide on MOT results, the labels in the drawings of the other four guides, the button "Back to your chat" (#526), and three notes in the garage quote (#517): "From before your change", "Choose "Change the quote", then press "Check the quote"." and "The quote has changed. Check it again before you copy this message."
- Look at the painted cars (#383): "You choose, I review (Recommended)".
- The words of the rights check and the dealer letter (#525), and the day of delivery (#618).
- Should the rights card show the plain words of the law (#525)?
- Say yes or no to the paid test of whole conversations (#283), after a new mark is set.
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
