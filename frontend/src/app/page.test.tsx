import { fireEvent, render, screen } from "@testing-library/react";
import Home from "./page";

describe("Home (Page 1 v5.1 Idle Workspace)", () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme;
    window.localStorage.clear();
  });

  it("renders a single main heading and the UK registration composer", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "What car are we checking today?",
    );
    expect(screen.getByLabelText("UK vehicle registration")).toBeInTheDocument();
    expect(screen.getByLabelText("Ask Kerbside a question")).toBeInTheDocument();
  });

  it("normalises submitted UK registrations and records them in Recent checks", () => {
    render(<Home />);

    fireEvent.change(screen.getByLabelText("UK vehicle registration"), {
      target: { value: "yd25 grv" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Start vehicle check" }));

    expect(screen.getByRole("status")).toHaveTextContent("Queued YD25GRV for Ask check.");
    expect(screen.getByRole("button", { name: "YD25GRV" })).toBeInTheDocument();
  });

  it("shows guidance when submitted empty", () => {
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Start vehicle check" }));

    expect(screen.getByRole("status")).toHaveTextContent(
      "Enter a UK registration plate or a question to start a check.",
    );
  });

  it("switches workspace modes from the bottom pill dock", () => {
    render(<Home />);

    const quotesPill = screen.getByRole("button", { name: "Quotes" });
    fireEvent.click(quotesPill);

    expect(quotesPill).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Ask Kerbside a question")).toHaveAttribute(
      "placeholder",
      expect.stringContaining("20% VAT"),
    );
  });

  it("toggles between dark and light themes and persists the choice", () => {
    render(<Home />);

    const [toggleButton] = screen.getAllByRole("button", { name: /Switch to (light|dark) theme/i });
    expect(toggleButton).toBeDefined();
    fireEvent.click(toggleButton!);

    const applied = document.documentElement.dataset.theme;
    expect(applied === "light" || applied === "dark").toBe(true);
    expect(window.localStorage.getItem("kerbside-theme")).toBe(applied);
  });

  it("collapses and expands the desktop navigation sidebar", () => {
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: "Collapse navigation sidebar" }));
    expect(screen.queryByRole("complementary", { name: "Workspace navigation" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Expand navigation sidebar" }));
    expect(screen.getByRole("complementary", { name: "Workspace navigation" })).toBeInTheDocument();
  });
});
