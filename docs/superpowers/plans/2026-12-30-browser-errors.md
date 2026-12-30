# Record browser errors and failed calls, and show the API's reference (issues #266 and #355)

**What changes:** when something breaks for a person, our own web server writes one line about it. When the API gives a reference with an error, the person sees it under the message and can copy it. The same reference is in our line and in the API's log.

Nothing goes to an outside service. There is no new package and no cookie, and nothing is kept in the browser. #269 can send the same lines to Grafana Cloud later.

## Who writes the line

| What broke | Who notices | Why there |
| --- | --- | --- |
| A page error, or a promise that nobody handled | The browser, which tells our web server | Only the browser knows |
| A server page error | Next.js's `onRequestError` | It happens on the server. A route of ours under `/api` is left out, because the row below covers it |
| A failed or slow call to the API | The web server's own proxy for `/api` | It sees every call, so a caller cannot lie about it, and the browser sends nothing more when the API is down |

## The line

`{"event":"kerbscope-error","kind":"api-failed","place":"/api/v1/vehicles/audit","status":500,"ms":812,"reference":"...","version":"..."}`

- **kind:** `page-error`, `unhandled-rejection`, `server-error`, `api-failed` or `api-slow`.
- **place:** one of our pages, or one of our calls to the API. An address that is not ours becomes `/_not-found`. The proxy knows the call and not the page, because we send no referrer.
- **status, ms, reference:** empty where they do not apply. A reference is 32 hexadecimal characters from the API, or Next.js's own number.
- **version:** the commit of the image. The server fills it in, never the browser.

The browser sends only a kind and a page. The server compares both with its lists and drops every other field. The guard on the console (`console-lines.ts`) checks the whole line once more before it prints it.

**Failed** means a status of 500 or more, no answer, an answer that stopped halfway, or an answer from the assistant that ended without its result. A wrong plate (400), a car that is not found (404) and a limit (429) are normal answers. **Slow** means 10 seconds, or 30 seconds for a question to the assistant, also when the person gave up after that time. A person who leaves earlier makes no line. The clock starts when the browser has sent its whole body, so a slow connection does not look like a slow API. Both times are our own choice.

## Limits

- 30 lines a minute from browsers and 30 from the server itself, with at most 5 for one visitor in each. They are apart, so a flood from browsers cannot hide a fault that the server sees.
- The same line again within a minute is not written, whoever sent it. A line with its own reference is never the same.
- At most 60 lines of about 300 bytes a minute is about 26 MB a day. Docker keeps 30 MB for the web server.
- A browser's report is at most 256 bytes. The browser sends each kind once for each page until the page is loaded again.

## How the browser sends it

`fetch` with `keepalive`, and not `sendBeacon`. Both go on when the person leaves the page, and both follow the policy `connect-src 'self'`. Only `fetch` can leave out cookies, which matters once there is sign-in, and give the call a low priority. The server takes only JSON from our own pages. An error while it sends is dropped.

## Reference (#355)

The assistant's answer is a stream, so an error after its start cannot change the status 200. The API then sends a last event, `error`, with only the reference: `{"traceId":"..."}`. The page shows it, and the proxy reads it for our line.

Under the message for a car check, a question, a comparison, a quote check and a rights check. It uses the words and the look of the error page, with a button of 44 px to copy it. It stands outside the alert, so a screen reader says the message first and does not read 32 characters aloud unasked.

## Tests

- Unit: each kind once, a secret and a plate in every field, the limits, wrong shapes, a call that fails, stops halfway, is slow or is left, and a stream that ends without its result.
- Browser, with our own copy of the built server: the same with traces on, and the API down.
- Journey `frontend/journeys/reference.spec.ts`: the real API with a wrong DVLA address, so a car check breaks. The page, the web server's line and the API's log have the same reference.

## Docs checked

- [`fetch` options: keepalive, credentials and priority](https://developer.mozilla.org/en-US/docs/Web/API/RequestInit) and [`sendBeacon`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/sendBeacon)
- [`instrumentation-client`](https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation-client) and [`onRequestError`](https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation)
