# Sign in with an email link or Google, switched off

**Goal:** a person can sign in and out, and nobody has to. It is step 4 of [the accounts plan](2026-12-30-accounts.md) and issue #567. It stays off until step 7.

**Design:** [direction A](../../design-review/2026-review/sign-in/NOTES.md) (#211). **Decided by the owner:** Neon's sign-in, `@neon/auth` 0.9.0 on our web server, no passwords, a page of its own, links that last 15 minutes, the sentences on the page, and the limits below.

## How it works

1. The page asks our web server for a link. The server checks where the call comes from, the address and the limits. Then it asks Neon, and Neon sends the email.
2. The link goes to Neon, and Neon sends the browser to `/sign-in/finish` with a word that is good once. It works only together with a cookie that this browser got in step 1. So a link works only in the browser that asked for it.
3. Our server swaps the word for a session, keeps it in cookies that no script can read, and sends the browser to the page where the person was. That page can only be one from `src/lib/pages.ts`.
4. The header reads our own signed cookie. No page waits for Neon.
   Each page has a twin in `src/app/with-account`: the same page with the account in its header. `src/proxy.ts` shows the twin only while sign-in is on. With sign-in off, the ordinary page is made once and kept, as before. The pages for a wrong address and for an error have no account in their header. A page with an account can show an email address, so it gets the strict script policy: only scripts with the nonce of that response run (`src/lib/csp.ts`).
5. A call about saved cars or the account gets a token from Neon. We keep it until one minute before it ends, under a code of that session. No other call gets one.

Google works the same way from step 2.

| Part | File in `frontend/` |
| --- | --- |
| The one file that uses `@neon/auth` | `src/lib/signIn/neon.ts` |
| Limits on calls to Neon | `src/lib/signIn/neonCalls.ts` |
| Pages with the account in their header | `src/app/with-account/`, `src/components/account/accountPart.tsx` |
| Settings, limits, return page | `src/lib/signIn/` |
| Who is calling, for the API | `src/lib/auth.ts` |
| Page, form and account menu | `src/app/sign-in/`, `src/components/account/` |
| Stand-in for Neon and Google | `stand-in-neon.ts` |

## Settings that infra must fill in

All are for the web service. With `SIGN_IN` on, the server does not start when one of the first four is missing or wrong. The error names the setting and not its value.

| Setting | Value | Secret | Without it |
| --- | --- | --- | --- |
| `SIGN_IN` | `on` | No | Off |
| `SITE_ORIGIN` | The website's own address, with https and no path | No | No start |
| `NEON_AUTH_BASE_URL` | The Auth URL of the Neon branch | No | No start |
| `NEON_AUTH_COOKIE_SECRET` | 32 characters or more, from `openssl rand -base64 32`. A new value signs everybody out | Yes, as a file | No start |
| `SIGN_IN_EMAILS_PER_ADDRESS_HOUR` | Emails to one address in an hour | No | 3 |
| `SIGN_IN_EMAILS_PER_VISITOR_HOUR` | Emails for one visitor in an hour | No | 10 |
| `SIGN_IN_EMAILS_PER_DAY` | Emails in all in 24 hours. The email account is shared with other mail, which gets the other 20 of a day (#591) | No | 80 |
| `SIGN_IN_EMAILS_PER_MONTH` | Emails in all in a calendar month (UTC). The other mail gets the other 600 of a month (#591) | No | 2400 |
| `SIGN_IN_EMAILS_PER_VISITOR_DAY` | Emails for one visitor in 24 hours | No | 20 |
| `SIGN_IN_CALLS_PER_VISITOR_HOUR` | Calls to Neon for one visitor in an hour: Google, links, the end of a sign-in, sign-out | No | 60 |
| `SIGN_IN_TOKENS_PER_VISITOR_HOUR` | New tokens for one visitor in an hour. They count towards nothing else | No | 300 |

More limits are in the code, for all calls to Neon together, also those for tokens: 20 open at once, at most 8 of them for one visitor, and 8 seconds for each call. After that we close the connection.

`compose.production.yaml` does not have them yet. They come with step 7.

**In Neon, for each branch that has sign-in:**

| Item | Value |
| --- | --- |
| Trusted domains | The same address as `SITE_ORIGIN`, and no other |
| Allow Localhost | Off on the live branch |
| Email link | On, 15 minutes |
| Email and password, phone, other providers | Off |
| Google | Our own client from Google, not Neon's shared one |
| Email service | Resend |

**In front of the web server:** the log must not keep what comes after `?` for `/sign-in/finish`. It holds the word that is good once.

## What a person must try with the real Neon

No test here talks to Neon, Google or an email service. Before accounts open, try these on a test branch:

- An email link and Google from start to finish, on a phone and a laptop, with Safari too. Our tests cannot do Safari, because it takes a secure cookie only over https.
- A link that is opened in another browser. Neon's pages do not describe this for email links.
- A used link and an old link. We expect `error=INVALID_TOKEN` in the address.
- How long the cookie from step 1 lives. If it is shorter than 15 minutes, a link stops working before the email says so, and the page then says that the link cannot be used in this browser.
- Mail services that open links to check them. The link is good once, so a check could use it up before the person does. Try addresses at Outlook or Microsoft 365, Gmail and a company.
- An address with a wrong form that passes our own check. We expect `VALIDATION_ERROR` with "Invalid email address".
- **Ask Neon, and try:** many people at once. Neon may count all our visitors as one, because it sees only our server. In Better Auth's code, the limit for each caller is 3 calls in 10 seconds for every address that starts with `/sign-in`, and the part for email links has 5 a minute of its own. Neon's pages do not say which limits it uses, or how to name our visitor. Over a limit, our page says that sign-in is not available.

## Known limits

- The counts of emails are in the server's memory. A restart or a new release sets them to zero, also the count of the month, and a second web server would have its own. So more than 2,400 emails can go out in a month with a restart. Then Resend's own free limit of 3,000 is the last stop ([the accounts plan](2026-12-30-accounts.md#limits-62) says what that means).
- A server clock that is put past the end of a month and back also sets the count of the month to zero.
- Over the limit of the month, the page says "Email sign-in is not available until next month" and "Continue with Google. You can still check a car without an account." The owner chose these words on 31 December 2026: "Mention checking a car".
- An email that we never asked Neon for counts for nothing: the visitor had too many tries, or too many calls were open. When Neon is slow or fails, the email stays counted, because it can still go out.
- At 10 an hour, one visitor (one internet address) could use up the 80 emails of a day in 8 hours. With 20 a day for each visitor it takes four visitors. Then nobody can get a link until the next day, and Google still works.
- A stranger can ask for a person's 3 emails of an hour. The person then has to wait or use Google, because a link works only in the browser that asked for it.
- A visitor who is over the limit of calls signs out here at once, but Neon does not hear of it. The session there goes on until it ends, and this browser no longer has its secret.
- One session needs at most 5 new tokens in an hour, because we use each for 14 of its 15 minutes. So the 300 are enough for 60 people behind one internet address who all use saved cars for the whole hour. This holds only while Neon answers: a call that fails counts too, and the next call about saved cars asks again. Over it, a call about saved cars gets a 503 with "Sign-in is not available right now." The person stays signed in, a token that we still have goes on working, and there is room again within the hour.
- While sign-in is on, each page is made for each request, and is larger.
- After sign-out on one device, a token that the API already has works until it ends, at most 15 minutes.

## Not here

My cars and its link in the header, Save, and the line about going back to a car (step 5). Deleting an account (step 6). The words on Privacy, the terms and the start (step 7). The sentence "We do not use cookies" is true while sign-in is off, and must change before it is on.

## Tests

| What | Where |
| --- | --- |
| Return page, with tricky addresses | `src/lib/signIn/paths.test.ts` |
| Limits, the change of the month, and email addresses | `src/lib/signIn/emailLimits.test.ts` |
| The real package against the stand-in: links, Google, tokens of several people at once, the limits on calls and on tokens, sign-out, Neon away, calls from another website, nothing about a person in the log | `src/lib/signIn/neon.test.ts` |
| Which calls carry a token | `src/lib/auth.test.ts`, `src/app/api/[...path]/route.test.ts` |
| Each state in a browser, with pictures, and what "off" means | `e2e/sign-in.spec.ts` |
| Signing in and out, and checking a car without it while Neon is away (YP17 KRI) | `journeys/accounts.spec.ts` |
