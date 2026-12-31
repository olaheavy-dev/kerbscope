# A Finance button on the home page (#522)

**Why:** people find the finance check (#155) only when they ask about finance in the chat. The owner chose from pictures on 30 December 2026: "A: Add it beside Garage quote (Recommended)".

## What changes

1. `SHORTCUTS` in `ChatPage.tsx` gets "Finance offer" ("Finance" on a phone) after "Garage quote", with the calculator icon of the finance card. It opens the same card as the question in the chat, and asks no AI.
2. On a phone the four buttons stand two by two, at every text size. With very large letters the icons go and "Your rights" takes two lines, so the bar of a running chat stays low.
3. That bar is one row higher on a phone, so what gets the focus stops higher above it there. A window has no bar over it, so its fields keep still.

The words of the tour and of the replies stay. The topics under an off-topic reply stay four: they are the topics of the assistant, and the finance check has no assistant behind it. Changed by #551 on 31 December 2026: the replies have the button too ([plan](2026-12-31-finance-road-card.md)).

## Tests

| What | Test |
| --- | --- |
| The button opens the card, alone and with a car, and asks no AI | `frontend/src/app/finance.test.tsx` |
| Two rows of two on a phone, one row from 640 px, at the start, in a chat and with a car | `frontend/e2e/finance.spec.ts` |
| 200% text, 44 px, no sideways scroll, axe in light and dark, forced colours, focus above the bar | `frontend/e2e/finance.spec.ts` |
| From the button to a real answer | `frontend/journeys/finance.spec.ts` |
