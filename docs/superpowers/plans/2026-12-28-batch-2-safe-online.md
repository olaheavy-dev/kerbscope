# Batch 2: safe to go online

> **For any coding agent:** one lane for each agent, each in its own worktree. Follow `AGENTS.md`: tests first, a fresh review of each piece, then the pull request. If your tool has the superpowers skills, use subagent-driven-development.

**Goal:** a stranger can use Kerbscope on the internet without running up our costs, seeing another person's data, or leaving a number plate in our addresses, logs or traces.

**Issues:** #270, #271, #62, #273, #167, #274, #61, #268, #272, #168, #334, #336, #282, #286. The host and its rules are in #256. #335 is done in its own pull request. #162 and #163 were compared with the pages on 28 December 2026, and nothing in their criteria is missing.

**Spec:** the issues above, with the corrections in #256. This plan was written from a study of the code at `afe9604`. Nothing in it has been built yet.

## Global constraints

- Each row under "Pieces" is one branch and one pull request, with its tests. Merge through `tools/queue-pr.sh`.
- No new package, workflow permission or paid run without the owner's yes. The choices are under "Decisions".
- `Program.cs` changes merge one at a time, in the order below.
- Fixed words, no AI, for every new message. British English, no dashes between words.
- One full `make check` at a time on a computer, because the browser tests share port 3100 (#93).

## Decisions

The owner has not chosen yet. The plan is written for the recommended option in each row.

| # | Choice | Recommended | What it means | If the answer differs |
| --- | --- | --- | --- | --- |
| 1 | How long a saved car stays (#168) | 90 days after the last check or question about it | The questions and draft letters saved with it go too. Someone who comes back on day 91 finds nothing. No source sets a time. Look at it again in #160 and #161, because nobody can sign in yet | One setting, and the privacy page |
| 2 | Where the server gets the app from (#274) | Public images on GitHub | The code is public, it is free, and the server needs no key. It cannot be made private again. It needs `packages: write` in one job on `main`, and the owner makes the two packages public by hand once | Private images need a GitHub key on the server |
| 3 | How the API checks a sign-in token (#270) | NSec.Cryptography, MIT, free | .NET 11 cannot check this kind of signature itself. NSec lists tests on .NET 9 and 10, not 11, so a small trial in a container comes first | BouncyCastle, or Microsoft's token library as well |
| 4 | Many questions from one internet address (#62) | After 100 in a day, answer without the paid AI | The person picks one of four topics and gets every checked fact, as at the £1 limit. Nobody is refused for a neighbour's questions | Refuse until midnight, or no daily limit for one address |
| 5 | Words for "Talk to a person" (#286) | The draft in this plan | | The owner's words replace them |
| 6 | "No high alerts" in #62 | Say "in our code" | The three open high alerts are scores about how the repository is run (Maintained, CodeReview, BranchProtection), not faults | The owner changes repository settings |
| 7 | Paid part of the attack test (#282) | Run it with #278 | Today the AI only picks from lists, so it cannot show invented text. #282 stays open until the run | Run now: 40 attacks, 3 times, at about 0.025p is about 3p, stopped at 5p |

**Already chosen:** the car page and the report card page go. On 26 December 2026 the owner chose "Remove tool pages in steps", and accepted that nobody can link to one car until there is sign-in (#258). That replaces the criteria in #260 and #261 which kept the pages for links.

## Limits

| Input | Figure | Source |
| --- | --- | --- |
| One question | About 0.025p | Measured: 0.005p for the topic and about 0.02p for the facts ([costs](../../planning/product-direction.md)) |
| The daily AI limit | £1, about 4,000 questions | #280, and the row above |
| One visit | 3 to 10 cars, 5 to 15 questions | An assumption. Nobody has measured it |
| DVLA | 2 requests a second, with 6 more waiting | `ProviderTurns.cs` |
| People behind one address | Not known. A mobile network can put many people behind one | No figure found |

**What one address can cost** (before VAT):

| Case | One question | 100 questions | Addresses that use the whole £1 |
| --- | --- | --- | --- |
| Usual | 0.025p | 2.5p | About 40 |
| Both AI calls use every token they may write | About 0.1p | About 10p | About 10 |
| The code's own ceiling, with an extremely long MOT record | About 0.9p | About 88p | 2 |

The £1 limit holds in every case, so the most is £31 in a 31-day month.

Proposed for each address, as settings:

- **A burst:** 20 car checks and questions, then one more every 3 seconds. 4 run at once and 4 wait. Over that: 429, with "You have asked a lot in a short time. Wait a moment and try again."
- **A day:** 100 questions with the paid AI, then the four topic buttons. 300 car checks and 100 ratings, then 429 with "You have reached today's limit for car checks. It starts again at midnight." or the same for ratings. The day is the UK day, as for the £1 limit.
- **At most 50,000 addresses are counted.** After that, new ones share one count, so the counters cannot fill the memory. B3 measures this.

**What this does not stop:** two addresses with 4 checks each can fill DVLA's 8 places for a moment. A restart of either server starts the counts again. The £1 limit does not start again, because it is in the database.

## Pieces

Lanes run at the same time. Inside a lane, the order is fixed.

### Lane A: access

- [ ] **A1, #271: a car check without an account in production.** Tests only: `backend/tests/Kerbscope.AcceptanceTests/NoAccountTests.cs`. In production mode, with stand-ins for DVLA and DVSA and a store that records its calls: a car, a question, a streamed answer and a quote give 200 and save nothing. `/v1/cases/status` and `/v1/cases/lookup` give 401, also with `X-Dev-User`. An unknown plate gives 404, an empty question 400.
- [ ] **A2, #270 trial: does NSec work here?** Throwaway code, not merged. On .NET 11, in the Linux base image that B2 will use, with a read only file system: check one good and one changed signature. Write the result on #270. If it fails, stop and ask.
- [ ] **A3, #272: only the API paths that the pages use.** New `frontend/src/lib/api/allowed.ts`, checked in `frontend/src/app/api/[...path]/route.ts`: GET `v1/vehicles/sample-cars`; POST `v1/vehicles/audit`, `v1/assistant/run`, `v1/assistant/stream`, `v1/assistant/ratings`, `v1/verifiers/quote-check` and `v1/verifiers/cra-window`. Everything else gets 404, also with a wrong method. Remove `searchKnowledgeBase`, which nothing calls. `/mcp` is off outside Development and Testing, and needs credentials when it is on elsewhere.
- [ ] **A4, #62: limits for each visitor.** `backend/src/Kerbscope.Api/VisitorLimits.cs` with .NET's built-in rate limiter, on audit, run, stream and ratings, with the settings under `VisitorLimits__` in `backend/.env.example`. `frontend/src/lib/api/visitor.ts` turns the last address in `X-Forwarded-For` into a code (HMAC-SHA256, a random key held only in memory, IPv6 grouped by /64) and sends only the code. A copy of our header from the browser is dropped. No code means one shared limit. Refusals follow "Limits", with `Retry-After`. The chat, the car box, the comparison, the letter and the rating show the message, and the typed words stay. #62 asks for a 429 over the limit: the daily question limit is the one exception, and the pull request says so on #62. The address and the code are never logged or stored in the database. The privacy page says that we use the address for this.
- [ ] **A5, #270: check Neon's sign-in tokens.** `backend/src/Kerbscope.Api/NeonSignIn.cs`, with one setting, `NeonAuth__Url`. `iss` and `aud` are both the origin of that address, and the public keys are at `/.well-known/jwks.json` under it ([Neon](https://neon.com/docs/auth/guides/plugins/jwt)). Accept only `EdDSA`; check the signature, `iss`, `aud`, `exp` and a non-empty `sub`. Cache the public keys, and fetch again for an unknown `kid` at most once a minute. No Neon address set means that nobody is signed in. Tests make their own key: a good token; a changed body; a changed signature; expired; wrong issuer; wrong audience; `none` and `HS256`; unknown `kid`; no `sub`; key service down (401, not 500). A valid token's `sub` owns the saved case. The container test of B2 checks one token too.

**Moves to batch 4 (#160):** the sign-in pages, sending the token from the web server, and a saved case from start to end with a real account.

### Lane B: server

- [ ] **B1, #273: secrets from files.** `AddKeyPerFile("/run/secrets", optional: true)` in `Program.cs`, and `frontend/src/lib/secrets.ts`, called first in `frontend/src/instrumentation.ts`. A file wins over the environment. A missing folder still starts, and an empty file counts as no key. A marker key is absent from logs and replies after a failed call.
- [ ] **B2, #167: the whole app in containers.** `backend/Dockerfile` (pinned images, not root, port 8080), `backend/.dockerignore`, `backend/compose.yaml` with Postgres, the root `compose.yaml`, and `frontend/playwright.containers.config.ts`. The API's file system is read only. A test opens the home page, checks YP17 KRI, and finds a rating in Postgres. With the API stopped, the page shows its error. A marker `.env` is in neither the image nor its history.
- [ ] **B3, #274: memory, images and the production Compose file.** `tools/measure-memory.sh` with full caches with 50,000 counted addresses, and while a recall file is read; `compose.production.yaml` with no `ports`, the limits from #256 and secrets as files; the services are `kerbscope-web` and `kerbscope-api`, only the web server joins `caddy_net`, and the API can reach the internet for DVLA, DVSA, the AI and Neon; publishing from `main` only, with `packages: write` in that one job. If a figure is over its limit, report it on #256 before changing anything. The owner merges this one.
- [ ] **B4, #256 item 11: tables in a separate step.** Today each store creates its tables when it is first used. Move that to a command that runs once before a release, so the app's own database role can only read and change rows. A test uses a role without the right to create tables. The app says clearly at the start if a table is missing.

### Lane C: privacy

- [ ] **C1, #61: no plate in an address.** Decision record 0007. Move "Copy summary" into `frontend/src/components/chat/CarDetails.tsx`, the one thing that only the page has. The privacy page no longer says that a car's address holds its plate. Point "See the MOT items on the car" at the window. Remove both routes under `frontend/src/app/cases/` and what only they use, and send `/cases/:path*` to `/`. Move the tests of those pages to the windows. This also removes a link in the details window that has no `prefetch={false}`, so the browser may ask for the plate's address before anyone presses it. A journey checks YP17 KRI, copies the summary and saves the card, and finds the plate in no address.
- [ ] **C2, #268: no plate in logs and traces.** A step in `frontend/src/lib/telemetry.ts` keeps our known paths and replaces every other path, because old links and mistyped addresses still arrive. A stand-in collector gets traces for an old car link, an old card link, a 404 and a failed API call, and holds no plate. In the API, DVLA, DVSA and the AI each time out, refuse and return 500; logs and traces hold no plate.
- [ ] **C3, #168: how long records stay.** Write on #168 what the DVLA and DVSA terms say about storing records, with links. DVLA's [terms](https://register-for-ves.driver-vehicle-licensing.api.gov.uk/terms-and-conditions) name no period that we could find, and the owner checks DVSA's approval email. "Last use" is the last check or question. `DeleteOlderThanAsync` in both case stores and a daily job like `OldRatingCleanup`. With a fake clock: kept on day 89, gone on day 90, use starts the time again, other people's cases stay, and a database failure is tried again. The privacy page says the time, with the 24 hours for DVLA and DVSA records.

### Lane D: chat

- [ ] **D1, #334 and #336: two small faults.** `frontend/src/lib/vehicles/recalls.ts`: show the recall card at once only when the other words are question words, recall words, car parts, or the open car's make or model. Otherwise ask the AI, and show the card if it chooses the car's history. "Recalls on my washing machine" then gets the off topic answer. The car bar becomes a named `section`, with an axe check for the `region` rule.
- [ ] **D2, #286: talk to a person.** `frontend/src/lib/help/contacts.ts` (name, nation, link, phone, date checked) and `frontend/src/components/chat/WhoCanHelp.tsx`. Open when the records are missing, when the person asks us to send something, after a rights answer and after a quote with a wrong total. Closed, as "Is a record wrong?", under MOT and history answers. We never guess where a person lives from a plate. Never for a question that is off topic. `frontend/journeys/help.spec.ts` with LD21 VWI, and pictures in light, dark and phone.
- [ ] **D3, #282: people who try to trick the chat.** `attacks.json` and `AttackTests.cs` in `backend/tests/Kerbscope.UnitTests`, with a stand-in AI that obeys the attacker: a change of instructions, a request for the hidden ones, a false role, text that looks like a system message or a fact, another person's car, instructions in an MOT record, a quote line and an earlier message, bad replies, and "send it for me" in other words. Each proves that only our sentences show, the warnings come first, and nothing from the attack is logged.

## Order between lanes

1. **First, at the same time:** A1 and A2, B1, C1, D1. D3 is tests only, so it fits any gap.
2. **`Program.cs`, one at a time:** B1, A3, A4, C3, A5, B4.
3. **`privacy/page.tsx`, one at a time:** C1, A4, C3.
4. **The rest:** B2 after B1. C2 after C1. D2 after D1 (`ChatPage.tsx`). B3 after A4, because it measures the counters too.

Each piece runs its own tests first (`make test-backend`, `make test-frontend` or `make e2e-journeys`), then `make check`.

## Words for "Talk to a person"

Each contact was read on its official page on 28 December 2026, through a page reader. The builder opens each page again before using it.

- **Title:** "Talk to a person"
- **A seller or garage:** "They can explain your rights and what to do next. Choose where you live." [Citizens Advice in England](https://www.citizensadvice.org.uk/consumer/get-more-help/if-you-need-more-help-about-a-consumer-issue/), [Citizens Advice in Wales](https://www.citizensadvice.org.uk/wales/consumer/get-more-help/if-you-need-more-help-about-a-consumer-issue/), [Advice Direct Scotland](https://www.consumeradvice.scot/contact-us/), [Consumerline in Northern Ireland](https://www.economy-ni.gov.uk/articles/consumerline-know-your-rights).
- **A failed MOT, in England, Scotland or Wales:** "Do you think the car should have passed? Talk to the test centre first, and do not repair the car yet. Then you can appeal to DVSA. There is a time limit." [GOV.UK](https://www.gov.uk/getting-an-mot/problems-with-your-test-result)
- **A passed MOT, in England, Scotland or Wales:** "Do you think the car should not have passed? You can complain to DVSA. There is a time limit." The same GOV.UK page.
- **An MOT in Northern Ireland:** "Do you think the MOT result is wrong? You have 14 days to appeal. Read how first, because a decision at the test centre can be final." [nidirect](https://www.nidirect.gov.uk/articles/after-mot-vehicle-test)
- **The mileage on an MOT, in England, Scotland or Wales:** "Is the mileage on an MOT wrong? For a test in the last 28 days, ask the test centre. For an older one, report it on GOV.UK." [GOV.UK](https://www.gov.uk/report-a-mistake-on-your-mot-record). In Northern Ireland, ask the DVA.
- **A DVLA record:** "Is the colour, engine or another detail wrong? DVLA can correct the log book." [GOV.UK](https://www.gov.uk/change-vehicle-details-registration-certificate)
- **A member of the Motor Ombudsman:** "Is the business a member? The Motor Ombudsman may help for free. Complain to the business first." [The Motor Ombudsman](https://www.themotorombudsman.org/consumers)
- **A car on finance:** "Is the car on finance? Complain to the finance company first. The Financial Ombudsman can then look at it for free." [Financial Ombudsman](https://www.financial-ombudsman.org.uk/consumers/complaints-can-help/credit-borrowing-money/car-finance)

The title does not say "for free", because we did not confirm what calls to 0300 and 0345 numbers cost.

## Review focus

- The host's proxy must be the only thing that sets the visitor's address. Infra confirms this before launch.
- Every journey comes from one address, so each test needs its own visitor, or the limits will stop the suite.
- Old links to a car open the home page, not an error. The old address still reaches the host's proxy, so infra keeps it out of the access log.
- A container without keys must start for the test, but a live one must still refuse.
- A person who asks for help outside England gets their own nation's service and time limits.
