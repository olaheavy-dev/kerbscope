import { render, screen } from "@testing-library/react";

import GlobalError from "./global-error";

vi.mock("@/app/fonts", () => ({ FONT_CLASS: "our-fonts" }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// It is the last page that can show, so nothing that broke the others may break it.
it("still shows when the browser cannot say which colours the device uses", () => {
  vi.spyOn(console, "error").mockImplementation(() => {}); // A page inside the test's own page.
  vi.stubGlobal("matchMedia", () => {
    throw new Error("refused");
  });
  render(<GlobalError error={new Error("x")} retry={() => {}} />);
  expect(screen.getByRole("heading", { name: "We could not show this page" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  expect(screen.getByText("Kerbscope")).toBeInTheDocument();
});
