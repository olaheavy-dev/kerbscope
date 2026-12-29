# Check the home heading in the browser (#184)

1. Give the heading a pale colour on a light page. Check what axe reports and prove the new check fails.
2. Read the heading and background colours from the browser. Share the contrast calculation and the existing text minimum with the colour tests. Fail if the background cannot be measured.
3. Remove the trial colour. Check the real heading on desktop and phone in Chromium and WebKit. Run `make check`.

No product wording or page design changes.
