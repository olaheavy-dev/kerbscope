# The live website

How the live website gets its images, how to run it, and what the server must have. The file is [`compose.production.yaml`](../../compose.production.yaml) in the root folder. Nothing about the server itself, such as its name or address, belongs in this public repository.

## The parts

| Service | Reached by | Reaches | Memory limit |
| --- | --- | --- | --- |
| `kerbscope-web` | The server's proxy only, on the network `caddy_net` | `kerbscope-api` | 256 MB |
| `kerbscope-api` | `kerbscope-web` only | DVLA, DVSA, the AI and the database | 512 MB |

Neither opens a port on the server. Both run as a normal user on a read-only file system, with no added rights. The API is always in Production mode: it has no made-up cars, and stops at the start when it has no key for DVLA or DVSA.

## What the server must have

1. **The proxy is the only way in.** The limits for each visitor (#62) trust the last address in the header `X-Forwarded-For`. So the proxy must put there the address that it sees itself, on every request, and only the proxy may reach `kerbscope-web`. Without the header, all visitors share one limit. If a visitor can write the last address, one person can pretend to be many. Caddy ignores the visitor's own header [by default](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#defaults). If another service, such as Cloudflare, stands in front of the proxy, the proxy must be told which addresses belong to that service, or every visitor has the address of that service.
2. **The network `caddy_net`.** The proxy sends visitors to `http://kerbscope-web:3000`. Other containers on this network can reach the web server too, so only trusted ones may join it.
3. **No number plates in the proxy's log.** Old links can hold a plate in the address (#61).
4. **A processor of the type amd64 (x86-64).** The images are built for that type only.
5. **A limit on the size of a request, in the proxy.** On 29 December 2026 we sent questions of 25 MB each. Twenty at once stopped the API, and four at once, which one visitor may send, took it to its limit. The API itself limits the size of a rating only. No page sends anything near this size.
6. **The key files,** in one folder, each with one value. An empty file counts as no key. A missing file stops the start. Compose does not change who may read them, so user 1654 (the API's user) must be able to. No key is needed for the web server.

| File | What it holds |
| --- | --- |
| `DvlaVes__ProductionApiKey` | DVLA's key |
| `DvsaMot__ApiKey`, `DvsaMot__ClientId`, `DvsaMot__ClientSecret`, `DvsaMot__TokenUrl` | DVSA's four values |
| `ConnectionStrings__kerbscope` | The database. The AI needs it, because the daily cost is kept there |
| `Llm__ApiKey` | The AI's key. Empty turns the paid AI off |

The API stops when the keys for both DVLA and DVSA are missing. With only one of the two it starts, and the other's records are not shown, so check that both are there.

## A release

1. Each push to `main` runs the workflow [Containers](../../.github/workflows/containers.yml). It tests the app in containers, builds both images from that commit, starts this production file with them and made-up keys, and then publishes them. The summary of the run has two lines to copy. A tag is a commit. The digest (`@sha256:...`) is the exact image, so use the digest.
2. On the server:

   ```bash
   export KERBSCOPE_API_IMAGE=ghcr.io/olaheavy-dev/kerbscope-api@sha256:...
   export KERBSCOPE_WEB_IMAGE=ghcr.io/olaheavy-dev/kerbscope-web@sha256:...
   export KERBSCOPE_SECRETS=/folder/with/the/key/files
   docker compose --file compose.production.yaml up --detach --wait
   ```

3. To go back, use the two lines of the earlier release.

The database's tables will come from a step that runs once before a release (#256, item 11). The Compose file marks its place. Until then the API makes its tables when it first needs them.

`make check` proves the rules of the file. `make e2e-containers` also starts it.

## Memory

`make measure-memory` measures both servers inside their limits in about three minutes, and removes what it started. It runs the production file with no swap, and:

1. fills the API's memory with 4,096 cars, the most that it keeps, each with 15 MOT tests and 90 faults
2. counts 50,000 visitors, the most that it counts, through the web server, with the header that the proxy sets
3. sends new visitors for 40 seconds, as fast as the servers answer, with 100 requests at once, while the API reads a recall file of about 8 MB again

DVLA, DVSA and the recall file are stand-ins, and nothing reaches the internet. One thing in the API is changed while it measures: more than 2 requests a second may go to DVLA, or step 1 would take over 30 minutes.

Measured on 29 December 2026, on a Mac with Docker (arm64). Each row is one run. The figure is the most that `docker stats` showed, which leaves out files that Linux can drop.

| Processors for each server | New visitors a second in step 3 | API, of 512 MB | Web server, of 256 MB |
| --- | --- | --- | --- |
| 2 | 652, and most got no answer | 386 | **Over the limit.** Linux stopped it again and again |
| 2, with the fix below | 1,884 | 445 | 154 |
| 8, with the fix below | 1,807 | 461 | 157 |

**The web server goes over its limit.** `frontend/src/lib/api/proxy.ts` gives each API call a time limit of 130 seconds with `AbortSignal.timeout`, and that keeps the finished request in memory until the 130 seconds are over. In one run it stopped after about 5,000 calls in less than 20 seconds. Refused calls count too, so the limits for each visitor do not prevent it. With a timer that ends with the answer, it stayed at 157 MB or less and answered every call. That fix is not in this change. Do not go live without it.

**The API is inside its limit, but close to it:** 90% with 8 processors, and 465 MB with the files that Linux can drop. `DOTNET_gcServer: "0"` in the Compose file is part of this ([Microsoft's page](https://learn.microsoft.com/dotnet/core/runtime-config/garbage-collector)). With .NET's usual setting for servers, the API went over the limit in our run with 8 processors.

**Not measured:** the AI, connections to the database, sending traces, a processor of the type amd64, and many hours of use. The number of tests and faults for each car is our assumption of an old car with many faults, and not a figure from DVSA.
