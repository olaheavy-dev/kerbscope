# 0009. Royal blue is the main colour, and green means only "good"

Date: 2026-12-29
Status: Accepted

## Context

Kerbscope's main colour was a dark green, on the logo, the buttons and the links. Green was also the colour of good news, such as an MOT pass. So one colour said two things. The owner wanted to look at blue, and saw pictures of the home page and the logo in each shade ([#382](https://github.com/olaheavy-dev/kerbscope/issues/382)).

## Decision

The owner's main reason, on 29 December 2026: "Royal blue and yellow are the plate number colors so it makes sense to build around it". Those are the blue band and the yellow of a UK number plate. Not every plate has the band, and our blue is not the same shade as the band that we draw (`#1D4ED8`).

1. The main colour is royal blue: the logo, the main button, links, icons, the focus ring and a chosen item. In light mode it is `#23479E`. The owner chose "Royal blue" over "Keep green (Recommended)", also "because it is bright and energetic", and chose it again after seeing that most car checkers in our review use blue.
2. In dark mode, buttons and the logo are `#2F63D8` with white text. The owner chose "C Royal, white text" over "B Clear blue (Recommended)" and "A Sky blue".
3. That blue is too dark for words on a dark page (3.5:1, and [WCAG 2.2](https://www.w3.org/TR/WCAG22/#contrast-minimum) asks for 4.5:1). So links, icons and small text there are `#6CB2FF` (8.4:1).
4. Green (`status-success`) means "good" and nothing else.
5. On the deep blue band of the About page, the main button is white, because a blue button is hard to see there.

The colours are in `frontend/src/styles/tokens.css`. Two tests keep the rules: `tokens.test.ts` works out the contrast of each pair, and `colourMeaning.test.ts` fails when a good answer uses the main colour.

## Consequences

- Green now always tells the person something about the car, the quote or the action.
- Most car checkers in our review use blue, so the logo's shape, its car in a beam of light, must set Kerbscope apart.
- Blue and yellow now look like one family. Yellow stays for number plates and the one box on the home page, and is not a second button colour.
- The button is close to the blue band of the number plate (1.2:1 between the two in dark mode, and 1.3:1 in light mode). The yellow of the plate must stay between them, so that a person can see which part is the plate and which is the button.
- Two page pictures still have green books, on Pricing and Privacy. The owner decides on each.
- Mock-ups and plans from before this date stay green, as history.

## Alternatives considered

- **Keep green:** no work, but one colour keeps two meanings. It was the recommendation.
- **Clear blue or sky blue in dark mode:** easier to see on a dark page, and one blue could do every job, but with dark text on the buttons. The owner preferred white text.

## Sources

- The owner's choices and the contrast figures, issue #382: https://github.com/olaheavy-dev/kerbscope/issues/382
- The pictures the owner chose from: [light shades](../design-review/royal-blue/light-shades.png) and [dark shades](../design-review/royal-blue/dark-shades.png)
- Contrast, WCAG 2.2: https://www.w3.org/TR/WCAG22/#contrast-minimum
