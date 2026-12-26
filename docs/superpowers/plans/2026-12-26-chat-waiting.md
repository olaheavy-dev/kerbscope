# One waiting state in the chat (follow-up to issue #260)

**What people see:** the small moving car from the car check also shows while we answer a question or compare two cars, with words for what we are doing.

**The owner's words, 26 December 2026:** "how about asking other questions what shows". Until now a question showed "Checking the records..." in a plain box, also for a question with no car, where no record is read.

## Rules

1. A question about a car says "Looking in this car's records and our guides." A question without one says "Looking in our guides."
2. A comparison says whether we check one car or both.
3. A screen reader hears the same words as before, from the status line.
4. Nothing moves for people who ask for less motion.

## Tests

`app/page.test.tsx` (a question with and without a car), `CompareForm.test.tsx`, `e2e/home-workspace.spec.ts` (the wait is in view), and pictures on a phone and a desktop in light and dark.

## Docs checked

- [prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion).
- [ARIA status role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/status_role).
