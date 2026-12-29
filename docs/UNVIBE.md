# UNVIBE.md

Design house rules for **Kerbscope** (`olaheavy-dev/kerbscope`), adapted from Koladele Olaitan's Unvibe framework.

Order of authority: **Kerbscope's brief & locked Design Direction > the 11 house rules > the design principles > the finish defaults.**

## The 11 House Rules

1. **No pills with middots:** No `Label · Label · Label` chips or badge rows joined with `·` or `•`. Metadata goes in running text, a caption, a table row, or a margin note.
2. **No eyebrow text:** No small uppercase, letter-spaced label above a heading (`OUR MISSION`, `FEATURES`, `SAVED CASES`). Headings stand on their own.
3. **One creative in-text highlight:** Tie the highlight to Kerbscope's identity (the authentic UK number plate badge and proofreader-style MOT/CRA citation tags), used sparingly.
4. **No thick vertical borders on random things:** No 3 to 6 px left border on cards, quotes, alerts, or list items. Use space, type hierarchy, and surface contrast.
5. **Avoid unnecessary horizontal lines:** No `<hr>` or border between every section or list item. Keep lines only where they do real work: tables, form fields, ledgers.
6. **No common or grotesque fonts:** Avoid Inter, Roboto, Poppins, Montserrat, Open Sans, Lato, Archivo, DM Sans, Manrope, Plus Jakarta Sans, Space Grotesk, any Grotesk, Geist, Funnel, Instrument Serif, Playfair Display, and Fraunces. Kerbscope uses **Onest** (headings, UI & chat) and **JetBrains Mono** (plates & tabular figures).
7. **Cool palettes that pass WCAG:** Crisp Cool Chalk light ground (`#F6F7F9`) and Deep Slate dark ground (`#121417`), avoiding beige/cream/sand grounds. Every text/background pair meets WCAG 2.2 AA (4.5:1 body, 3:1 large text and UI controls), calculated mathematically.
8. **No gradients:** Flat colour, studio 3D artwork, texture, and typography do the work. No gradient backgrounds, gradient text, or pulsing glow blobs.
9. **Subtle, quiet animation:** 150 to 400 ms, eased, moving 16 px or less, `opacity` and `transform` only. Zero movement under `prefers-reduced-motion: reduce`.
10. **No numbering for decoration:** No `01 / 02 / 03` on sections or cards. Order comes from layout. Real sequences (legal clauses, MOT chronology) keep their numbers.
11. **Restrained primary colour:** Royal blue (`#23479E` light / `#2F63D8` dark) marks the one primary action that matters on the screen. The owner's reason, 29 December 2026: "Royal blue and yellow are the plate number colors so it makes sense to build around it", which are the blue band and the yellow of a UK number plate. On a dark page, links and icons use a lighter blue (`#6CB2FF`), because the button blue is too dark to read there. Green means "good" and nothing else. UK Plate Yellow (`#F5B800`) is reserved strictly for the UK number plate itself. Everything else stays neutral.

## Finish Checklist (Mandatory Before Approval)
- One clear visual anchor per screen; squint test passes.
- Every text pair passes WCAG 2.2 AA (calculated).
- Every tap target is at least `44 × 44 px` on mobile and desktop.
- Every button and link has hover, pressed, and visible `:focus-visible` states plus `cursor: pointer`.
- Zero horizontal scroll at `390 px`; readable at `200%` zoom.
- Zero layout shift (`width`/`height` or `aspect-ratio` on every image).
- `prefers-reduced-motion: reduce` disables motion cleanly.
- Copy has zero AI hype words ("Unlock", "Seamless", "Empower", "Elevate", "Game-changer").
