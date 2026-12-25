# Message to the garage plan (issue #144)

**Goal:** a driver gets a polite message about the quote lines that they want to ask about.

**Shape:** a section below the quote result. The person ticks what to ask, presses "Write the message", changes the words, confirms them and copies them. Code writes the draft. No AI, no new packages and no cost.

## Cases and tests

| Case | Test |
|---|---|
| The question for each kind of line, and which are ticked. A line that looks like an MOT item is not ticked, unless the fault was already put right | The table in `garageMessage.test.ts` |
| The sums are ticked, unless the difference may only be rounding | "does not suggest a question about rounding" |
| Copy is off until the person confirms. A change to the words or the ticks asks again | "writes a message to change, confirm and copy" in `quote.test.tsx` |
| The person's own words stay when the quote changes, with a note to read them again | "keeps the person's own words" |
| A copy that finishes after a change says nothing | "does not say that new words are copied" |
| A new draft replaces the person's words only when they press the button, which says so | "writes a message to change, confirm and copy" |
| No plate, a line with no description, and a copy that fails | "asks about any line when there is no plate" |
| Phone and desktop, with axe | "the last MOT comparison and the message fit every screen size" in `quote.spec.ts` |
| Whole journey, with YP17 KRI | "garage quote: each line is compared with the last MOT, and becomes a message" |

## Decisions

- The message asks questions. It never says that the garage is wrong or that work is not needed.
- It asks the garage to wait for an answer before it starts work. The person can take that out.
- Our draft goes away when the figures change, like the results that it came from. Words that the person wrote come back at the next check.
- Nothing is sent or saved, and there is no email or text link.

## Docs checked

- [Clipboard.writeText](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText): it can fail, so the page says to select the text instead

## Checks

`make check`, a fresh review, then `@codex review`.
