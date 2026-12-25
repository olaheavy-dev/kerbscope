# Safari tests plan (issue #120)

**Goal:** a fault that only shows in Safari, on an iPhone or a Mac, fails the check before it is merged.

**Written late:** the change was built before this plan. It records what was checked.

## Behaviour and proof

| Case | What happens | Proof |
|---|---|---|
| A pull request | The home page and car page tests run in WebKit, Safari's engine, as a computer and as an iPhone | `check-safari` in `mk/safari.mk`, part of `make check` on CI |
| A lasting fault in Safari | The check fails | A planted low-contrast text failed in both |
| `make check` without Docker | It says that the Safari tests run on CI | `make -n check-safari` |
| Someone wants only these tests | `make e2e-safari` | 62 passed |

## Decisions

- Pictures are compared in Chromium only. A second set would need remaking with every design change.
- `playwright.config.ts` and `mk/nextjs.mk` belong to the house template, so the Safari set-up has its own two files.
- One shared test changed: the contrast check after the theme switch looks again for up to 3 seconds. Safari applies the new text colours a moment late.

## Checks

`make check`, a fresh review, then `@codex review`.
