# Shared look plan (issues #206 and #197)

**Goal:** every page has the approved logo, header, footer and colours, before any page is rebuilt.

The owner chose on 25 December 2026: "New look, keep features", then "Shared look, then rights".

## What changes

- **Logo:** direction A from #206, in the header, the browser tab and the phone icon
- **Colours:** the site follows the device. The Light and Dark switch then keeps the person's choice
- **Main button in dark:** green (`#34D399`) in place of white
- **Header:** the same on the home, car, quote and not found pages. One row at 360 px
- **Footer:** says that Kerbscope is not part of DVLA, DVSA, GOV.UK or any car maker, and names the licence
- **Car page:** its number plate moves from the header to the top of the page

The questions screen keeps its own bar until #194. About, Pricing, Privacy and Sign in join the links when those pages exist.

## Cases and tests

| Case                                                                       | Test                                                                                                          |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Light or dark device, before React starts                                  | "the colours follow the device until the person chooses" in `home-workspace.spec.ts`, also in Safari's engine |
| The choice stays on the next page, and when the device changes             | The same test                                                                                                 |
| One header row at 360 px, the logo, the links and the footer on every page | "every page has the logo, the main links and the footer"                                                      |
| Contrast in both themes, and no security policy errors                     | `pages.spec.ts`, with new pictures                                                                            |
| Storage is refused, then the device changes                                | "keeps the choice when the browser's storage" in `ThemeToggle.test.tsx`                                       |
| The last error page, which replaces the whole document                     | "shows the last error page in the device's colours" in the same file                                          |
| Text at 200% on a 360 px phone                                             | "every page has the logo, the main links and the footer"                                                      |
| Every link is at least 44 px high                                          | "the home page fits at" and the quote page tests                                                              |
| Whole journey, with YP17 KRI                                               | "garage quote: a wrong total is found" starts from the header link                                            |

## Decisions

- A small script in the page's head sets the colours before the first paint, as the Next.js guide says. Our security policy already allows it on pages built in advance.
- The switch has two choices, light and dark, as approved. It does not have "follow the device".
- **Not yet:** a picture for shared links. It needs the site's public address, so it waits for the host (#166), as #219.

## Docs checked

- [Preventing flash before hydration](https://nextjs.org/docs/app/guides/preventing-flash-before-hydration), Next.js 16
- [App icons](https://nextjs.org/docs/app/api-reference/file-conventions/metadata/app-icons), Next.js 16
- [prefers-color-scheme](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme), MDN

## Checks

`make check`, a fresh review, then `@codex review`.
