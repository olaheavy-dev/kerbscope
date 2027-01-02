# The live website

How the live website gets its images, how to run it, and what the server must have. The file is [`compose.production.yaml`](../../compose.production.yaml) in the root folder. Nothing about the server itself, such as its name or address, belongs in this public repository.

## The parts

| Service | Reached by | Reaches | Memory limit |
| --- | --- | --- | --- |
| `kerbscope-web` | The server's proxy only, on the network `caddy_net` | `kerbscope-api` | 256 MB |
| `kerbscope-api` | `kerbscope-web` only | DVLA, DVSA, the AI and the database | 512 MB |
| `kerbscope-migrate` | Nobody. It runs once in each release and ends | The database | 256 MB |
| `kerbscope-ingest` | Nobody. It runs when it is called and ends | OpenAI, DVSA's recalls file and the database | 256 MB |

None of them opens a port on the server. All run as a normal user on a read-only file system, with no added rights. The API is always in Production mode: it has no made-up cars, and stops at the start unless both DVLA and DVSA are configured.

## What the server must have

1. **The proxy is the only way in.** The limits for each visitor (#62) trust the last address in the header `X-Forwarded-For`. So the proxy must put there the address that it sees itself, on every request, and only the proxy may reach `kerbscope-web`. Without the header, all visitors share one limit. If a visitor can write the last address, one person can pretend to be many. Caddy ignores the visitor's own header [by default](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#defaults). If another service, such as Cloudflare, stands in front of the proxy, the proxy must be told which addresses belong to that service, or every visitor has the address of that service.
2. **The network `caddy_net`.** The proxy sends visitors to `http://kerbscope-web:3000`. Other containers on this network can reach the web server too, so only trusted ones may join it.
3. **No number plates in the proxy's log.** Old links can hold a plate in the address (#61).
4. **A processor of the type amd64 (x86-64).** The images are built for that type only.
5. **Eight key files,** in one folder, each with one value. An empty file counts as no key. A missing file stops the start. Compose does not change who may read them, so user 1654 (the API's user) must be able to. No key is needed for the web server.

| File | What it holds |
| --- | --- |
| `DvlaVes__ProductionApiKey` | DVLA's key |
| `DvsaMot__ApiKey`, `DvsaMot__ClientId`, `DvsaMot__ClientSecret`, `DvsaMot__TokenUrl` | DVSA's four values |
| `ConnectionStrings__kerbscope` | The database, with the app's role. It reads and changes rows, and cannot make a table. The AI needs it, because the daily cost is kept there |
| `ConnectionStrings__kerbscope_owner` | The same database, with the role that owns the tables. Only `kerbscope-migrate` can read it |
| `Llm__ApiKey` | The AI's key. Empty turns the paid AI off |

**The database is optional.** With both database files empty, `kerbscope-migrate` does nothing and the site works, but it keeps no ratings, the recall card says that it cannot check (#698), and `Llm__ApiKey` must be empty too: the API does not start with the AI and no database. Never fill only one of the two.

The API stops before serving requests if a required DVLA or DVSA setting is missing, empty or contains only spaces. The error names the setting without printing its value. The startup check cannot tell whether the services will accept a key.

## The job that fills the search

`kerbscope-ingest` loads DVSA's recall file for the recall card (#698) and fills the tables of the new search ([what it does](RAG_CORPUS.md#the-job-that-fills-the-tables), #670). **Without it, no car gets recalls:** the API does not download the file itself. It is off until the server has its login, the database with [the job's own role](../DATABASE.md#the-tables-of-the-new-search). The file holds one value, and user 1654 must be able to read it:

```bash
export KERBSCOPE_INGEST_LOGIN_FILE=/folder/with/the/key/files/ConnectionStrings__kerbscope_ingest
```

With the login alone the job can load the recall card, which is free. The search also needs the job's key of OpenAI. **Do not set it before the owner approves the first run that costs money:** with both files, each run with new texts costs money, up to the limit of the job, and so does a release.

```bash
export KERBSCOPE_INGEST_KEY_FILE=/folder/with/the/key/files/Embeddings__ApiKey
```

No other service gets these two files.

- **The recall card alone:** `docker compose -f compose.production.yaml run --rm kerbscope-ingest --only recall-card`. It needs only the first file, and is free. A timer runs this each day until the owner approves the first run that costs money.
- **The first time, before the release that has #698,** so that the new API never starts without recalls. Set the login and no key of OpenAI:
  1. `tools/release.sh tables`, which makes the table
  2. the rights for both logins ([the recall card's lines](../DATABASE.md#the-apps-role))
  3. the recall card alone, as above
  4. `tools/release.sh`
- **Our own passages:** `tools/release.sh` brings them up to date in each release. This comes last, when the new site answers. When it fails, the release says so and is good all the same, because people still find the passages from before. Without the key of OpenAI it changes nothing and is no failure.
- **All sources, with DVSA's recalls:** `docker compose -f compose.production.yaml run --rm kerbscope-ingest`. After that approval, the timer runs this each day in its place. **It must read the same settings as the release, with the two image lines.** With an older image it would put the older passages back.
- **A recalls file that a person downloaded,** when DVSA refuses the server (#693): `docker compose -f compose.production.yaml run --rm -T kerbscope-ingest --recalls-file /dev/stdin --downloaded-on 2027-01-02 < RecallsFile.csv`, with the day of the download. The recall card shows that day.

The job ends with 0 when every source is as it should be, and with 1 when not. With neither of its two files it is off and ends with 0. With only one of them it ends with 1, other than with the login alone for the recall card or for our own passages.

**When DVSA really makes its file more than a tenth shorter,** the job refuses each new one. Look at the file first. Then delete the row with the role that owns the tables, `DELETE FROM recall_files;`, and run the recall card alone. The API keeps its copy until then, if it does not restart. Its 256 MB come on top of the other services while it runs.

## Records of AI calls

The API can send one record for each AI call to [Langfuse](https://langfuse.com/integrations/native/opentelemetry), so that we see how long calls take, how often they fail and what they cost (#267). It is off until you give it a key, and a release needs no new file for it.

**Before you turn it on:** the Privacy page must name Langfuse, and the owner must approve its words.

To turn it on, put the project's secret key in a file that user 1654 can read, and set both of these before **every** `tools/release.sh`. A release without them turns the records off again.

```bash
export KERBSCOPE_LANGFUSE_KEY_FILE=/folder/with/the/key/files/Langfuse__SecretKey
export KERBSCOPE_LANGFUSE_PROJECT_ID=the-id-of-the-project
```

The Compose file sends to `https://cloud.langfuse.com`, the EU region, which the owner chose. With a key and no project id, the API stops at the start and says so. With no key file, or an empty one, nothing is sent.

A record holds only: the name of the step, the version of its instruction text, the model, the tokens in and out, the cost in dollars and in pounds, the start and end time, and how it ended (`answered`, `refused`, `stopped_early`, `cancelled` when the person left, `timed_out` when our time limit ended the call, `failed`, also when the service sent no reply at all in time, or, for a call that was not made, `daily_limit`, `busy` when other calls had set the money aside, or `visitor_limit`). It also carries random ids of its own and the name `kerbscope-api`. It holds no question, reply, number plate, error text or address of a visitor, and a test holds the list. A call that was cut off has no token count, so its cost is the most that it could have cost, as in our own daily total. `answered` means that the whole reply arrived, even if we then could not use it.

A call that was not made is recorded once in a UK day for each reason, also when our daily total could not be read, so one visitor cannot use up Langfuse's monthly allowance. So the records do not say how many calls a limit stopped. A restart starts this again.

Langfuse cannot slow an answer. At most 256 records wait to be sent. When Langfuse is slow, down or refuses the key, records are lost. The API's log then says so once, with only the status code or the kind of error (`401` is a wrong key), and says when sending works again. Look for that line, and in Langfuse, after you turn it on. Our own daily total of the cost stays the one that stops the paid AI.

## Sign-in

The API can check the sign-in tokens of [Neon's auth service](https://neon.com/docs/auth/guides/plugins/jwt) itself (#568). It is off: nobody is signed in, and every call about saved cars answers 401. `compose.production.yaml` does not pass the setting yet, so it cannot be turned on by mistake. The step that opens accounts adds it, after the conditions in [the plan](../superpowers/plans/2026-12-30-accounts.md).

| Setting | What it holds |
| --- | --- |
| `NeonAuth__BaseUrl` | The whole address of Neon's auth service, with its path, such as `https://<host>/<database>/auth`. It is not a secret. Empty turns sign-in off |

The API stops at the start, and says so without printing the value, when the address is not https, has no path, or has a user name, a query or a fragment. It works out the rest: the issuer and the audience are the address without its path, and the list of public keys is at `<address>/.well-known/jwks.json`. So the API must be able to reach that host over https. It keeps the list and reads it again each hour. It never uses a list that is over 2 hours old, so a key that Neon removed works for 2 hours at most. While people use the site, a failure at Neon of less than an hour signs nobody out. On a quiet site they can be refused sooner, until Neon answers again.

A token that names an unknown key makes the API read the list again, at most once a minute for all visitors together. Anybody can use up that one question with a made-up key. So for up to a minute after Neon changes its key, people with a good token can be refused. A bad signature or a wrong issuer does not ask.

Only a token with the role `authenticated` counts. Neon also signs tokens for visitors who did not sign in, with the role `anonymous`.

When there is no list to use, only saved cars are refused. Checking a car and asking a question never look at a token. In the API's log, look for `Neon's key list could not be read` and `Neon's key list has no key that can be used`, each written once until that changes, and `A sign-in token was refused (SecurityTokenExpiredException)`, which gives only the kind of fault, at most once a minute for each kind. No line holds a token, an email address or a user id. ASP.NET Core's own lines about a refused token are never made, whatever the log settings say.

With sign-in on, the API also writes three warnings from `Microsoft.AspNetCore.DataProtection` when it starts. They are about keys that a library makes and we do not use.

## A release

1. **Choose only a commit with both images.** Check the summary of the [Containers run](https://github.com/olaheavy-dev/kerbscope/actions/workflows/containers.yml) for that commit on `main`. If either image is missing, wait for the run to finish or choose another commit with both images. The workflow tests the app in containers, builds both images from that commit, starts this production file with them and made-up keys, and then publishes them. The summary of the run has two lines to copy. A tag is a commit. The digest (`@sha256:...`) is the exact image, so use the digest.
2. On the server, take `compose.production.yaml` and `tools/release.sh` from **the same commit as the images**, because a release can change them. Keep the script in a folder named `tools` beside the Compose file. Then:

   ```bash
   export KERBSCOPE_API_IMAGE=ghcr.io/olaheavy-dev/kerbscope-api@sha256:...
   export KERBSCOPE_WEB_IMAGE=ghcr.io/olaheavy-dev/kerbscope-web@sha256:...
   export KERBSCOPE_SECRETS=/folder/with/the/key/files
   tools/release.sh
   ```

   The script downloads the images, runs `kerbscope-migrate` with the owner's login, replaces the servers, and then brings [our passages for the search](#the-job-that-fills-the-search) up to date. If the database step fails, it says why, nothing is replaced, and the release that was running goes on answering. **Do not use `docker compose up` for a release:** it takes the old servers away before the database step runs, so a wrong password or a database fault would stop the site. Run one release at a time, because two at the same moment can clash on a container's name. While the servers are replaced, the site does not answer for a few seconds.
3. **The first release, and one that adds a table, has two steps more.** The app's role needs rights on tables that exist. The release that brings the tables of the new search (#669) also needs the `vector` extension first: [add it once](../DATABASE.md#before-a-release), or the next command stops with an error and changes nothing. Then run `tools/release.sh tables`, which changes only the tables. Then run the SQL in [The database](../DATABASE.md#the-apps-role), and then `tools/release.sh`. A later release needs only the lines of the SQL for its new table.

   **A release that needs a new right on a table that is there:** give the right first, as the database's owner, and then run `tools/release.sh`. A server without it does not start, and the old one is gone by then. The release that brings deleting saved cars (#565) needs this once: `GRANT DELETE ON public.vehicle_case_files TO <app_role>;`. The one that deletes one conversation (#587) needs `GRANT DELETE ON public.vehicle_case_runs TO <app_role>;` ([The database](../DATABASE.md#the-apps-role)).

   The two packages are public, so the server downloads them without signing in to GitHub's registry.
4. To go back, use the two lines, the Compose file and the script of the earlier release. Do this too when the new API does not start, because the old one is gone by then. A database that is newer than the app is fine for the API.

`make check` proves the rules of the file. `make e2e-containers` also starts it, without a database and then with one. It follows the steps of a first release, with the SQL from the database page. Then it proves that a second release with a failing database step leaves the first one answering.

## Logs

Docker keeps at most 3 files of 10 MB for each container. That is 90 MB for the three, and 30 MB more while a release or `kerbscope-ingest` runs. The oldest lines go first.

### When something breaks

The web server writes one line of JSON for a page error, a server error, or a call to the API that failed or was slow (#266). For example, in the log of `kerbscope-web`:

```json
{"event":"kerbscope-error","kind":"api-failed","place":"/api/v1/vehicles/audit","status":500,"ms":812,"reference":"4bf92f3577b34da6a3ce929d0e0e4736","version":"<the commit>"}
```

- `kind` is `page-error`, `unhandled-rejection`, `server-error`, `api-failed` or `api-slow` (10 seconds, or 30 for the assistant).
- An answer from the assistant that breaks after it started has `"status":200` and the kind `api-failed`.
- `reference` is what the person sees under the message. Search for it in the log of `kerbscope-api` to find the error itself. Next.js's own number stands there for a server error.
- The line never holds an address, a number plate, a question, an error's words, or anything about the person.
- Each minute, the server writes at most 30 entries from browsers and 30 of its own, with at most 5 for one visitor in each of the two, and the same one only once. So they say what breaks, and not how often. Together that is at most about 26 MB a day.
- When the API gives no answer, the server also prints the reason, such as `TypeError ECONNREFUSED`, and where in our code it happened. That can take a few lines, and is one entry. It counts with the server's own 30 and 5, and the same reason only once a minute (#503).

The code is in `frontend/src/lib/errors/`.

## Memory

`make measure-memory` measures both servers inside their limits in about three minutes, and removes what it started. It runs the production file with no swap, and:

1. fills the API's memory with 4,096 cars, the most that it keeps, each with 15 MOT tests and 90 faults
2. counts 50,000 visitors, the most that it counts, through the web server, with the header that the proxy sets
3. sends new visitors for 40 seconds, as fast as the servers answer, with 100 requests at once, while the job loads a new recall file of about 8 MB, and the API reads it from the database

DVLA, DVSA, Langfuse, Neon and the recall file are stand-ins, and nothing reaches the internet. One thing in the API is changed while it measures: more than 2 requests a second may go to DVLA, or step 1 would take over 30 minutes.

Measured on 29 December 2026, on a Mac with Docker (arm64). Each row is one run, and every call was answered as it should be. The figure is the most that `docker stats` showed, which leaves out files that Linux can drop. The figure in brackets is Linux's own peak, with those files.

| Processors for each server | New visitors a second in step 3 | API, of 512 MB | Web server, of 256 MB |
| --- | --- | --- | --- |
| 2 | 1,925 | 436 (437) | 145 (150) |
| 8 | 2,169 | 458 (463) | 155 (158) |

**With records of AI calls being sent** (#267), `make measure-memory` now sends to a stand-in for Langfuse, and writes 1,000 made-up records a second, so the queue is full. One run each on 29 December 2026:

| Processors for each server | New visitors a second in step 3 | API, of 512 MB | Web server, of 256 MB |
| --- | --- | --- | --- |
| 2 | 1,360 | 437 (443) | 156 (158) |
| 8 | 458 | 413 (433) | 149 (152) |

Neither server reached its limit. These figures do not show what the sending itself costs: the computer was busy, so fewer new visitors came each second than in the table above, and two runs can differ by more than the sender holds. Measure again on a quiet computer before you compare.

**With sign-in on** (#568), `MEASURE_SIGN_IN=on make measure-memory` lets the API check tokens against a stand-in for Neon. In step 3, one in five of the new visitors now asks the API for saved cars with a token, and half of these tokens are signed with a wrong key. They do so with sign-in off too, and are then all refused. One run each on 31 December 2026, with 2 processors for each server:

| Sign-in | New visitors a second in step 3 | API, of 512 MB | Web server, of 256 MB |
| --- | --- | --- | --- |
| Off | 3,300 | 456 (464) | 156 (162) |
| On | 3,545 | 458 (467) | 159 (165) |

The difference is smaller than the difference between two runs, so checking tokens costs no memory that this can show. Later that day, after the API began to keep the key list with our own code, two more runs with sign-in on gave 475 (479) and 419 (424) for the API, and one with it off gave 441 (448). The computer was busy, with 754 to 2,215 new visitors a second. The visitors are not the same as in the tables above, so do not compare the rows with those.

**The API is inside its limit, but close to it:** 90% with 8 processors. `DOTNET_gcServer: "0"` in the Compose file is part of this ([Microsoft's page](https://learn.microsoft.com/dotnet/core/runtime-config/garbage-collector)). With .NET's usual setting for servers, the API went over the limit in an earlier run with 8 processors. Measure again before something new is kept in its memory.

**With the recall file from the database** (#698), one run on 2 January 2027 with 2 processors for each server and sign-in off: 2,560 new visitors a second in step 3, 460 MB (488) for the API and 168 MB (172) for the web server. Neither reached its limit. The run has a database now, and this API has the search by meaning (#671) too, so do not compare it with the rows above.

**With the question as a workflow** (#672), on 2 January 2027, the same set-up: 460 MB (482) for the API, and 459 MB (478) for `main` without the workflow in a run just after it. With 8 processors for each server it used 472 MB (492). No run reached the limit. The runs have no AI key, so the AI calls are not in these figures.

Two faults that this measurement found were mended first (#388): finished calls stayed in the web server's memory for 130 seconds, and very large calls stopped the API.

**Not measured:** the AI, connections to the database other than for the recall file, sending traces, a processor of the type amd64, and many hours of use. The number of tests and faults for each car is our assumption of an old car with many faults, and not a figure from DVSA.
