# Kerbscope Bespoke Illustration Prompts

**Date:** 25 December 2026
**Visual style:** Cohesive with [privacy/privacy-hero.webp](privacy/privacy-hero.webp) (already generated and verified) and inspired by VestaGraph's tactile British miniature/papercraft editorial dioramas.

**Colour change, 29 December 2026:** the prompts now ask for royal blue in place of green. The pictures linked below were made before that, so their books, trays and plinths are still green. The two sign-in pictures, `sign-in/signin-hero.webp` and `sign-in/my-cars-empty.webp`, are the exception: they were recoloured to royal blue on the same day (#420). The two pictures on the live pages, Pricing and Privacy, have blue books: `frontend/src/assets/pricing-hero.webp` and `privacy-hero.webp`. Their small car is light blue too, like the car pictures (#248).

## Shared rules for every image
- **Output:** The linked cutouts are 1280 × 720 transparent WebPs. For this set, use the Privacy miniature as a visual reference and request a transparent PNG directly. The white background instructions in the prompts below apply only to tools that need a separate cutout step.
- **Cutout check:** View the exported WebP at its intended display size in both the light and dark page themes. Check for pale edges and leftover white around the shadows. Make sure cream paper, car highlights and fine details survive the cutout.
- **Zero text:** Never include text, letters, numbers, registration characters, watermarks, or logos anywhere in any illustration (use clean abstract lines where paper/receipts appear).
- **Palette:** Royal blue (`#23479E`, the main colour since [record 0009](../../decisions/0009-royal-blue-main-colour.md); green now means only "good"), cool sage-grey (`#8C9991`), warm cream paper (`#F5EFE2`), sandstone kerb (`#C9BFA9`), matte charcoal rubber (`#2B2F36`), and brushed brass/steel accents.
- **Craft:** Finely crafted tactile matte miniature model / architectural papercraft diorama with subtle paper and clay grain, soft even studio lighting, gentle grounded contact shadows only.

---

## 1. Garage Quote Page (#191)
- **Page direction:** [Approved Direction A](garage-quote/NOTES.md), Side-by-Side Workshop Ledger.
- **Artwork:** [Workshop ledger](garage-quote/quote-hero.webp)
- **Role:** Floats beside the Garage Quote intro to make checking sums, 20% VAT, and MOT matches feel calm and tactile.
- **Prompt:**
  > Tactile editorial studio illustration in a warm British architectural papercraft and miniature diorama style, subtle matte paper and clay grain, crisp studio lighting. Subject: a finely crafted miniature open royal-blue (#23479E) linen-bound workshop ledger resting flat in three-quarter view, with a miniature matte-steel ventilated brake disc and a neat small spanner resting on the left page, and a crisp blank cream serrated paper garage receipt with only abstract horizontal lines emerging slightly from the spine. Pure flat solid #FFFFFF white background with generous white margin all around, no floor gradient, no vignette, no border. Zero text, zero letters, zero numbers, zero logos anywhere in the image. Wide 16:9 composition, centred cleanly.

## 2. Pricing Page (#200)
- **Page direction:** [Approved Direction A](pricing/NOTES.md), Elevated Neutral Canvas + Obsidian Flagship Card.
- **Artwork:** [Inspection folios and key](pricing/pricing-hero.webp)
- **Role:** Optional desktop artwork beside "Free for everyday checks. Pay once for hidden history." Keep the Pricing header text-only on mobile.
- **Desktop check:** In a temporary [Direction A](pricing/direction-a.html) preview, the Privacy stand-in and then the finished artwork sat to the right of the headline. At 1024, 1280 and 1440 px in both themes, the price cards stayed in place. The image used 31% of the available width, capped at 344 px.
- **Mobile check:** Tested [Direction A](pricing/direction-a.html) in Chrome at 360 × 800 and 390 × 844 in light and dark themes, with the mock-up state controls hidden. The existing Privacy illustration at 208 px wide fit without horizontal overflow and pushed the price options down by 128 px at both widths.
- **Prompt:**
  > Tactile editorial studio illustration in a warm British architectural papercraft and miniature diorama style, subtle matte paper and clay grain, crisp studio lighting. Subject: a charming miniature sage-grey British hatchback parked cleanly on a short sandstone kerb beside two neatly stacked royal-blue (#23479E) linen-bound inspection folios and a small brushed-brass car key fob with a blank cream paper tag. Pure flat solid #FFFFFF white background with generous white margin all around, no floor gradient, no vignette, no border. Zero text, zero letters, zero numbers, zero logos anywhere on the car plate, folios, or key tag. Wide 16:9 composition, centred cleanly.

## 3. Sign in, Saving & My Cars (#211)
- **Page direction:** [Recommended Direction A](sign-in/NOTES.md), Comparison Card Grid + Illustrated Sign-in.
- **Sign-in artwork:** [Tray with two cars](sign-in/signin-hero.webp)
- **Sign-in prompt:**
  > Tactile editorial studio illustration in a warm British architectural papercraft and miniature diorama style, subtle matte paper and clay grain, crisp studio lighting. Subject: an open royal-blue (#23479E) linen-bound garage tray in three-quarter view holding two tiny parked miniature British hatchbacks (one sage-grey, one warm silver) side by side on a neat sandstone kerb strip, with a small brushed-brass car key and a blank folded cream envelope tucked beside them. Pure flat solid #FFFFFF white background with generous white margin all around, no floor gradient, no vignette, no border. Zero text, zero letters, zero numbers, zero logos anywhere in the image. Wide 16:9 composition, centred cleanly.
- **Empty My Cars artwork:** [Empty tray](sign-in/my-cars-empty.webp)
- **Empty My Cars prompt:**
  > Use the sign-in illustration as the reference. Keep the same three-quarter view, royal-blue (#23479E) linen-bound tray, sandstone kerb strip, brass key, cream envelope and soft studio lighting. Leave both parking spaces visibly empty, with no vehicles or markings. Match the 16:9 framing and pure white background. Zero text, letters, numbers or logos.

## 4. Questions & Answers Page (#194)
- **Page direction:** The [review decision](REVIEW.md#5-owner-decisions-locked-on-25-december-2026) keeps “Ask about this car” on the Car page.
- **Artwork:** [Hatchback on a speech bubble](questions/qa-hero.webp)
- **Role:** Previewed beside the question form in the [Car page mock-up](car-page/direction-a.html) on desktop.
- **Prompt:**
  > Tactile editorial studio illustration in a warm British architectural papercraft and miniature diorama style, subtle matte paper and clay grain, crisp studio lighting. Subject: a miniature sage-grey British hatchback parked along a short sandstone kerb resting atop a solid royal-blue (#23479E) oval speech-bubble plinth, with a blank cream note card marked only with two neat abstract blue lines and a small terracotta dot sliding out from a slot in the side of the plinth. Pure flat solid #FFFFFF white background with generous white margin all around, no floor gradient, no vignette, no border. Zero text, zero letters, zero numbers, zero logos anywhere in the image. Wide 16:9 composition, centred cleanly.

## 5. Rights & Complaint Letter Page (#195)
- **Page direction:** [Approved Rights design](../page-4-cra-rights/REVIEW.md), with the remedy timeline and complaint letter builder.
- **Artwork:** [Motoring handbook and sealed letter](rights/rights-hero.webp)
- **Role:** Floats on the Consumer Rights Act 2015 page beside the eligibility timeline and draft letter builder.
- **Prompt:**
  > Tactile editorial studio illustration in a warm British architectural papercraft and miniature diorama style, subtle matte paper and clay grain, crisp studio lighting. Subject: an open royal-blue (#23479E) linen-bound British motoring handbook in three-quarter view with a miniature sage-grey hatchback rising gently from the back fold and a crisp blank cream folded formal letter with a small terracotta wax seal and a tiny brushed-brass bookmark resting across the open pages. Pure flat solid #FFFFFF white background with generous white margin all around, no floor gradient, no vignette, no border. Zero text, zero letters, zero numbers, zero logos anywhere in the image. Wide 16:9 composition, centred cleanly.

## 6. Recovery Pages: 404 Not Found & Error (#196)
- **Page direction:** Keep the [approved recovery design](../page-5-recovery-loading/REVIEW.md) with the existing car cutout and separate page badges. Use `404 ERR` on Not Found and `PIT STOP` on Error. The badges belong in the page markup so the artwork can stay text-free.
- **Optional artwork for review:** [Hatchback on a kerb](recovery/recovery-car.webp)
- **Optional prompt:**
  > Tactile editorial studio illustration in a warm British architectural papercraft and miniature diorama style, with subtle matte paper and clay grain and soft studio lighting. Show a miniature sage-grey British hatchback in three-quarter view, parked on a short sandstone kerb with the bonnet closed. Keep the scene calm and simple. Pure flat solid #FFFFFF white background with generous white margin all around, no floor gradient, no vignette, no border. Zero text, letters, numbers, registration characters or logos. Wide 16:9 composition, centred cleanly.

---

## Already complete (no generation needed)
- **Privacy (#201):** `docs/design-review/2026-review/privacy/privacy-hero.webp` (generated and verified on light and dark surfaces).
- **Home (#193), Car Page (#192), About (#199):** Use Kerbscope's 15 existing transparent UK car model cutouts (`frontend/src/assets/vehicles/`).
