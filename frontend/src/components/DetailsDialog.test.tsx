import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { DetailsDialog } from "@/components/DetailsDialog";

afterEach(cleanup);

/** Does something that takes a step out of the history, and waits for the browser to do it. */
async function andGoBack(action: () => void) {
  const wentBack = new Promise((resolve) =>
    window.addEventListener("popstate", resolve, { once: true }),
  );
  action();
  await act(() => wentBack);
}

function openBoth() {
  render(
    <DetailsDialog title="The quote" label="Open the quote">
      <DetailsDialog title="The car" label="Open the car">
        Inside
      </DetailsDialog>
    </DetailsDialog>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Open the quote" }));
  fireEvent.click(screen.getByRole("button", { name: "Open the car" }));
  expect(screen.getAllByRole("dialog")).toHaveLength(2);
}

it.each([
  ["Back", () => window.history.back()],
  ["its Close button", () => fireEvent.click(screen.getAllByRole("button", { name: "Close" })[1]!)],
])("closes only the window on top with %s", async (_way, close) => {
  openBoth();
  await andGoBack(close);
  expect(screen.getByRole("dialog")).toHaveAccessibleName("The quote");
  await andGoBack(() => window.history.back());
  expect(screen.queryByRole("dialog")).toBeNull();
});
