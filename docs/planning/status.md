# Status & Handover

**Last updated:** 2027-01-02
**Repository:** https://github.com/olaheavy-dev/kerbscope (public)
**Current `main`:** see `git log origin/main`

Read `AGENTS.md` and `.claude/rules/kerbscope.md` first. This file says where the work stands and what comes next. Finished work has its details in its issue, its plan in `docs/superpowers/plans/` and the [decisions register](../decisions/README.md).

## Start of the next session

The batch of 31 December 2026 is finished, and so are the steady and faster tests (#646, closed on 1 January 2027). The owner set this order:

1. **A full RAG system in place of today's search ([#645](https://github.com/olaheavy-dev/kerbscope/issues/645)),** before launch. The owner said "I think we need embeddings for this this method was never going to work" and "A proper system", and on 1 January 2027 put it first. **The design is [#653](https://github.com/olaheavy-dev/kerbscope/issues/653), and the owner approved it on 1 January 2027,** after a second review whose findings are worked in. It has twelve steps, each with its own issue. Decisions [0011](../decisions/0011-full-rag-on-agent-framework.md) (accepted) and [0012](../decisions/0012-ai-writes-code-checks.md) (proposed until its trial passes) record it. Step 1 is these two records. The steps that follow:
   - **The issues:** #667 to #680 for steps 2 to 11, and #145 for step 12. #653 has the list.
   - **Step 2 (#667) is done:** the [plan](../superpowers/plans/2027-01-01-rag-question-sets.md) has the question sets, the mark that the owner approved and the time budget of 12 seconds. Today's search shows the right rule for 66 of 100 unseen questions, and the new one must reach 80. Nobody tunes a search on the held-back questions.
   - **Step 3 (#668) is done:** the [trial](../evals/2027-01-01-embedding-trial.md) of embeddings meets every line of the mark. It shows the right rule for 93 of 100 unseen rule questions, and loses none of those that today's search answers. The model is `text-embedding-3-large` with 1,536 numbers. OpenAI's default and United States addresses answer the owner's key, and Europe refused. Whether data sent to the United States address stays there is not confirmed for this project: check it before the Privacy words. It cost £0.0013. Questions that no passage answers still get a wrong rule in 13 of 20 cases, which is for the Judge (#674).
   - **Step 4 (#669) is done:** six empty tables, made by migration. The search of step 6 reads them when it is on. Infra still has to confirm the `vector` extension on the live database (#685).
   - **Step 5 (#670) is done:** the [job](../superpowers/plans/2027-01-01-rag-ingestion.md) that loads our passages and every recall in DVSA's file, and its place in production. It is off until the server has its two files and a daily timer (#685). It has made no paid run: ask the owner before the first one. The OpenAI key is in the owner's local settings. It never goes in this repository.
   - **Step 6 (#671) is done:** the [search by meaning](../superpowers/plans/2027-01-01-rag-database-search.md), switched off. Joining it with PostgreSQL's word search was tested and did not help, so decision [0013](../decisions/0013-search-by-meaning.md) replaces point 3 of 0004. The counted generator, the search, and the fixed questions in the job are built. The search changed after its held-back score, so #675 needs a new held-back set.
   - **#698 is done:** the [recall card reads what the job loaded](../superpowers/plans/2027-01-02-recall-card-from-the-job.md), and the server downloads nothing itself. The owner said "Make sure we set up a proper job for anything we are loading". **The live site has no recalls until the job has run once there** (#685): `ingest --only recall-card` is free and needs no OpenAI key. #269 has the alerts for a load that fails or stops.
   - **Step 7a (#672) is done:** a question runs as [one workflow](../superpowers/plans/2027-01-02-question-workflow.md) of the agent framework, with today's answers. The API used at most 460 MB of its 512, the same as without it.
   - **Step 7b (#673), the free part, is done and switched off:** the AI that sorts a follow-up can also [write it out again](../superpowers/plans/2027-01-02-rewrite-a-follow-up.md) for the search. With a stand-in, the needed fact shows for 8 of 11 follow-ups in place of 4. **The two paid runs of 2 January 2027 cost 2.8p, and it did not pass** ([result](../evals/2027-01-02-rewriting.md)): the real AI also reached 8 of 11, but one wrong guide stood above a safety answer, and the owner's mark allows none. It stays off. A free test replays the AI's texts after a change of our word search or our own code. The Judge and the search by meaning need a new approved run. The owner decides if our code may take a fault code from the earlier question that the AI linked (the word rule of #590).
   - **Step 7c (#674), the AI that chooses our facts, is built and switched off.** The [plan](../superpowers/plans/2027-01-02-lookup-agent.md) replaces the Judge. On 2 January 2027 the owner chose "Trial Microsoft's way first (Recommended)" and then "Test both, same questions (Recommended)": one agent with our tools, and one call that reads every guide. Both were tested, and are removed now. The [first run](../evals/2027-01-02-choosing-facts.md) passed neither: one call that reads every guide gets 64 of 81 follow-ups right, and today's path 6. A fault of ours probably spoiled the agent's result, and it is repaired. In the second run GPT-6 Luna and GPT-6.1 Terra got 66 and 69 of 81 and missed only the mark for a danger. The search by meaning (#671) in front missed a needed guide for 2 of 63 messages, both about a danger. The owner chose "All passages to Luna (Recommended)" on 2 January 2027 and changed it the same day: "Please use embeddings and improve the query or thinking effort or something". **So an AI now writes the search questions, the search by meaning finds up to six guides, and GPT-6 Luna chooses among them. It met every mark in the fourth run:** 75 of 81 follow-ups, and no answer to a danger lost after a search. One message about a danger did not reach the search in that run, because of the first step. The search had at most 9 passages to choose from, so it is to be measured with all 20 and against the database before the switch. The app now has OpenAI's client and this way, switched off, and the agent and the call that reads every guide are gone (decision [0014](../decisions/0014-luna-chooses-our-facts.md)). When the first step is unsure, our guides are now searched before the person is asked for a topic. **New questions about a danger (#675) missed the mark of 0:** 2 of 129 answers were lost, both without our advice on a garage's quote, where today's path lost 111. Counted with the danger labels of the first labeller it is 7 of 138. The owner accepted this on 2 January 2027: "Merge it, switched off (Recommended)". **A later question that the first step calls off topic is looked up too (#715).** In [48 practice follow-ups](../evals/2027-01-02-choosing-facts.md#follow-ups-that-the-first-step-calls-off-topic-715) no danger was lost, and 45 of 48 answers about something else were still the short reply. **Next: the switch,** with the Privacy words that the owner approved on 2 January 2027: "Two AI providers, Anthropic and OpenAI, can get your question, your last few questions and the facts that we checked. OpenAI can keep them for up to 30 days, or longer in some cases. It does not train its AI on them." They go live with the switch. The live server also needs the index, loaded once. It stays off for visitors until then. #676 then removes the word lists, and #708 loads the fault codes from the database.
   - **A final check for the release (#683):** where OpenAI keeps our data. The owner said "Leave the open Ai check as final checks for release". Until then the Privacy words name OpenAI and no place.
   - **DVSA refuses a plain download of the recalls file (#693).** A browser gets it. Test the job's download from the server before launch.
   - **Memory** was measured at step 7a (#672), and is measured again at step 8. The owner chose "Add packages, measure later" over a trial build first.
   - **All twelve steps come before launch,** and #145 with them: "All twelve, with #145".
2. **"Is that dangerous?" on its own must find no rule ([#620](https://github.com/olaheavy-dev/kerbscope/issues/620)).** Not built on today's search. Its cases are test cases for step 7 of #653: today "is that dangerous?" can find the rule on worn brake discs, which can read as an all clear. The words that ask what the question is about still need the owner's approval.

**Then the batch "Accounts and security":**

3. **A real sign-in with the owner,** in one session of about 20 minutes, on Neon's test branch: email link, Google, saving, My cars, coming back, deleting, signing out. The [accounts plan](../superpowers/plans/2026-12-30-accounts.md#what-waits-for-infra) lists the settings. The owner chose "When My cars is ready (Recommended)", and it is. It still waits for infra's settings: if they are not ready, start with the security check (#603), the next item.
4. **The security check ([#603](https://github.com/olaheavy-dev/kerbscope/issues/603)),** by a fresh reviewer on a local copy with made-up cars. What it finds goes to the owner in private, never in this repository.
5. **Delete my account** (step 6 of the accounts plan), then the last words for the Privacy page (choice 10) and step 7. Then the reviewer checks what changed since the security check, before #603 is cleared.

**What #646 left behind.** A run of the tests takes 8.0 to 8.6 minutes, and a change about 16.5 minutes to reach `main`, because all the tests run on the pull request and again in the merge queue. The owner chose "Stop here, keep both (Recommended)" over running the browser tests once: it would save about 2 minutes, and about 1 in 10 runs on pull requests fails. The six browser groups get their numbers of tests from `mk/ci.mk` ([plan](../superpowers/plans/2027-01-01-even-browser-groups.md)). A group is as quick as the machine that GitHub gives it, so do not work the numbers out again from one run. The dark Chromium hang (#621) has no cause yet: a browser test that runs out of time writes lines that start with `[stuck]` to the job log (`frontend/e2e/when-stuck.ts`). Read them at the next hang. One build that the groups share is not measured and not planned.

## Open pull requests

| Pull request | What it does | What it waits for |
| --- | --- | --- |
| [#187](https://github.com/olaheavy-dev/kerbscope/pull/187) | TypeScript 6 and three OpenTelemetry packages | Held back until the packages that use them support them. #186 has the list, with ESLint 10 and TypeScript 7 |

## Merged on 2 January 2027

| Part | Pull requests |
| --- | --- |
| RAG step 6: the search by meaning, switched off, and the fixed questions in the job (#671) | #699, #700, #701 |
| The recall card reads what the job loaded (#698) | #703 |
| Eight small fixes to tests and tools (#609 to #612, #658, #664, #687, #688) | #702 |
| A section comes first only for the law that the question names (#597) | #704 |
| RAG step 7a: a question runs as one workflow (#672) | #705 |

## Merged on 1 January 2027

| Part | Pull requests |
| --- | --- |
| The slow connection test is steady (#615), the C# check needs a fresh Release build and runs before a push with C# changes, and a browser test that runs out of time writes `[stuck]` lines (#621) | #655 |
| The browser tests run in 6 groups for each browser, with numbers of tests that give the groups about the same time (#646) | #656, #657, #659 |
| Three packages pinned in the local development host. The owner chose "Yes, queue it (Recommended)". #658 was noticed | #481 |
| A compiled Python file is out of the repository, and git ignores such files (#661, code scanning alert 17) | #662 |
| RAG steps 1 to 4: the decisions, the question sets, the embedding trial and the tables (#653) | #666, #681, #682, #686 |
| RAG step 5: the ingestion job and its place in production (#670) | #695, #696, #697 |
| `make dev-aspire` starts the pages too, with one dashboard for logs and traces (#684). #687 and #688 were noticed | #689 |
| Three privacy tests no longer fail by chance (#690, #691) | #692 |
| The program that runs the backend tests, version 4.0.2. The owner said "Merge 509" | #509 |
| The older report on five pretend buyers is closed and not merged: #636 has the newer one. The owner chose "Close it (Recommended)" | #637 |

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
- **Answers:** a small AI chooses the specialist and the facts, and our code writes each sentence (decisions [0006](../decisions/0006-warnings-first-answers.md) and [0011](../decisions/0011-full-rag-on-agent-framework.md), which replaces 0010). The chat uses the last 3 questions of the open chat ([plan](../superpowers/plans/2026-12-30-chat-memory.md)). It answers only questions about buying and owning a used car (#288).
- **Search:** our own code finds a passage by its words and by similar spelling. There are no embeddings yet (#645). The website shows the plain words for MOT defects, road tax, zones, write-offs and garage quotes. **The words for buyer rights, finance, buying online and complaints do not show there yet:** the rights card answers those questions, and only `/mcp`, which is off, can return the passages. If the rights card should show them is a choice for the owner (#525).
- **Follow-ups:** the fact about the earlier question comes first only when the new question clearly points back and nothing else came between. It helps in 4 of our 11 test messages. The earlier warning also stays when the new answer shows another part of the same rule. That is on purpose: a looser rule hid safety answers (#590).
- **Guides (#297):** all five are on `main`, with links in the header and the footer. No lawyer has read the words of #295. The owner knew this when they answered the questions about them.
- **Limits:** £1 a day for the AI, for everybody together (#280). Limits for each visitor (#62, #381). A shared limit for DVLA and DVSA (#277).
- **Privacy:** no number plate in an address, a log or a trace. Records from DVLA and DVSA stay for 24 hours at most (#168). When a person saves a car, our short result stays until they delete it: plate, make and model, colour and body shape, short answer, MOT end date and the day.
- **Safe to go online (#256):** the app runs in containers, the images are public, and the database tables change in a separate step. A live server with an AI key and no database does not start. Outside development and testing, a server without DVLA and DVSA keys does not start either (#314).
- **Built and switched off:** sign-in with saving and My cars (#160), paid checks (#233), Langfuse (#267), and `/mcp` on the live site (#62).
- **Tests of the AI:** `make evals` scores search and is free. `make evals-paid` costs money, stops at 15p, and needs the owner's yes each time. The last paid run chose the right specialist for 99 of 100 unseen questions (28 December 2026).

## Next, in order

"Start of the next session" has the next steps: the RAG system (#653) and #620, then "Accounts and security". After that, one batch is left before launch. All twelve steps of #653 come before launch.

1. **Accounts and security,** as above.
2. **Launch:**
   - **Alerts (#263, #269):** the owner chose "UptimeRobot + Grafana (Recommended)". Sending to Grafana waits for infra. Send it errors only, or change the words on the Privacy page first.
   - **Two checks from the RAG work:** the recalls download works from the server (#693), and where OpenAI keeps our data (#683).
   - **Langfuse (#267):** infra puts the key on the server, then check the first record.
   - **The words that are still missing on the Privacy page** (#564), and the rights check (#525, #618).
   - **Look at how pictures are sent to the browser (#649), and five people try the site (#170).** The speed and accessibility check is done, with [good results](../reviews/speed-and-accessibility.md) (#169). Then open the site.

**Conversation tests that cost money** wait for the owner's yes each time. Whole conversations (#283) ran on 2 January 2027 for 1.3p before VAT, and with rewriting for 1.5p ([result](../evals/2027-01-02-rewriting.md)). #278, #282 and #285 are left.

**After launch** ("Yes move to after launch"): running costs (#289) and buying a full check (#233). A quote from a photo or PDF (#145) moved back to before launch on 1 January 2027, as step 12 of #653: "All twelve, with #145". Videos (#171) are made beside the work and posted after launch.

**No place in the order yet:** our cards inside other AI apps (#516), after #62, and two specialists for one question (#284).

## Work for any agent

Take an issue that nobody has claimed, and comment first.

- **Launch reviews (#599):** the [defensive review](../reviews/launch-defensive-review.md) records the #423 and #428 handover. The remaining assessment is #603. The other checks are done, and #599 is closed.
- **Small faults:** #608, #630, #647, #649 and #654.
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

- **The public website** waits for the twelve steps of #653, for the two batches above, for infra's part of #256, and for the words that are still missing on the Privacy page.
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
- For the RAG system (#653): approve the Privacy words for OpenAI after step 3, and the words for "nothing fits" and for a guide on its own (#620, #630).
- For infra, when the database on Neon is made: add the `vector` extension with a role from Neon's console before the first `migrate`, and give the app's role and the ingestion job their rights ([DATABASE.md](../DATABASE.md)). Neon's page lists the extension, and nobody has run it there yet. The ingestion job also needs its two files and a daily timer with the same settings as a release, image lines included ([The job that fills the search](../architecture/PRODUCTION.md#the-job-that-fills-the-search), #685).

**To read or choose**

- New words that you have not read: the info texts in the guide on MOT results, the labels in the drawings of the other four guides, the button "Back to your chat" (#526), and three notes in the garage quote (#517): "From before your change", "Choose "Change the quote", then press "Check the quote"." and "The quote has changed. Check it again before you copy this message."
- Look at the painted cars (#383): "You choose, I review (Recommended)".
- The words of the rights check and the dealer letter (#525), and the day of delivery (#618).
- Should the rights card show the plain words of the law (#525)?
- May our code take a fault code from the earlier question that the AI linked (#673, the word rule of #590)? Three of the 11 test follow-ups need it.
- Make the build of the Docker images a required check on GitHub. It is a repository setting.
- A decision on the business side: `olaheavy-dev/kerbscope-business#2`.

**When it suits**

- Dismiss code scanning alerts 13 and 14 as false alarms. Both are about `tools/measure-memory/Dockerfile`.
- Set a monthly spending limit of about $45 (£34) in the Anthropic account, as a second guard behind the £1 a day.
- Try one real new car privately, for #241. Keep its registration and the response out of the project.
- Add about 5 more plates to the private list: an electric car, a van, one under 3 years old, one from before 2006, and one off the road or untaxed.
- Check the name on the [trade mark register](https://www.gov.uk/search-for-trademark).
- If your own settings still set `Llm__Model` to Haiku 4.5, remove that line (#329). If they name the database, `ConnectionStrings:kerbside` is now `ConnectionStrings:kerbscope`.
- Choose a data supplier before any check is sold (#233).
- Watch the first video draft and say what to change (#172). Nothing is posted and no ad is paid for without you.
