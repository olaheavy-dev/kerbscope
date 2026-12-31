# Five buyers try Kerbscope

31 December 2026, revision `27353a1b`. All five could reach a useful result. **A long question silently lost the price** before it was sent. The separate garage form still worked.

## Problems, most serious first

| Effect | Page and evidence | What happened |
| --- | --- | --- |
| Stops the person | Home, chat. [Submitted question](five-buyers/3-sent.png) | The pasted question lost the last 56 characters, including the price. The visitor cannot send the whole question as written. No warning appeared. [#634](https://github.com/olaheavy-dev/kerbscope/issues/634) has the exact input. |
| Slows the person | Home, Fiesta chat. [Topic choice](five-buyers/1-follow.png) and [reply](five-buyers/1-meaning.png) | Asking what an advisory means led back to the MOT items. The definition was in [View details](five-buyers/1-found.png). The test answers may explain this detour. |
| Slows the person | Home, finance. [First view of a new offer](five-buyers/5-another.png) | With large text the fixed controls and heading left only the top of the card visible. The buyer had to scroll to find where to enter the figures. |

## What each buyer did

### First car, aged 19, small budget, 320 × 640

1. Left the last letter off the plate. The page asked whether it was a plate or a question. Completed the sample plate and checked it.
2. Read the Fiesta verdict and two items to ask about. Asked “Is this Fiesta a bad idea?” and chose “Car history and MOT”.
3. Asked “What is an advisory?” and chose that topic again. The answer listed the faults again. Returned to the car result, opened “View details” and read the explanation above the faults.

**Got the verdict and definition**, with an extra trip back to the car.

### Parent with ten minutes before a viewing, 390 × 844

1. Opened the Fiesta details and chose “Questions (3)”. The [seller questions](five-buyers/2-questions.png) covered the recorded faults, outstanding finance and paperwork.
2. Opened “Checklist” and ticked the first item. Back closed the details. Reload returned to the home page.
3. Checked the same car again and reopened the checklist. [One of eight remained ticked](five-buyers/2-again.png).

**Found both lists.** This tested the route, not how long a person takes.

### Garage bill, laptop, 1280 × 800

1. Chose “Garage quote” and “Type in the quote”. Entered front brake discs at £100, left the VAT setting as shown and entered a £130 total.
2. Checked the quote and chose “Write the message”. The [draft](five-buyers/3-message.png) asked the garage to explain the gap between £120 and £130.
3. Closed the window. Started typing “Can I send this”, selected it and pasted a longer question instead. The 1,056 characters ended with “The garage wants £130.” The field held 1,000 before pressing “Ask”. The sent text ended at “Front brake”.

**Got a sum check and a message.** This did not establish a fair market price. The long question failed separately.

### Fault after five weeks, tablet, 768 × 1024, dark

1. Chose “Your rights”, then “Answer four questions”. Selected a dealer, 26 November for receiving the car, 31 December for noticing the fault and credit card for payment.
2. Read the result and started a letter. Entered the brake noise, a made-up garage and a made-up name. Chose “Write the letter”.
3. Checked that [the draft](five-buyers/4-draft.png) included the fault. Nothing was sent.

**Got an answer and an editable letter.** This was a check of the steps, not a legal review.

### Finance offer, phone, 390 × 844, text at 200%

1. Chose “Finance” and scrolled to “Type in the figures”. Entered a £2,000 deposit, 48 monthly payments of £295, a £6,500 final payment and an £18,000 cash price. Closed the result to see the card.
2. “Change the figures” replaced the first total in that card. In a fresh run, chose “Finance” again to keep both cards. Entered the same figures with £280 a month instead.
3. Scrolled between [£22,660](five-buyers/5-upper.png) and [£21,940](five-buyers/5-lower.png). The £15 monthly difference over 48 payments accounts for £720.

**Could compare the totals.** The buyer had to decide which offer suited them.

## Limits

These were separate Chromium sessions using the [journey setup](../../frontend/playwright.journeys.config.ts), a production build, the sample Fiesta YP17 KRI and the test API. No paid AI or live vehicle calls. The phone and tablet sizes were simulated. The large text run doubled the root font size. The temporary browser checks used one worker and no retries. These observations do not replace the five real visitors in #170.
