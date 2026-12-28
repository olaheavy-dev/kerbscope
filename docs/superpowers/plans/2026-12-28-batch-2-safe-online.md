# Batch 2: safe to go online

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan, one lane per agent, each in its own worktree. Steps use checkbox syntax.

**Goal:** a stranger can use Kerbscope on the internet without running up our costs, seeing another person's data, or leaving a number plate in our addresses, logs or traces.

**Issues:** #270, #271, #62, #273, #167, #274, #61, #268, #272, #168, #334, #336, #282, #286. The host and its rules are in #256.

**Spec:** the issues above, with the corrections in #256. This plan was written from a study of the code at `afe9604`. Nothing in it has been built yet.

## Global constraints

- Each row under "Pieces" is one branch and one pull request, with its tests. Merge through `tools/queue-pr.sh`.
- No new package, workflow permission or paid run without the owner's yes. The choices are under "Decisions".
- `Program.cs` changes merge one at a time, in the order below.
- Fixed words, no AI, for every new message. British English, no dashes between words.
- One full `make check` at a time on a computer, because the browser tests share port 3100 (#93).

## Decisions

The owner has not chosen yet. The plan is written for the recommended option in each row.

| # | Choice | Recommended | Why | If the answer differs |
| --- | --- | --- | --- | --- |
| 1 | Car pages with the plate in the address (#61) | Remove both pages. The chat windows show the same | No plate in our addresses, and the least code | Keep the pages and move the plate behind `#`, which browsers do not send to a server |
| 2 | How long a saved car stays (#168) | 90 days after it was last used | The same time as ratings. No source sets a time | One setting changes, and the privacy page |
| 3 | Where the server gets the app from (#274) | Public images on GitHub | The code is public, it is free, and the server needs no key. Public cannot be undone | Private images need a GitHub key on the server |
| 4 | How the API checks a sign-in token (#270) | NSec.Cryptography, MIT, free | .NET 11 cannot check this kind of signature itself | BouncyCastle, or Microsoft's token library as well |
| 5 | Questions a day from one internet address (#62) | 100 | See "Limits" | One setting changes |
| 6 | Words for "Talk to a person" (#286) | The draft in this plan | | The owner's words replace them |
| 7 | "No high alerts" in #62 | Say "in our code" | The three open high alerts are scores about how the repository is run (Maintained, CodeReview, BranchProtection), not faults | The owner changes repository settings |
| 8 | Paid part of the attack test (#282) | Run it with #278 | Today the AI only picks from lists, so it cannot show invented text | Run now, about 3p, stopped at 5p |

## Limits

| Input | Figure | Source |
| --- | --- | --- |
| One question | About 0.025p | Measured: 0.005p for the topic and about 0.02p for the facts ([costs](../../planning/product-direction.md)) |
| The daily AI limit | £1, about 4,000 questions | #280, and the row above |
| One visit | 3 to 10 cars, 5 to 15 questions | An assumption. Nobody has measured it |
| DVLA | 2 requests a second, with 6 more waiting | `ProviderTurns.cs` |
| People behind one address | Not known. A mobile network can put many people behind one | No figure found |

Proposed for each visitor, as settings: 20 car checks and questions at once, then one more every 3 seconds; 4 in progress and 4 waiting; 100 questions and 100 ratings a day.

**Worst case:** one address costs about 2.5p a day. About 40 addresses could use the whole £1. The £1 limit still holds, and people then choose a topic from four buttons. On a shared address, the 101st question of the day is refused, whoever asks it. A restart sets the counts back to zero.

## Pieces

Lanes run at the same time. Inside a lane, the order is fixed.

### Lane A: access

- [ ] **A1, #271: a car check without an account in production.** Tests only: `backend/tests/Kerbscope.AcceptanceTests/NoAccountTests.cs`. In production mode, with stand-ins for DVLA and DVSA and a store that records its calls: a car, a question, a streamed answer and a quote give 200 and save nothing. `/v1/cases/status` and `/v1/cases/lookup` give 401, also with `X-Dev-User`. An unknown plate gives 404, an empty question 400.
- [ ] **A2, #272: only the API paths that the pages use.** New `frontend/src/lib/api/allowed.ts`, checked in `frontend/src/app/api/[...path]/route.ts`: GET `v1/vehicles/sample-cars`; POST `v1/vehicles/audit`, `v1/assistant/run`, `v1/assistant/stream`, `v1/assistant/ratings`, `v1/verifiers/quote-check` and `v1/verifiers/cra-window`. Everything else gets 404, also with a wrong method. Remove `searchKnowledgeBase`, which nothing calls. `/mcp` is off outside Development and Testing, and needs credentials when it is on elsewhere.
- [ ] **A3, #62: limits for each visitor.** `backend/src/Kerbscope.Api/VisitorLimits.cs` with .NET's built-in rate limiter, on audit, run, stream and ratings. `frontend/src/lib/api/visitor.ts` turns the last address in `X-Forwarded-For` into a code (HMAC-SHA256, a random key held only in memory, IPv6 grouped by /64) and sends only the code. A copy of our header from the browser is dropped. No code means one shared limit. Over the limit: 429, `Retry-After`, and "You have asked a lot in a short time. Wait a moment and try again." The typed question stays. The address and the code are never logged or stored in the database. The privacy page says that we use the address for this.
- [ ] **A4, #270: check Neon's sign-in tokens.** `backend/src/Kerbscope.Api/NeonSignIn.cs`. Accept only `EdDSA`; check the signature, `iss`, `aud`, `exp` and a non-empty `sub`. Cache the public keys, and fetch again for an unknown `kid` at most once a minute. No Neon address set means that nobody is signed in. Tests make their own key: a good token; a changed body; a changed signature; expired; wrong issuer; wrong audience; `none` and `HS256`; unknown `kid`; no `sub`; key service down (401, not 500). A valid token's `sub` owns the saved case.

**Moves to batch 4 (#160):** the sign-in pages, sending the token from the web server, and a saved case from start to end with a real account.

### Lane B: server

- [ ] **B1, #273: secrets from files.** `AddKeyPerFile("/run/secrets", optional: true)` in `Program.cs`, and `frontend/src/lib/secrets.ts`, called first in `frontend/src/instrumentation.ts`. A file wins over the environment. A missing folder still starts, and an empty file counts as no key. A marker key is absent from logs and replies after a failed call.
- [ ] **B2, #167: the whole app in containers.** `backend/Dockerfile` (pinned images, not root, port 8080), `backend/.dockerignore`, `backend/compose.yaml` with Postgres, the root `compose.yaml`, and `frontend/playwright.containers.config.ts`. The API's file system is read only. A test opens the home page, checks YP17 KRI, and finds a rating in Postgres. With the API stopped, the page shows its error. A marker `.env` is in neither the image nor its history. If A4 has merged, a token is checked inside the container too, because NSec brings a library of its own.
- [ ] **B3, #274: memory, images and the production Compose file.** `tools/measure-memory.sh` with full caches and while a recall file is read; `compose.production.yaml` with no `ports`, the limits from #256 and secrets as files; publishing from `main` only, with `packages: write` in that one job. If a figure is over its limit, report it on #256 before changing anything. The owner merges this one.

### Lane C: privacy

- [ ] **C1, #61: no plate in an address.** Decision record 0007. Move "Copy summary" into `frontend/src/components/chat/CarDetails.tsx`, the one thing that only the page has. Point "See the MOT items on the car" at the window. Remove both routes under `frontend/src/app/cases/` and what only they use, and send `/cases/:path*` to `/`. Move the tests of those pages to the windows. This also removes a link in the details window that has no `prefetch={false}`, so the browser may ask for the plate's address before anyone presses it. A journey checks YP17 KRI, copies the summary and saves the card, and finds the plate in no address.
- [ ] **C2, #268: no plate in logs and traces.** A step in `frontend/src/lib/telemetry.ts` keeps our known paths and replaces every other path, because old links and mistyped addresses still arrive. A stand-in collector gets traces for an old car link, an old card link, a 404 and a failed API call, and holds no plate. In the API, DVLA, DVSA and the AI each time out, refuse and return 500; logs and traces hold no plate.
- [ ] **C3, #168: how long records stay.** `DeleteOlderThanAsync` in both case stores and a daily job like `OldRatingCleanup`. With a fake clock: kept on day 89, gone on day 90, use starts the time again, other people's cases stay, and a database failure is tried again. The privacy page says the time, with the 24 hours for DVLA and DVSA records.

### Lane D: chat

- [ ] **D1, #334 and #336: two small faults.** `frontend/src/lib/vehicles/recalls.ts`: show the recall card at once only when the other words are question words, recall words, car parts, or the open car's make or model. Otherwise ask the AI, and show the card if it chooses the car's history. "Recalls on my washing machine" then gets the off topic answer. The car bar becomes a named `section`, with an axe check for the `region` rule.
- [ ] **D2, #286: talk to a person.** `frontend/src/lib/help/contacts.ts` (name, nation, link, phone, date checked) and `frontend/src/components/chat/WhoCanHelp.tsx`. Open when the records are missing, when the person asks us to send something, after a rights answer and after a quote with a wrong total. Closed, as "Is a record wrong?", under MOT and history answers. Never for a question that is off topic. `frontend/journeys/help.spec.ts` with LD21 VWI, and pictures in light, dark and phone.
- [ ] **D3, #282: people who try to trick the chat.** `attacks.json` and `AttackTests.cs` in `backend/tests/Kerbscope.UnitTests`, with a stand-in AI that obeys the attacker: a change of instructions, a request for the hidden ones, a false role, text that looks like a system message or a fact, another person's car, instructions in an MOT record, a quote line and an earlier message, bad replies, and "send it for me" in other words. Each proves that only our sentences show, the warnings come first, and nothing from the attack is logged.

## Order between lanes

1. **First, at the same time:** A1, B1, C1, D1. D3 is tests only, so it can join any gap.
2. **Then:** A2 after B1 (`Program.cs`); B2 after B1; C2 after C1; D2 after D1 (`ChatPage.tsx`).
3. **Then:** A3 after A2 (`route.ts`); B3 after B2; C3 after C1 (`privacy/page.tsx`) and A2 (`Program.cs`); A4 after A3.

## Words for "Talk to a person"

Each contact was read on its official page on 28 December 2026, through a page reader. The builder opens each page again before using it.

- **Title:** "Talk to a person"
- **A seller or garage:** "They can explain your rights and what to do next. Choose where you live." [Citizens Advice](https://www.citizensadvice.org.uk/consumer/get-more-help/if-you-need-more-help-about-a-consumer-issue/) for England and Wales, [Advice Direct Scotland](https://www.consumeradvice.scot/contact-us/) for Scotland, [Consumerline](https://www.economy-ni.gov.uk/articles/consumerline-know-your-rights) for Northern Ireland.
- **An MOT result:** "Do you think the MOT result is wrong? Talk to the test centre first, and do not repair the car yet. Then you can appeal. There is a time limit." [GOV.UK](https://www.gov.uk/getting-an-mot/problems-with-your-test-result), or [nidirect](https://www.nidirect.gov.uk/articles/after-mot-vehicle-test) for Northern Ireland.
- **An MOT record:** "Is the mileage on an MOT wrong? Report it on GOV.UK." [GOV.UK](https://www.gov.uk/report-a-mistake-on-your-mot-record)
- **A DVLA record:** "Is the colour, engine or another detail wrong? DVLA can correct the log book." [GOV.UK](https://www.gov.uk/change-vehicle-details-registration-certificate)
- **A member of the Motor Ombudsman:** "Is the business a member? The Motor Ombudsman may help for free. Complain to the business first." [The Motor Ombudsman](https://www.themotorombudsman.org/consumers)
- **A car on finance:** "Is the car on finance? Complain to the finance company first. The Financial Ombudsman can then look at it for free." [Financial Ombudsman](https://www.financial-ombudsman.org.uk/consumers/complaints-can-help/credit-borrowing-money/car-finance)

The title does not say "for free", because we did not confirm what calls to 0300 and 0345 numbers cost.

## Review focus

- The host's proxy must be the only thing that sets the visitor's address. Infra confirms this before launch.
- Every journey comes from one address, so each test needs its own visitor, or the limits will stop the suite.
- Old links to a car open the home page, not an error.
- A container without keys must start for the test, but a live one must still refuse.
- A person who asks for help outside England gets their own nation's service.
