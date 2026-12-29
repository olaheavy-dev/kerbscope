# 0009. Royal blue is the main colour, and green means only "good"

Date: 2026-12-29
Status: Accepted

## Context

Kerbscope's main colour was a dark green, on the logo, the buttons and the links. Green was also the colour of good news, such as an MOT pass. So one colour said two things. The owner wanted to look at blue, and saw pictures of the home page and the logo in each shade ([#382](https://github.com/olaheavy-dev/kerbscope/issues/382)).

## Decision

The owner's main reason, on 29 December 2026: "Royal blue and yellow are the plate number colors so it makes sense to build around it". Those are the blue band and the yellow of a UK number plate. Not every plate has the band.

1. The main colour is royal blue: the logo, the main button, links, icons, the focus ring and a chosen item. In light mode it is `#23479E`. The owner chose "Royal blue" over "Keep green (Recommended)", also "because it is bright and energetic", and chose it again after seeing that most car checkers in our review use blue.
2. In dark mode, buttons and the logo are `#2F63D8` with white text. The owner chose "C Royal, white text" over "B Clear blue (Recommended)" and "A Sky blue".
3. That blue is too dark for words on a dark page (3.5:1, and [WCAG 2.2](https://www.w3.org/TR/WCAG22/#contrast-minimum) asks for 4.5:1). So links, icons and small text there are `#6CB2FF` (8.4:1).
4. Green (`status-success`) means "good" and nothing else. It needs a check that ran and found nothing wrong. "Not known", "not checked" and "no total to compare" are never green, and the line of the mileage is blue, because it only shows the readings. `greenStates.test.tsx` has the list of good results.
5. On the deep blue band of the About page, the main button is white, because a blue button is hard to see there.
6. The blue band of the plates that we draw is the same blue as the main button in each mode. It was `#1D4ED8`. The owner asked "Should we match with the blue band on the plate ?" and chose "A: plate takes our blue (Recommended)", over "B: we take the plate's blue" and "Keep two blues". Two blues that are almost the same look like a mistake. White letters on the band are 8.5:1 in light mode and 5.4:1 in dark mode.

The colours are in `frontend/src/styles/tokens.css`. These tests keep the rules: `tokens.test.ts` works out the contrast of each pair and checks that the band and the button match, `colourMeaning.test.ts` fails when a good answer uses the main colour, `greenStates.test.tsx` shows every card in every state and fails when green is on anything that is not on its list, `draw.test.ts` reads the colours of the saved report card, and `logoPictures.test.ts` reads those of the icon files.

## Consequences

- Green now always tells the person something about the car, the quote or the action.
- Most car checkers in our review use blue, so the logo's shape, its car in a beam of light, must set Kerbscope apart.
- Blue and yellow now look like one family. Yellow stays for number plates and the one box on the home page, and is not a second button colour.
- The band of a plate and the main button are one blue, on purpose. The yellow of the plate must stay between them, so that a person can see which part is the plate and which is the button.
- The owner saw the real pages in royal blue on 29 December 2026 and chose "Approve (Recommended)".
- The books in the pictures on the Pricing and Privacy pages were green and clashed with the blue. The owner chose "Turn the books blue (Recommended)". Only the covers changed colour.
- The cars in our pictures keep their soft grey green paint, from the time when green was our colour. The owner chose "Keep them for now (Recommended)".
- Mock-ups and plans from before this date stay green, as history.

## Alternatives considered

- **Keep green:** no work, but one colour keeps two meanings. It was the recommendation.
- **Clear blue or sky blue in dark mode:** easier to see on a dark page, and one blue could do every job, but with dark text on the buttons. The owner preferred white text.

## Sources

- The owner's choices and the contrast figures, issue #382: https://github.com/olaheavy-dev/kerbscope/issues/382
- The pictures the owner chose from: [light shades](../design-review/royal-blue/light-shades.png) and [dark shades](../design-review/royal-blue/dark-shades.png)
- Contrast, WCAG 2.2: https://www.w3.org/TR/WCAG22/#contrast-minimum
