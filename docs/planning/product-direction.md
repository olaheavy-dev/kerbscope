# Product direction

**Date:** 2026-12-24
**Status:** direction set by the owner. The 3D prototype waits for approval of its packages (see "Still to decide").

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
| Consumer rights check and complaint letter | Works inside the assistant. The rights page is not built (#29) |
| Garage quote check | Demo only: it checks the sums on example lines, and people cannot enter their own quote (#27) |
| PCP or finance deal check | Designed, not built (#27) |
| Saved cars | Stored by the API, with no sign in or list to come back to (#62, #63) |
| Notes for negotiating with the seller | Not built |
| 3D car | Not built: the cars are flat pictures (see "The car in 3D") |

Kerbside is not deployed, so nobody outside the project can use it yet.

## Features, in order

### First: fix what misleads people

- The first question typed on the home page is never answered (#59).
- MOT passes show in red (#58).
- The green shield can show for a car with an expired MOT (#85).
- A provider error, such as a mistyped plate, looks like a crash (#60).

### Then: four features

| Order | Feature | The driver's question | What a recruiter sees |
| --- | --- | --- | --- |
| 1 | **Should I buy it?** The problems found, questions to ask the seller, points to negotiate on, and what was not checked | "Is this a good buy?" | AI answers built only from checked facts |
| 2 | **Tap the car.** Each MOT problem sits on the right part, in plain English | "What does this MOT note mean?" | Interactive 3D driven by real data |
| 3 | **Check my garage quote.** Take a photo, the AI reads it, the person confirms the lines, and code checks the sums and the MOT history | "Am I being overcharged?" | AI image reading with human approval |
| 4 | **Compare two cars** side by side | "Which one should I get?" | Product thinking at low cost |

The rights page (#29) stays on the list after these.

### Limits we state openly

- **Finance, theft and write-offs are not checked.** "Should I buy it?" must say so. The checks need paid data.
- **We cannot say a repair price is too high.** We can check the sums and whether the MOT history supports the work. A price judgement needs a trusted source of repair prices, which we do not have.
- **Quote photos cost money to read,** because each one is an AI call. The owner approves that spend first.

### A demo recruiters can open

A public demo with sample cars matters as much as any single feature. It can run on sample data with no paid AI calls. Hosting is an owner decision. Sign in and usage limits (#62) come before live AI is open to the public.

## The car in 3D

### What we have

The cars are flat WebP pictures, not 3D models. The colour in the picture does not change to match the DVLA record.

- **Six defaults, one for each body shape:** hatchback, saloon, SUV, estate, coupe and van.
- **Eight specific models:** Audi A3, Ford Focus, Honda CR-V, MINI Countryman, Peugeot 3008, Toyota C-HR, Toyota Yaris and Vauxhall Corsa (PR #46).

If a car matches one of the eight, its own picture is shown. Any other car gets the default for its body shape.

### How that compares with the cars people buy

The best selling used cars of 2025, from [SMMT figures reported by Carwow](https://www.carwow.co.uk/news/10276/best-selling-used-cars-2025):

| Rank | Car | Own picture? |
| --- | --- | --- |
| 1 | Ford Fiesta | No |
| 2 | Vauxhall Corsa | Yes |
| 3 | Volkswagen Golf | No |
| 4 | Ford Focus | Yes |
| 5 | BMW 3 Series | No |
| 6 | Mini Cooper | No |
| 7 | Volkswagen Polo | No |
| 8 | Vauxhall Astra | No |
| 9 | Nissan Qashqai | No |
| 10 | Audi A3 | Yes |

Two gaps follow. The Fiesta is the best seller and our main sample car (YP17 KRB), and it shows the default hatchback. Each specific picture also shows one version of the model, whatever year the car is, so an older Focus gets a newer Focus picture.

### The plan

1. **One real 3D hatchback.** It turns, takes the DVLA colour and has MOT points people can tap. The current picture stays as the fallback for slow devices and for people who prefer reduced motion. The owner looks at it before any more are made.
2. **The other five shapes,** if the first one looks good.
3. **More specific cars.** Add the seven missing best sellers, starting with the Fiesta, and label every car picture as an illustration.

Exact 3D for every make and model is not planned: it would need licensed model files.

### Sources considered

| Option | Cost and licence | View |
| --- | --- | --- |
| `three`, `@react-three/fiber`, `@react-three/drei` | Free, MIT. Current versions accept our React 19.3.1 | Recommended for drawing the car |
| [Kenney Car Kit](https://kenney.nl/assets/car-kit) | Free, CC0 | Good for a first test, but game style cars may look like toys |
| [RG Poly car pack](https://rg-poly.itch.io/cars-low-poly-massive-car-pack) | 26 cars free, CC0 | Same concern |
| [IMAGIN.studio](https://docs.imagin.studio/) | Pictures by make, model and colour. No public price found, and the pictures stay its property | Later, if exact models matter enough to pay |

## Still to decide

| Question | Recommendation |
| --- | --- |
| Add the three 3D packages for a prototype on its own branch? | Yes. They are free, and the prototype shows whether the look works before more is built |
| Where to host the public demo, and what it may cost each month? | Decide when the four misleading bugs are fixed |
| Cover car finance commission complaints? | Later. The [FCA dropped its compensation scheme](https://www.fca.org.uk/news/statements/fca-not-defend-motor-finance-scheme-legal-challenges-sets-out-no-scheme-plans) on 15 December 2026 and the position is still changing |

Ideas left for later: EV checks, insurance renewal, lease return charges and a selling pack.
