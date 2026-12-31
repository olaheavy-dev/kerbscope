# Plain car pictures

They are illustrations of a shape or a model, not photos of a real car.

## Six general shapes

These are still views of the [Kerbscope models](vehicles/3d/LICENCE.md). That file lists the original downloads, authors, licences and changes to the models. The script [`render-cars.mjs`](../../scripts/render-cars.mjs) makes all six again: right hand drive, blank plates, light blue paint, silver wheels, neutral brake callipers, solid dark glass, studio lighting and a transparent background, saved as WebP. The two preview comparisons in the [picture plan](../../../docs/superpowers/plans/2026-12-29-car-picture-options.md) also show the hatchback with the doors partly transparent.

| File relative to this folder | Source and credit                                                                                                                                                      | Licence of the source                        |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `hero-car-cutout.webp`       | Hot Hatchback by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars)                                                                                        | [CC BY 4.0][by]                              |
| `vehicles/saloon.webp`       | Sport Sedan by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars)                                                                                          | [CC BY 4.0][by]                              |
| `vehicles/estate.webp`       | Sport Sedan by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars), converted to an estate                                                                  | [CC BY 4.0][by]                              |
| `vehicles/coupe.webp`        | Grand Tourer by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars)                                                                                         | [CC BY 4.0][by]                              |
| `vehicles/suv.webp`          | [Compact SUV by Mint](https://mint.gg/free-3d-models/compact-suv) with parts from Luxury SUV by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars)         | Mint [CC0][zero], vinish.dev [CC BY 4.0][by] |
| `vehicles/van.webp`          | [White Delivery Van by Mint](https://mint.gg/free-3d-models/white-delivery-van) with parts from [High-Roof Delivery Van by Tevy](https://tevy.dev/models/delivery-van) | Both [CC0][zero]                             |

[by]: https://creativecommons.org/licenses/by/4.0/
[zero]: https://creativecommons.org/publicdomain/zero/1.0/

## Fifteen model illustrations

Each file in the table below is a new illustration made with OpenAI's built-in image generator, by the coding agent that did this work. The repository has no record that the owner was asked first, or whether it cost anything. On 29 December 2026 the owner said to keep them. The single reference was the plain Hot Hatchback render credited above ([vinish.dev](https://vinish.dev/free-3d-models/realistic-cars), [CC BY 4.0][by]). We changed the vehicle in each illustration, cropped the transparent margins, fitted the result inside 960 × 540 pixels and encoded it as WebP. Later the same day we repaired five of them by hand, with no image generator: plain wheel caps on `volkswagen-golf.webp`, `vauxhall-corsa.webp`, `mini-countryman.webp`, `toyota-c-hr.webp` and `peugeot-3008.webp`, and the bottom of a front tyre that was cut off on `peugeot-3008.webp`. These are examples of the model, with no claim that the year, trim, colour or equipment match a particular car.

For all fifteen files, see the [OpenAI terms for output](https://openai.com/policies/terms-of-use/) and the [repository notice](../../../LICENSE) for Kerbscope's own material. The source licences above still apply to the underlying work. The names identify the cars and belong to their respective owners.

We used this brief with a transparent background, replacing MODEL with the description in the table.

> Create a single transparent-background studio product illustration for Kerbscope in landscape format. Match this reference's three-quarter front view looking a little down, front pointing LEFT and toward the viewer, same light metallic sky blue paint, dark glass and seats, soft neutral lighting and clean realistic 3D render style. Substitute this distinct unbadged UK right-hand drive model: MODEL. Keep that vehicle's accurate proportions, window profile, headlamps, grille, body panels and wheelbase recognisable. Normal solid doors, intact body and tyres, neutral silver alloy wheels. Show the whole car with a small transparent margin around every edge. Blank white UK front plate. No brand logos, emblems, numbers, text, people, arrows, marks, X-ray parts, glowing brakes, transparent panels, floor, ground shadow, reflections below the car, outlines or background. Headlights off. Only the car.

| File in `vehicles/models/` | Model description                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `ford-fiesta.webp`         | 2017 Ford Fiesta Mk7 facelift five-door supermini with swept-back headlamps and wide horizontal slatted trapezoid grille |
| `audi-a3.webp`             | 2018 Audi A3 Sportback five-door hatchback, angular headlights and hexagonal single frame grille                         |
| `bmw-3-series.webp`        | 2017 BMW 3 Series F30 four-door saloon with twin grilles and a short boot                                                |
| `ford-focus.webp`          | 2018 Ford Focus five-door UK hatchback                                                                                   |
| `honda-cr-v.webp`          | 2018 Honda CR-V five-door SUV                                                                                            |
| `mini-cooper.webp`         | 2018 MINI Cooper three-door hatchback with round lights and white roof                                                   |
| `mini-countryman.webp`     | 2018 MINI Countryman five-door crossover with white roof and roof rails                                                  |
| `nissan-qashqai.webp`      | 2018 Nissan Qashqai J11 compact crossover                                                                                |
| `peugeot-3008.webp`        | 2018 Peugeot 3008 second generation SUV                                                                                  |
| `toyota-c-hr.webp`         | 2018 Toyota C-HR sculpted coupe crossover high rear handles                                                              |
| `toyota-yaris.webp`        | 2019 Toyota Yaris five-door supermini                                                                                    |
| `vauxhall-astra.webp`      | 2018 Vauxhall Astra K five-door hatchback                                                                                |
| `vauxhall-corsa.webp`      | 2018 Vauxhall Corsa E five-door supermini                                                                                |
| `volkswagen-golf.webp`     | 2018 Volkswagen Golf Mk7.5 five-door hatchback                                                                           |
| `volkswagen-polo.webp`     | 2019 Volkswagen Polo Mk6 five-door supermini                                                                             |

## Grey pictures and paint areas

A checked car takes the colour that DVLA records (#383). For that, each of the 21 pictures above has two files with the name of its shape or model, made by [`neutral-cars.mjs`](../../scripts/neutral-cars.mjs) with no image generator. `hatchback.webp` comes from `hero-car-cutout.webp`. They have the same sources and licences as the picture that they come from.

| Folder              | What the files are                                                  |
| ------------------- | ------------------------------------------------------------------- |
| `vehicles/neutral/` | The same car with grey paint                                        |
| `vehicles/paint/`   | Where the paint is: not glass, lamps, tyres, wheels, plates or trim |

## Other pictures

| File                                     | Where it comes from                                                                                                                                                                                                                                                                                    |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `example-car.webp`                       | A changed copy of `vehicles/models/ford-fiesta.webp` above, with the same sources and licences. We cut off the empty edges and drew the front left brake disc in amber behind the spokes. No image generator made the change ([plan](../../../docs/superpowers/plans/2026-12-29-follow-one-fault.md)). |
| `signin-hero.webp`                       | Made for Kerbscope with an image generator ([prompts](../../../docs/design-review/2026-review/ILLUSTRATION_PROMPTS.md)), as approved in [the design of the sign-in page](../../../docs/design-review/2026-review/sign-in/NOTES.md).                                                                    |
| `pricing-hero.webp`, `privacy-hero.webp` | Made for Kerbscope with an image generator ([prompts](../../../docs/design-review/2026-review/ILLUSTRATION_PROMPTS.md)). On 29 December 2026 we changed the paint of the small car from sage to light blue by hand.                                                                                    |

A new source here also needs a line in the [credits](../lib/credits/credits.ts) that the site shows.
