# Browser failure pictures (#237)

1. Check the old route and the failing action in the original log. Repeat the landscape test on desktop and phone WebKit without retries.
2. Use a temporary test that fails once. Check for a picture before and after enabling Playwright failure screenshots, including when a retry passes.
3. Keep only failure and comparison pictures from the browser jobs. Check the workflow, run both unit suites and leave the workflow merge to the owner.
