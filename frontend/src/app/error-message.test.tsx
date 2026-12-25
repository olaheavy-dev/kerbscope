import { fireEvent, render, screen } from "@testing-library/react";

import { ErrorMessage } from "./error-message";

vi.mock("@/assets/recovery-car.webp", () => ({
  default: { src: "/recovery-car.webp", width: 1280, height: 720 },
}));

describe("the error page", () => {
  it("shows the server's reference, never the error's message", () => {
    const error = Object.assign(new Error("password=hunter2"), { digest: "1234567" });
    render(<ErrorMessage error={error} retry={() => {}} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Something went wrong");
    expect(screen.getByText("1234567")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("hunter2");
  });

  it("copes with a thrown value that isn't an Error", () => {
    render(<ErrorMessage error="just a string" retry={() => {}} />);
    expect(screen.queryByText(/Reference/)).not.toBeInTheDocument();
  });

  it("also offers the home page, with a full load", () => {
    render(<ErrorMessage error={new Error("x")} retry={() => {}} />);
    expect(screen.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");
  });

  it("tries again when asked", () => {
    const retry = vi.fn();
    render(<ErrorMessage error={new Error("x")} retry={retry} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
