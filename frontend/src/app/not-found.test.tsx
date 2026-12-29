import { render, screen } from "@testing-library/react";

import NotFound from "./not-found";

describe("the page for a wrong address", () => {
  it("says what happened and what to do next", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "We could not find that page",
    );
    expect(screen.getByText("Check the address, or go to the home page.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Check a car on the home page" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("draws its picture in the page, hides it from a screen reader, and shows no code", () => {
    render(<NotFound />);
    const main = screen.getByRole("main");
    expect(main.querySelector("img")).toBeNull();
    expect(main.querySelector('svg[aria-hidden="true"]')).toBeInTheDocument();
    expect(main).not.toHaveTextContent(/404|ERR/);
  });
});
