# Product direction

**Date:** 2026-12-24
**Status:** the owner set the goal, confirmed the feature order and approved the 3D prototype.

The owner asked for "features that will be useful to everyday car users, easily relatable and would impress recruiters", and for a way to take the 3D car further. This page records that discussion. The [product blueprint](../PRODUCT_BLUEPRINT.md) stays the long list of ideas; this page says what comes first.

## The journey we are building

```mermaid
flowchart LR
  A[Enter a number plate] --> B[See the car in its real colour]
  B --> C[Tap a problem on the car]
  C --> D[Read what it means in plain English]
  D --> E[Decide: buy, negotiate or walk away]
```

## What works today

| Feature | State on 24 December 2026 |
| --- | --- |
| Tax, MOT, mileage and ULEZ check from a number plate | Works, with the bugs listed below |
| Consumer rights check and complaint letter | Works inside the assistant, with open bugs #72, #75 and #86. The rights page is not built (#29) |
| Garage quote check | Demo only: it checks the sums on example lines, and people cannot enter their own quote (#27) |
| PCP or finance deal check | The calculation is written, but no page uses it (#27) |
| Saved cars | Stored by the API, with no sign in or list to come back to (#62, #63) |
| Notes for negotiating with the seller | Not built |
| 3D car | A general car of the right body shape opens from "View in 3D" on the car page (see "The car in 3D") |

Kerbside is not deployed, so nobody outside the project can use it yet.

## Features, in order

### First: fix what misleads people

- The first question typed on the home page is never answered (#59).
- MOT passes show in red (#58).
- The green shield can show for a car with an expired MOT (#85).
- A provider error, such as a mistyped plate, looks like a crash (#60).
- The rights form assumes cash (#75, fixed on a branch that is waiting for review).
- "Write a complaint to the dealer" gets an MOT check (#86), and some labels still say "verified" (#87).

### Then: four features

| Order | Feature | The driver's question | What a recruiter sees |
| --- | --- | --- | --- |
| 1 | **Should I buy it?** The problems found, questions to ask the seller, points to negotiate on, and what was not checked | "Is this a good buy?" | AI answers built only from checked facts |
| 2 | **Tap the car.** Each MOT problem sits on the right part, in plain English | "What does this MOT note mean?" | Interactive 3D driven by real data |
| 3 | **Check my garage quote.** Take a photo, the AI reads it, the person confirms the lines, and code checks the sums and the MOT history | "Am I being overcharged?" | AI image reading with human approval |
| 4 | **Compare two cars** side by side | "Which one should I get?" | Product thinking at low cost |

The rights page (#29) stays on the list after these. Quote photos are also covered by #7. "Should I buy it?" and "Compare two cars" need issues before work starts.

### Limits we state openly

- **Finance, theft and write-offs are not checked.** "Should I buy it?" must say so. The checks need paid data.
- **We cannot say a repair price is too high.** We can check the sums today. Matching each line to the MOT history still has to be built. A price judgement needs a trusted source of repair prices, which we do not have.
- **Quote photos cost money to read,** because each one is an AI call. The owner approves that spend first.

### A demo recruiters can open

A public demo with sample cars matters as much as any single feature. It can run on sample data with no paid AI calls. Hosting is an owner decision. Sign in and usage limits (#62) come before live AI is open to the public.

## The car in 3D

### What we have

The car page shows a flat WebP picture first. The colour in the picture does not change to match the DVLA record.

"View in 3D" opens a 3D car of the same body shape, in the DVLA colour. It turns, and each MOT item is a button on the part it names. When the MOT text gives no side, the button sits in the middle and the page says so. The picture still comes first.

- **Hatchback:** a realistic model file, "Hot Hatchback" by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars), licensed CC BY 4.0. The page credits the author, and `frontend/src/assets/vehicles/3d/LICENCE.md` lists our changes. When the MOT text says where a fault is, the real part lights up, such as one brake disc. It is a general design, not a real make or model.
- **The other five shapes:** drawn by our own code (`frontend/src/components/car3d/`), so they have no model file or licence. They look simpler.

The owner compared both hatchbacks side by side on 24 December 2026 and chose the realistic one (#102). Opening 3D downloads 846 KB for it, against 277 KB for the simple one.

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

Exact 3D for every make and model is not planned: it would need licensed model files.

### Sources considered

| Option | Cost and licence | View |
| --- | --- | --- |
| `three`, `@react-three/fiber`, `@react-three/drei` | Free, MIT. They accept our React 19.3.1 | Approved on 24 December 2026 for the prototype |
| [Kenney Car Kit](https://kenney.nl/assets/car-kit) | Free, CC0 | Good for a first test, but game style cars may look like toys |
| [RG Poly car pack](https://rg-poly.itch.io/cars-low-poly-massive-car-pack) | 26 cars free, CC0 | Same concern |
| [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars) | 12 free cars, CC BY 4.0 (credit needed). No van or estate | Used for the hatchback. The saloon, SUV and coupe could follow |
| [IMAGIN.studio](https://docs.imagin.studio/api-integration/manuals/getting-started) | Pictures by make, model and colour. No public price found, and the pictures stay its property | Later, if exact models matter enough to pay |

## Still to decide

| Question | Recommendation |
| --- | --- |
| Where to host the public demo, and what it may cost each month? | The owner chose "Decide later" on 24 December 2026. Ask again when the misleading bugs above are fixed. The options were a server the owner already runs (recommended: no extra cost and always on), the Render free plan and Azure Container Apps |
| Cover car finance commission complaints? | Later. The [FCA dropped its compensation scheme](https://www.fca.org.uk/news/statements/fca-not-defend-motor-finance-scheme-legal-challenges-sets-out-no-scheme-plans) on 15 December 2026 and the position is still changing |

Ideas left for later: EV checks, insurance renewal, lease return charges and a selling pack.
