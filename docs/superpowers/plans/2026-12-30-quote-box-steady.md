# Plan: the quote box test that fails now and then

The test "the box that a person presses stays where it is" failed once in a full Docker run, 109 px off.

## Measured

Chromium on a Mac, the dark project, two and four tests at a time: 2 of 60 runs and then 4 runs failed, 66.5 px off.

In each logged failure the order was: the test put the focus in a field, scrolled the box to the middle, and then the chat's own focus handler (`ChatPage.tsx`, one frame after a focus) scrolled the field back into view. The box was then below the screen when its place was noted. When the answers went, the window could not scroll above its top, so the box could not stay.

The page is not at fault. A person cannot focus a field, scroll away and press a box within one frame, and cannot press a box that is off the screen.

## Change

Only `frontend/e2e/quote.spec.ts`: after the focus, wait one frame, which runs after the chat's own. Check that the box is on the screen before the press. The test for the field that a person types in gets the same wait.

## Proof

With every frame of the page made 200 ms late, the old test fails every time and the new one passes. The iPhone size then passed 120 runs, and 90 runs with frames 200 ms late. The dark project passed 120 runs with the processor 6 times slower. A real fault near the top of the window was found on the way: #517.
