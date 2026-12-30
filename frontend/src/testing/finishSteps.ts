/**
 * Waits until no step back is left from the test before (#553). All tests of a file share one window, and the
 * browser takes a step back a moment after the page asks for it. On a busy computer that moment is long, and
 * the step then lands in the next test. So this does not wait for a time: it makes a step of its own and waits
 * for the browser to leave it. jsdom drops the older steps when one is added, and the pages that wait for theirs
 * hear this one. The second round is for a step that such a page then asks for. The step below ours loses its
 * marks first, or a page would take it for the step of a window that is gone, and leave it (DetailsDialog.tsx).
 * Ends on the home page.
 */
export async function finishSteps() {
  for (let round = 0; round < 2; round++) {
    window.history.replaceState(null, "", "/");
    window.history.pushState(null, "", "/");
    const hasLeft = new Promise((done) =>
      window.addEventListener("popstate", done, { once: true }),
    );
    window.history.back();
    await hasLeft;
  }
}
