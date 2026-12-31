# Complete the car result check (#169)

1. Keep the original Firefox and page results in #635. Remove the two local service addresses and mark the pictures as evidence from before the fixes.
2. Run Lighthouse on a fresh production build. Use the same sample Fiesta as `frontend/journeys/car-card.spec.ts` (YP17 KRI). Measure the interaction that opens the result. Check the card and its details separately.
3. Check the page list in both themes with `frontend/e2e/pages.spec.ts`. Keep manual phone and screen reader work in #421.
