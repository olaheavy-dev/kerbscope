# Five pretend buyers use the site from start to end

Checked on 31 December 2026 against the local production build at commit `dc755def` (`http://127.0.0.1:7400`) backed by the Kerbscope API in Testing mode (`http://127.0.0.1:7401`, made-up sample cars only, no paid AI calls). No code or words were changed.

Because no paid AI key is used here, free-text questions that require the AI return the topic-picker fallback ("What do you need help with?"). Each place where that affected a journey is noted below.

## Summary of problems (most serious first)

No problem stopped a buyer from finishing their task. Two new issues slowed a buyer down. Two other issues seen at `dc755def` (#572 and #551) have since been fixed on `main` (PRs #627 and #628).

| Severity | Page | Problem | Picture |
| --- | --- | --- | --- |
| Slows the person | `/chat` | Pasting a long text (1,365 characters) into the chat box causes the topic-picker card to echo the full pasted text verbatim, pushing its four topic buttons below the sticky bottom bar until the buyer scrolls. | [buyer3-long-paste.png](images/buyer3-long-paste.png) |
| Slows the person | `/chat` | Reloading the page during an active car check clears the entire conversation and returns to the blank home page with no warning (viewing checklist ticks in `localStorage` do survive). | [buyer1-reload-lost.png](images/buyer1-reload-lost.png) |
| Slows the person (fixed on `main` in #627) | `/chat` | At `dc755def`, at 150% text size on a 390 px phone, the sticky bottom bar and four topic buttons covered about 40% of the viewport, hiding the Finance card's "Type in the figures" button below the fold until scrolling. | [buyer5-large-text-composer.png](images/buyer5-large-text-composer.png) |
| Looks wrong (fixed on `main` in #628) | `/chat` | At `dc755def`, the Finance card had the older flat layout beside the newer illustrated cards. | [buyer5-large-text-composer.png](images/buyer5-large-text-composer.png) |

## The five journeys

### 1. First car, 19, small budget (320 x 568 phone, light)

**Goal:** "Is this Fiesta a bad buy?"
**Got what they came for:** Yes.

1. Opened `/` at 320 px wide. Zero horizontal overflow.
2. Typed an unknown sample plate (`AB99 ZZI`) to test a mistake. Received a clear inline message explaining that this copy only has sample cars.
3. Typed `YP17 KRI` (2017 Ford Fiesta Zetec). Got the plain-English headline, the two MOT advisories, and the "At a glance" summary cleanly with zero horizontal overflow.
4. Pressed "What does this mean?" on the front brake disc advisory and saw the plain-English explanation and "See what this looks like" button.
5. Asked a follow-up ("Are worn brake discs dangerous?"). Because Testing mode has no AI key, the site showed the "What do you need help with?" topic picker rather than a direct AI answer (expected in test mode).
6. Reloaded the page: the chat disappeared and returned to the blank home page without warning (slows the person).

### 2. Parent with ten minutes before a viewing (390 x 844 phone, light)

**Goal:** "What to look at on this car?"
**Got what they came for:** Yes.

1. Opened `/` at 390 px wide and checked `YP17 KRI`.
2. Pressed "View details", jumped straight to "Checklist", saw all 8 checks for this car and any car, and ticked 2 items.
3. Reloaded the page, checked `YP17 KRI` again and re-opened "Checklist": both ticked items remained saved in the browser.
4. Switched cars halfway through by typing `WN16 VDI` (2016 Ford Transit Custom) and pressed "Recalls": saw the outstanding safety recall warning and GOV.UK link immediately. Zero page errors.

### 3. Owner with a garage bill (1280 x 800 laptop, light)

**Goal:** "Is this bill fair, and how do I push back?"
**Got what they came for:** Yes.

1. Opened `/` and clicked "Garage quote" in the header, then opened the quote tool dialog.
2. Entered `YP17 KRI`, added "Front brake discs" at £180 (VAT added at the end), and entered an inflated quote total of £250.
3. Pressed "Check the quote": immediately saw "The total is £34.00 more than it should be" (calculated £216.00 vs £250.00), saw the line matched to the last MOT ("Looks like an MOT item: 1 line"), and got a polite question to ask the garage.
4. Closed the dialog and pasted a 1,365-character quote description into the chat box. The topic-picker card repeated the entire pasted text verbatim, hiding the four topic buttons below the sticky bar (slows the person).

### 4. Buyer with a fault after 2 months (768 x 1024 tablet, dark)

**Goal:** "What can I ask the dealer for?"
**Got what they came for:** Yes.

1. Opened `/` in dark mode at 768 px wide and clicked "Your rights" in the header.
2. Pressed "Answer four questions" on the rights card to open the rights dialog.
3. Selected "A dealer", entered purchase date 31 October 2026 and fault noticed date 24 December 2026, and selected "Credit card".
4. Pressed "Check your rights": received a clear dark-mode answer ("If the car is faulty, you can ask for a free repair or a replacement"), exact CRA 2015 section links, the ended 30-day date (30 November 2026), and an expandable "You paid by credit card" section. Zero page errors.

### 5. Buyer with a finance offer (390 x 844 phone, 150% large text, light)

**Goal:** "What does it cost in total, and can I end it early?"
**Got what they came for:** Yes.

1. Opened `/` at 390 px with 150% root text size (zero horizontal overflow).
2. Typed "Can you check my PCP finance offer?" in plain words. The site recognised the finance topic without needing AI and showed the "Check a finance offer" card.
3. At `dc755def`, at 150% text size, the sticky bottom composer covered about 40% of the viewport (#572, fixed in #627) and the card had the older flat look (#551, fixed in #628).
4. Opened the finance tool, entered Deposit £2,000, Monthly payment £250, 48 payments, Final balloon £8,000, and pressed "Check these figures".
5. Received "Total amount payable £22,000", the breakdown table, and the halfway-point voluntary termination explanation cleanly with zero horizontal overflow.

## Pictures

![Pasting a long text repeats the entire paste and pushes topic buttons below the fold](images/buyer3-long-paste.png)

![Reloading the page clears the active chat back to the blank home page](images/buyer1-reload-lost.png)

![At 150% text size on 390 px phone at dc755def, the sticky bottom bar covered part of the older flat Finance card](images/buyer5-large-text-composer.png)

## Issues opened

None. No problem stopped a buyer from finishing their task.
