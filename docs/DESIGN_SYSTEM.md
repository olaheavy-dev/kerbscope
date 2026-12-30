# Kerbscope design system

How the pages look and behave today. The approved mock-ups and their reasons are in [DESIGN_DIRECTION.md](design-review/DESIGN_DIRECTION.md). Writing and layout rules are in [UNVIBE.md](UNVIBE.md).

## Where each thing is defined

| What                                               | Where                                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------------------- |
| Colours, type and corner sizes, for light and dark | `frontend/src/styles/tokens.css`. Components use its names, never a colour code |
| Light, dark, and following the device              | `frontend/src/lib/theme.ts` and `components/ThemeToggle.tsx`                    |
| Logo                                               | `components/Logo.tsx`. The browser tab and phone icons are in `src/app`         |
| Header and footer                                  | `components/SiteHeader.tsx` and `components/SiteFooter.tsx`                     |
| Icons                                              | `components/Icons.tsx`                                                          |
| Car part icons                                     | `components/PartIcon.tsx`, from `lib/vehicles/carParts.ts`                      |

## Building an approved mock-up

The owner chose "New look, keep features" on 25 December 2026. So each page:

- takes the approved layout, logo and colours
- keeps every working feature of today's page, and its checked wording. A mock-up shows the look, not the facts
- shows a number on each marker, and the part's name only beside the chosen one, where it covers no other marker
- keeps today's marker places on the car

## Layout

- **Home:** one chat. It starts with one box, which looks like a number plate, and a car picture, side by side from 1024 px. Below them, "Follow one fault" shows one example in four steps, joined by an amber line (#375). It goes when the chat starts. Once it starts, each answer is a card in one 820 px column, under a strip with the chosen car. A bar at the bottom always has the question box and four buttons, so nobody has to type. On a phone the buttons stand two by two (#522). The strip and the bar stay on the screen when it is at least 512 px high.
- **Show me around:** a card in the chat, opened by a quiet button under the four buttons at the start, or by typing. The car of our logo drives down one road, with a small piece of the real feature in its light (`TourPictures.tsx`). The marks on the road turn white as the person goes on. The solid button opens the feature. Back, Next and Close are quiet, and Next never moves. The picture is the same in light and dark.
- **Hints:** one line with the signpost icon, under the buttons of the first car, quote, rights and comparison card. It says something that the card does not, and "Hide" takes it away. Kept in memory only.
- **The whole report:** opened from the report card in the chat, and saved as the PDF. The car in the light and the answer, then a row for each check, the questions and what was not checked. Two columns from 900 px, with the questions under the answer. Each row says "Good", "Ask about this", "Extra cost", "Problem found" or "Not known", with an icon. No score. The plate is hidden until the person shows it. The PDF is always light, because people print it.
- **View details:** the solid button on a chat card, for every feature, old and new. Use it when the card leaves something out or a form needs more room. A card that already shows everything does not get it. It opens a large window over the chat, and a full screen on a phone. The close button, Esc, a press beside the window and the Back button close it. When the window lists things, the button says how many: "View details (5)".
- **Car result:** a card in the chat. A tinted panel holds the car, its plate and the answer, in green, amber, red or grey. Then a new logbook when there is one, the MOT items in short names with the icon of their part, and four facts with a tick, a red stop sign or a grey dash. The dash means not sure or not known. The four other actions are equal squares on a phone, two in a row on a very narrow one. "View details" has a count only when the card leaves MOT items out. The window has buttons that jump to its parts and "Copy summary", an item with a number on the car has "See it on the car", and each MOT item starts with the tester's own words. While we get the records, a small line drawing of a car drives beside the words, with grey shapes under it. A question and a comparison show the same car, with words for what we are doing. Nothing moves for a person who asks for less motion.
- **Safety recalls:** a card in the chat. A panel at the top says what DVSA knows about this car, in green, red or grey, with the main button. Then up to two recalls for cars like it, and the question for the seller as a speech bubble. The window lists every recall.
- **Similar cars:** a card in the chat. A grey panel has the answer as a fraction ("About 1 in 3") and two bars, blue for this model and grey for all cars. Every bar on the card, also those of the parts, has a track from 0 to 100, so a longer bar is always a larger share. The mileage strip shows the middle half as a band and this car as a dark mark. The label "Also on this car's last MOT" is amber. In the window, the line of all cars is dashed, so colour is not the only difference.
- **Report card in the chat, "In the light" (#384):** the same card that "Save as a picture" saves, so both have the same words in the same order. The car stands in the beam of our logo on royal blue, with its name in white on the blue and never on the light. Then the answer in its tinted band, with the items that it asks about by their short names, and each fact with its result, source and day. Six items at most, the worst first, then a line that counts the rest. On a laptop the buttons stand beside the card. "Save as a picture" is the solid button, because saving is why people open it, and "View details" is quiet. Each save button has its own icon: a framed picture, and a page marked PDF. The box for the number plate is off at first and is the same in the card and the window. The card on the screen follows light and dark. The saved picture is always light.
- **The one box:** yellow with the blue UK band while it waits for a number plate or holds one, and a text box with a chat icon for a question. The button has our logo's car and one word for what a press does: "Go", "Check" or "Ask". While we check, the button shows only the moving car, with "Checking" for a screen reader. The headlights shine blue into a question. The button keeps one width. Below 360 px it has no car, and the word stays.
- **Sides of the page:** 16 px on a phone and 32 px from 640 px, in the header, the page, the Ask bar and the footer. The Ask bar has the same left and right edges as the heading at the start, and as the cards in the chat (780 px at most).
- **Icons in the chat:** each button on a card has an icon for what it does, and each MOT item the icon of its part. A link to another website has the arrow after its words. The icon never stands without words.
- **Garage quote and your rights:** a card in the chat with three lines on what we check, each with an icon, and one solid button that opens the form. In the window the form is on the left and the answer on the right, and one column on a phone. After a check the card has the answer in a tinted panel, up to three facts with icons, and three buttons: "View details", the message or letter, and a pencil to change the answers. Amber is for a wrong total, green for a right one, pale blue for the full refund in the first 30 days, and grey for the rest. A difference that may only be rounding is grey, with a sentence that says so. The answer about the last MOT is under each line in the window, with an icon and words, and no green tick. The car shows under the number plate. "VAT on a garage quote" is open at first and closed below a result. A check that is still running, or that failed, shows on the card too.
- **Compare two cars:** a card in the chat. It shows how the cars differ, both cars and what we did not check. "View details" shows each check. Two columns on every phone from 360 px, and one when the letters are very large. The pictures, plates, names and answers line up, then each check. Tax and ULEZ take one line when both cars have the same known result. The text on how they differ never says which car to buy.
- **When something goes wrong:** what happened, then what to do next, and one main button. The wrong address page and the error page each have one small royal blue picture of our logo's car in the beam (`BeamPictures.tsx`), with a "no through road" sign or a warning triangle. The pictures are drawn in the code, so they need no network, and look the same in light and dark. Both buttons of the error page first check that our server answers. If it does not, a line under them says so, because the browser's own error page would take the place of ours. No joke, because a person may have lost work. "Try again" shows only when a second try can help. A limit for the day has a calm panel with no button, and shows once. No technical words. A server reference shows only when there is one.
- **While a car loads:** shapes in the places that the name, the answer, the car and the faults will take. They do not move with less motion switched on.
- **How answers are made, and the price:** two sections under "Follow one fault" on the home page (#527). They go when the chat starts. About uses the first one too. The price section shows the free version until `PAID_CHECKS_ON` in `lib/pricing.ts`. The old address `/pricing` goes to it.
- **About and Privacy:** a title beside a picture, then sections. Rows that open hold the details on Privacy. A dashed box marks words that are still to write. No page links to them yet.
- No side menu (#124).

## Parts

- **Number plate:** yellow (`#F5B800`) with black letters and a band in the same blue as the main button. The yellow keeps the two apart, so do not put the band beside a button. Yellow is for plates only. Each plate, and each box for one, has the band.
- **Main colour:** royal blue, for the logo, the main button, links, icons, the focus ring and a chosen item. On a dark page, links and icons use a lighter blue than the button. The reasons are in [0009](decisions/0009-royal-blue-main-colour.md).
- **Green:** only for good news, such as a pass, a check that found nothing, a right total or "Copied". It uses `status-success` and `status-success-soft`. `frontend/src/styles/colourMeaning.test.ts` fails if a good answer uses the main colour.
- **Icon tiles:** `IconTile`, a white icon on the solid blue of the main button. They are square and do nothing when pressed, because buttons are pills. A tile that says how something is keeps its colour: amber for "ask about this", red for a fault, green for good. The owner chose "White on solid blue" on 29 December 2026.
- **Car part icons:** `PartIcon` draws every car part on one 24 by 24 grid with one line of 1.75, like the icons on our buttons. The drawings are our own, in `components/partDrawings.ts`. `lib/vehicles/carParts.ts` is the only place that says which part has which icon. The name always stands beside the icon. A part with no fair picture has the nut. The table is in [the plan](superpowers/plans/2026-12-29-car-part-icons.md).
- **Digits:** normal ones. Equal-width digits (`tabular-nums`) only in columns of money, because they leave gaps around a 1.
- **Tick boxes and circles:** in the site's own colours in light and dark (`globals.css`).
- **Dark panels:** `dark-panel` in `tokens.css` stays dark in both themes, focus ring included. It sets only the colours that a panel uses today. `brand-band` makes it a deep royal blue, for the top and the middle of About. Its main button is white, because a blue button is hard to see on it.
- **How Kerbscope worked this out:** closed under each answer. Opened, it lists in plain words who chose the topic, which records and rules were checked, and what the AI did. No "verified", "JEV", "AG-UI" or "agent" on any page (#123, #125).
- **Four choices:** when the AI cannot choose, "What do you need help with?" with "Car history and MOT", "A garage quote", "Your rights" and "Write a letter". The question is kept.
- **Letters and messages:** a person can edit them, and must confirm them before "Copy" works. Kerbscope never sends them.
- **The car:** "View details" opens a picture with numbered markers first. "View in 3D" opens the model. When an MOT answer names a part we can place, "See it on the car" opens the same window in 3D with that item selected. Keep the selected number and name above the model in the window.
- **Part comparisons** open from “See what this looks like”. Keep the example label above the scrolling content. Place the good part on the left and the damaged one on the right, with a caption for each. Both turn together. Keep the explanation and seller question when 3D fails.

## Access for everyone

- Text contrast of at least 4.5:1, and 3:1 for borders and icons, in both themes
- Everything that people press is at least 44 px high
- No sideways scroll at 360 px
- A clear focus ring, and no movement when the device asks for less motion
