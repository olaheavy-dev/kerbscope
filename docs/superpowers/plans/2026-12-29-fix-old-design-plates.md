# Remove old design pictures with pre-#137 sample plates (issue #180)

**Date:** 29 December 2026
**Branch:** `docs/fix-old-design-plates`
**Issue:** [#180](https://github.com/olaheavy-dev/kerbscope/issues/180) (under Epic [#350](https://github.com/olaheavy-dev/kerbscope/issues/350))

## Goal

Ensure no picture in `docs/design/` or `docs/design-review/` shows a UK number plate that could belong to a real car beside a made-up fault, and no Markdown file links to a missing picture.

## Audit summary

1. **`docs/design/screen-1-home.jpg`, `screen-2-split-stage.jpg`, `screen-3-quote-hitl.jpg` (3 files):** Superseded pre-redesign "Kerbside" concepts (`screen-1-home.jpg` shows two number plates in the real format; `screen-2-split-stage.jpg` shows a third one beside made-up advisories; `screen-3-quote-hitl.jpg` is the old quote concept with unverified price ranges). **Action:** Remove (git keeps history).
2. **`docs/design-review/page-1-home/renders/` through `page-5-recovery-loading/renders/` (60 PNGs):** Superseded by Epic `#198` (`docs/design-review/2026-review/`) and chat-first (`#258` / `#299`); taken before `#137` so the render set showed three sample plates in the real format, before their last letter became `I`. **Action:** Remove all 60 PNGs and update the `Verified Renders` line in all five `REVIEW.md` files.
3. **`docs/design-review/2026-review/ILLUSTRATION_PROMPTS.md`:** Fixed one pre-existing broken relative link (`qa/qa-hero.webp` to `questions/qa-hero.webp`) so zero Markdown files link to a missing picture.
4. **`docs/design-review/page-1-home/assets/hero-car-cutout.webp` (1 WebP):** Blank yellow plate with no registration text. **Action:** Keep.
5. **`docs/design-review/2026-review/` (138 PNGs, 8 WebPs, 21 SVGs):** Checked every folder (`about`, `car-page`, `finance`, `garage-quote`, `guides`, `home`, `logo`, `pricing`, `privacy`, `questions`, `recovery`, `rights`, `sign-in`). Every plate shown ends in `I` (`YP17 KRI`, `LD21 VWI`, `MK15 CLI`, plus `VN14 VNI` and `ZZ99 ZZI` in HTML/notes), is `404 ERR`, or has no plate. **Action:** Keep.

## Checks

- Verify zero Markdown links point to any missing picture under `docs/design/` or `docs/design-review/`.
- Verify zero HTML/Markdown files under `docs/design/` or `docs/design-review/` contain pre-`#137` plates.
- Run fresh-context review and `make check-fast` before pushing.
