# Product direction

**Date:** 2026-12-24
**Status:** the owner set the goal, confirmed the feature order and approved the 3D prototype.

The owner asked for "features that will be useful to everyday car users, easily relatable and would impress recruiters", and for a way to take the 3D car further. This page records that discussion. The [product blueprint](../PRODUCT_BLUEPRINT.md) stays the long list of ideas; this page says what comes first.

## The goal

On 26 December 2026 the owner said: "this should be a chatgpt or claude of cars", and "needs to be chat first all features we can add a expand button or design it that way".

So the product is one conversation about cars. Each feature opens in it as a short card, and "View details" shows the rest in a large window over the chat (#258). Follow-up questions build on what was said before (#63). The facts still come only from checked records, and code still writes the figures and the legal words. A trial (#278) tests whether the AI can safely write more.

On the same day the owner set its limit: "answer only relatable questions abour buying cars". Asked about people who already own the car, the owner chose "Buying and owning": garage quotes, the next MOT and returning a faulty car stay in. For anything else the chat says what it can help with (#288).

## The journey we are building

```mermaid
flowchart LR
  A[Enter a number plate] --> B[See the car in its real colour]
  B --> C[Tap a problem on the car]
  C --> D[Read what it means in plain English]
  D --> E[Decide: buy, negotiate or walk away]
```

## What works today

| Feature | State on 25 December 2026 |
| --- | --- |
| Tax, MOT, mileage and ULEZ check from a number plate | Works |
| Consumer rights check and complaint letter | Works. The check (#146, #147) and its letter (#148) open in the chat, in a large window (#299), also from the car page (#192). A typed question never gets a letter (#116) |
| Garage quote check | People can type in a quote in the chat (#299), and we check its sums and its VAT (#142). With a number plate, it shows which lines look like items on the last MOT (#143). It drafts a polite message to the garage, which the person changes, confirms and sends (#144) |
| PCP or finance deal check | The calculation is written, but no page uses it (#155) |
| Saved cars | Stored by the API, with no sign in or list to come back to (#62, #63) |
| "Should I buy it?" | Works on the car page and in the chat on the home page: one plain answer, each fault on the car, and questions for the seller. It also gives points for the price talk (#140), and a short list before the next MOT (#141) |
| Notes for negotiating with the seller | Works: recorded faults with their dates, never an amount (#140) |
| 3D car | A general car of the right body shape opens from the chat or the car page (see "The car in 3D") |

Kerbscope is not deployed, so nobody outside the project can use it yet.

## Features, in order

### Four features first

The owner agreed this order on 24 December 2026, after the check of other products below.

| Order | Feature | The driver's question | What a recruiter sees |
| --- | --- | --- | --- |
| 1 | **Should I buy it?** The problems found, each shown on the car with its date, questions to ask the seller, points to negotiate on, a short "before the next MOT" list, and what was not checked | "Is this a good buy?" | AI answers built only from checked facts, with interactive 3D |
| 2 | **Check my garage quote.** Take a photo, the AI reads it, the person confirms the lines, and code checks the sums and the MOT history (#27) | "Am I being overcharged?" | AI image reading with human approval |
| 3 | **Rights page and letters.** The rights that apply and a letter filled in from the car's own record (#29) | "Can I give this car back?" | Legal wording that comes only from checked sources |
| 4 | **Compare two cars** side by side, kept small | "Which one should I get?" | Product thinking at low cost |

Tapping a problem on the car is built, so it is now part of the first feature. Quote photos are #145. MOT preparation is a short list inside "Should I buy it?", because good free versions already exist.

### Epics

An epic is a parent issue, and its steps are the sub-issues under it. GitHub shows how many steps are done. The owner asked for them on 25 December 2026.

| Epic | Issue |
| --- | --- |
| Should I buy it? | #139 |
| Check my garage quote | #27 |
| My rights, and a letter to send | #29 |
| Compare two cars | #151 |
| Every feature in the chat | #258 |
| Know when something breaks | #263 |
| Production-grade chat | #287 |
| Is this finance deal fair? | #155 |
| Recalls and common faults | #159 |
| Sign in and saved cars | #160, with its design in #211 |
| Clear error and loading pages | #31 |
| Public website | #165 |
| Videos and ads | #171 |
| Page design review | #198 |
| Guides | #297 |

### How each feature compares with what exists

Checked on 24 December 2026, at phone size, using only free parts and no accounts. "Tried" means we ran it. "Read" means we only read its page.

| Feature | What we looked at | What we saw | What we can do better |
| --- | --- | --- | --- |
| Should I buy it? | Tried: [Motty](https://www.askmotty.co.uk/), [AutoAid](https://auto-aid.app/used-car-check), [VehicleScore](https://vehiclescore.co.uk/), [Vehicle Smart](https://vehiclesmart.com/), all with the same car | Motty's verdict called a failed MOT a red flag without saying it was in 2019 and passed the same day. VehicleScore gave 662 out of 999, with the worn brakes and tyres listed only further down. Vehicle Smart shows the full dated MOT record without explaining it. AutoAid is the closest to our plan: a dated timeline, a note that a fail then a pass can mean a repair, seller questions from the record and a viewing checklist. It gives no overall answer | One short answer in words, each fault shown on the car with its date and what happened next, and never counting "unknown" as good |
| Garage quote | Tried: [AutoAid](https://auto-aid.app/quote), [PriceMyRepair](https://pricemyrepair.co.uk/car-repair-quote-checker/) | Both compare the price with a typical range. AutoAid also reads a photo or PDF and asks the person to check the figures, which is part of our plan. We gave AutoAid a made-up quote whose lines and VAT come to £385.20 but whose total says £480. Its result did not mention the difference. PriceMyRepair takes only the total. Neither result used the car's MOT history | Check the sums and VAT, and match each line to the MOT history |
| Rights and letters | Read: [FaultyCar](https://faultycar.co.uk/) (free verdict, £89 for the full platform), [MotoristDefender](https://theaidefenders.co.uk/motorist-defender/) (£9 a letter), [Which?](https://www.which.co.uk/consumer-rights/letter/letter-rejecting-a-new-or-used-car-bought-from-a-dealer-aeziX3M7tYNw) (free template, every blank filled in by hand) | Many letters exist. The free one we read is a blank template | A free letter filled in from the car's record, with sourced legal wording |
| MOT preparation | Tried: [Car Tax Check](https://cartaxcheck.co.uk/mot-pre-check/), [The MOT Files](https://motfiles.co.uk/mot-checklist) | Car Tax Check is free and already good: a score, a checklist and the last test's advisories. The MOT Files explains each advisory with a typical price | Little. Even faults that come back across tests are already grouped by AutoAid, so keep it small |
| Compare two cars | Tried: [CarCostCheck](https://www.carcostcheck.co.uk/compare). Read: [MotorFacts](https://motorfacts.co.uk/compare), whose form we could not complete | CarCostCheck compares costs, mileage and MOT pass rate for free, but charges £9.48 for its verdict and two full checks. MotorFacts says it shows for free which car is ahead on each row and why | Little: each car's faults side by side in 3D. Keep it small |

We searched for a UK consumer product that shows a car's own MOT faults on a picture or 3D car and did not find one. That is not proof that none exists.

### Rivals seen on 26 December 2026

The owner found Car-Report and shared two of its pages and three pictures. Its site refuses automated readers, so the rest comes from a web search. CarGPT also refused, so what we know about it is only from a search.

| Rival | What it offers |
| --- | --- |
| [Car-Report](https://car-report.co.uk/) | The closest so far, and free to use as far as we saw. A report by number plate, a chat, a comparison, saved cars, model research, an MOT forecast, guides, and a camera to read a plate |
| [CarGPT](https://cargpt.uk/) | A chat about UK cars that uses DVLA and MOT records when a question has a plate. It says that it gives values from market listings |
| [Folt](https://folt.co.uk/) | A free check, and an AI report with recalls, seller questions and running costs for £4.99. No conversation |

**What we take from Car-Report**

| What it does | What we do | Issue |
| --- | --- | --- |
| Lists safety recalls, and says whether DVSA has flagged one on the car | Done, as a card in the chat. It leaves out a recall whose build dates do not fit | #131 |
| Compares mileage and MOT failures with about 1,000 similar cars | Done, with one figure and the number of tests | #132 |
| Points out a logbook issued in the last 3 months | Add to the car card, without calling it a new owner | #260 |
| Has a viewing checklist to tick | Add to the car card, with this car's own MOT items first | #260 |
| Shows yearly running costs | In batch 6, before launch, with a source for each figure | #289 |
| Asks whether the report was useful | Done, under each answer in the chat | #281 |
| Gives an estimated value | No free source found yet. Buyers will ask for it | None yet |
| Reads a plate with the camera | A later idea. The AI cost and privacy need checking first | None yet |

**What we do not copy**

- **A score out of 100.** It hides the reasons. Theirs gave 87 to a car without a check for finance, theft or a write-off, and said so elsewhere on the page.
- **An MOT forecast as a percentage.** The owner entered 68,500 miles for a car whose last MOT, a month before, was at 15,430. It accepted 53,070 miles in a month and still said "low" risk. Its tyre risk was 21% here, while its report gave 2.9% for similar cars.
- **A public page for each real number plate.** Search engines list them. We keep plates out of addresses (#61).

**Mistakes that our rules prevent.** Its AI summary said that two MOTs were eleven days apart, when its own dates are 21 days apart. It named common faults and repair prices without a source. A chat answer in the owner's pictures, which do not name the site, gave a pass rate of 78.2% above a card that said 86%. The dates and the two pass rates are now test cases for the trial of AI-written answers (#278).

**Where we are ahead:** faults shown on the car, a garage quote checked against the last MOT, and rights with a letter. We did not see these on Car-Report, but we have not read its whole site.

### Limits we state openly

- **Finance, theft and write-offs are not checked.** "Should I buy it?" must say so. The checks need paid data.
- **We cannot say a repair price is too high.** We can check the sums today. Matching each line to the MOT history still has to be built. A price judgement needs a trusted source of repair prices, which we do not have.
- **Quote photos cost money to read,** because each one is an AI call. The owner approves that spend first.

### What it costs to run

In pounds. Dollar prices use [HMRC's rate](https://www.trade-tariff.service.gov.uk/exchange_rates) for December 2026: £1 = $1.3158.

| Use | Cost to us | How we know |
| --- | --- | --- |
| Check a car without a question | No AI cost, and the records are free | [DVLA's terms](https://register-for-ves.driver-vehicle-licensing.api.gov.uk/terms-and-conditions) say that the service is free now, and that it may charge later |
| Choose the topic of a question | 0.005p | Measured: 165 calls cost about 0.8p |
| Choose which facts to show | About 0.02p | Measured on 28 December 2026: 60 answers about the made-up cars cost about 1.1p before VAT with Claude Haiku 5.5 ([result](../evals/2026-12-28-haiku-facts.md)), at [Anthropic's prices](https://platform.claude.com/docs/en/about-claude/pricing). Records of real cars may be longer |
| The most that the AI can cost | £1 a day, so £31 in a 31-day month | The server stops paid calls at the limit (#280). VAT is not counted |
| Hosting | At most about £15 a month, plus storage | The owner chose a server that the owner already runs, which costs nothing extra if the app fits, and a Neon database on a plan that charges for use: about $19 a month at most (#166, 26 December 2026) |

1,000 questions cost about 25p before VAT, if real records are about as long as the made-up ones. New costs go in this table, in pounds, with their source and date. Checked on 25 December 2026, the AI prices, the limit and the host on 27 December, and the cost of choosing facts on 28 December.

### A demo recruiters can open

A public website that recruiters can try matters as much as any single feature. It uses real records, and recruiters get real number plates to try. Made-up cars are for our own testing only (#314). The owner chose the host on 26 December 2026 (#166), and #256 lists what must be ready. Sign in and usage limits (#62) come before live AI is open to the public.

## The car in 3D

### What we have

The car page and "View details" in the chat show a flat WebP picture first. The colour in the picture does not change to match the DVLA record.

"View in 3D" opens a 3D car of the same body shape, in the DVLA colour. When a side matters and the MOT text gives none, the pin sits in the middle and the viewer says so.

In the chat, ask "What does this mean?" about an MOT item. If we can place it, "See it on the car" opens the same window in 3D facing that item. The car turns when you choose a different pin. The number matches the full list, even if the item takes the last of the [six pin spaces](../../frontend/src/components/chat/CarDetails.tsx). Closing the window stops the drawing and returns you to your answer.

When the wording and grade support a [part comparison](../superpowers/plans/2026-12-28-part-comparisons.md), “See what this looks like” opens a good and a damaged part together. Turn both to compare the surfaces. The label stays visible as you read. If 3D fails, the picture and explanation stay available.

- **Hatchback, saloon, SUV and coupe:** realistic models using the collection ("Hot Hatchback", "Sport Sedan", "Luxury SUV" and "Grand Tourer") by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars), licensed CC BY 4.0. The crossover pairs a smoothed [Mint Compact SUV](https://mint.gg/free-3d-models/compact-suv) body (CC0) with the Luxury SUV cabin and running gear. The page credits the sources, and `frontend/src/assets/vehicles/3d/LICENCE.md` lists our changes. When the MOT text says where a fault is, the real part lights up, such as one brake disc. Each car shows a general body shape.
- **Estate:** our conversion of the Sport Sedan under the same licence, with a longer roof, rear side windows and a tailgate.
- **Van:** [Mint’s White Delivery Van](https://mint.gg/free-3d-models/white-delivery-van) with the wheels, brakes and cab from [Tevy](https://tevy.dev/models/delivery-van), both CC0. The van has separate discs and callipers. A fault with no matching part in the file, such as a worn pad, keeps its pin without lighting up a different part.

The owner compared both hatchbacks side by side on 24 December 2026 and chose the realistic one (#102). In that comparison, opening 3D downloaded 846 KB for it, against 277 KB for the simple one.

The pictures come in two kinds:

- **Six defaults, one for each body shape:** hatchback, saloon, SUV, estate, coupe and van.
- **Fifteen specific models:** Audi A3, BMW 3 Series, Ford Fiesta, Ford Focus, Honda CR-V, MINI Cooper, MINI Countryman, Nissan Qashqai, Peugeot 3008, Toyota C-HR, Toyota Yaris, Vauxhall Astra, Vauxhall Corsa, Volkswagen Golf and Volkswagen Polo (PR #46 and PR #98).

If the model and the body shape both match one of these, that picture is shown. Any other car gets the default for its body shape, so a Focus estate shows the default estate.

### How that compares with the cars people buy

The best selling used cars of 2025, from [SMMT figures reported by Carwow](https://www.carwow.co.uk/news/10276/best-selling-used-cars-2025):

| Rank | Car | Own picture? |
| --- | --- | --- |
| 1 | Ford Fiesta | Yes |
| 2 | Vauxhall Corsa | Yes |
| 3 | Volkswagen Golf | Yes |
| 4 | Ford Focus | Yes |
| 5 | BMW 3 Series | Yes |
| 6 | Mini Cooper | Yes |
| 7 | Volkswagen Polo | Yes |
| 8 | Vauxhall Astra | Yes |
| 9 | Nissan Qashqai | Yes |
| 10 | Audi A3 | Yes |

All ten now have a picture. One gap is left. Each specific picture also shows one version of the model, whatever year the car is, so an older Focus gets a newer Focus picture.

### The plan

1. **All six 3D shapes: built.** The owner tried the prototype and chose the picture first, with a "View in 3D" button. A device that cannot draw 3D keeps the picture.
2. **More specific cars: done.** PR #98 added the seven missing best sellers and labels every car picture as an illustration.

3. **Better 3D (epic #300).** All six shapes use realistic files (#301 and #304). The chat opens the car at the chosen fault (#302). The chat also shows examples of brake disc wear, tyre tread wear, a broken coil spring and a split suspension bush (#303).

Exact 3D for every make and model is not planned: it would need licensed model files.

### Sources considered

| Option | Cost and licence | View |
| --- | --- | --- |
| `three`, `@react-three/fiber`, `@react-three/drei` | Free, MIT. They accept our React 19.3.1 | Approved on 24 December 2026 for the prototype |
| [Kenney Car Kit](https://kenney.nl/assets/car-kit) | Free, CC0 | Good for a first test, but game style cars may look like toys |
| [RG Poly car pack](https://rg-poly.itch.io/cars-low-poly-massive-car-pack) | 26 cars free, CC0 | Same concern |
| [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars) | 12 free cars, CC BY 4.0 (credit needed). No van or estate | Used for the hatchback, saloon, SUV parts and coupe |
| [Mint Compact SUV](https://mint.gg/free-3d-models/compact-suv) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | Body for the SUV |
| [IMAGIN.studio](https://docs.imagin.studio/api-integration/manuals/getting-started) | Pictures by make, model and colour. No public price found, and the pictures stay its property | Later, if exact models matter enough to pay |

## Still to decide

| Question | Recommendation |
| --- | --- |
| Cover car finance commission complaints? | Later. The [FCA dropped its compensation scheme](https://www.fca.org.uk/news/statements/fca-not-defend-motor-finance-scheme-legal-challenges-sets-out-no-scheme-plans) on 15 December 2026 and the position is still changing |

Ideas left for later: EV checks, insurance renewal, lease return charges and a selling pack.
