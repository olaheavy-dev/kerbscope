import { act, fireEvent, render, screen } from "@testing-library/react";

import { AccountMenu } from "./AccountMenu";

const button = () => screen.getByRole("button", { name: "Account, alex@example.com" });

afterEach(() => vi.unstubAllGlobals());

it("opens with a press, and closes with Escape, a press outside or moving on", () => {
  render(
    <>
      <AccountMenu email="alex@example.com" />
      <button type="button">Next</button>
    </>,
  );
  const out = () => screen.queryByRole("button", { name: "Sign out" });
  expect(button()).toHaveAttribute("aria-expanded", "false");
  expect(out()).toBeNull();

  fireEvent.click(button());
  expect(button()).toHaveAttribute("aria-expanded", "true");
  expect(out()).toBeVisible();
  out()!.focus();
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(out()).toBeNull();
  expect(button()).toHaveFocus();

  fireEvent.click(button());
  fireEvent.pointerDown(document.body);
  expect(out()).toBeNull();

  fireEvent.click(button());
  out()!.focus();
  act(() => screen.getByRole("button", { name: "Next" }).focus());
  expect(out()).toBeNull();
});

it("says so when signing out does not work, and lets the person try again", async () => {
  const fetched = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", fetched);
  render(<AccountMenu email="alex@example.com" />);
  fireEvent.click(button());
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(await screen.findByText("Could not sign out just now. Try again.")).toBeVisible();
  expect(fetched).toHaveBeenCalledWith("/api/auth/sign-out", { method: "POST" });
  expect(screen.getByRole("button", { name: "Sign out" })).toBeEnabled();
});
