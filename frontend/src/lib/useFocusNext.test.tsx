import { Activity, useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { useFocusNext } from "./useFocusNext";

function Form() {
  const [isOpen, setIsOpen] = useState(false);
  const focusNext = useFocusNext((id) => document.getElementById(id)?.focus());
  return (
    <>
      <button onClick={() => focusNext("name")}>Ask only</button>
      <button onClick={() => setIsOpen(true)}>Open only</button>
      <button
        onClick={() => {
          focusNext("name");
          setIsOpen(true);
        }}
      >
        Ask and open
      </button>
      {isOpen ? <input id="name" aria-label="Name" /> : null}
    </>
  );
}

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const field = () => screen.getByRole("textbox", { name: "Name" });

it("goes to a field that comes with the same change, each time that it is asked", () => {
  render(<Form />);
  press("Ask and open");
  expect(field()).toHaveFocus();
  field().blur();
  press("Ask only");
  expect(field()).toHaveFocus();
});

it("gives no focus to a field that did not come, also when it comes later", () => {
  render(<Form />);
  press("Ask only");
  press("Open only");
  expect(field()).toBeVisible();
  expect(field()).not.toHaveFocus();
});

it("does not move the focus again when a person comes back to the page", () => {
  const page = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <Form />
    </Activity>
  );
  const { rerender } = render(page("visible"));
  press("Ask and open");
  field().blur();
  rerender(page("hidden"));
  rerender(page("visible"));
  expect(field()).toBeVisible();
  expect(field()).not.toHaveFocus();
});
