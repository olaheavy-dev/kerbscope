import { act, fireEvent, render, screen } from "@testing-library/react";

import GlobalError from "@/app/global-error";

import { ThemeToggle } from "./ThemeToggle";

vi.mock("@/app/fonts", () => ({ FONT_CLASS: "our-fonts" }));
vi.mock("@/assets/recovery-car.webp", () => ({
  default: { src: "/recovery-car.webp", width: 1280, height: 720 },
}));

/** A device whose colours can change while the page is open. */
function fakeDevice(isLight: boolean) {
  const listeners = new Set<() => void>();
  const device = {
    matches: isLight,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal("matchMedia", () => device);
  return (next: boolean) =>
    act(() => {
      device.matches = next;
      listeners.forEach((listener) => listener());
    });
}

const shown = () => document.documentElement.dataset.theme;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete document.documentElement.dataset.theme;
});

// This test is first, because a choice lasts as long as the page does.
it("shows the last error page in the device's colours and our fonts", () => {
  fakeDevice(true);
  vi.spyOn(console, "error").mockImplementation(() => {}); // A page inside the test's own page.
  render(<GlobalError error={new Error("x")} retry={() => {}} />);
  expect(document.documentElement).toHaveClass("our-fonts");
  expect(shown()).toBe("light");
});

const refuse = () => {
  throw new Error("refused");
};

it.each([
  ["refuses storage", refuse],
  ["is full, with an older choice in it", () => "dark"],
])("keeps the choice when the browser's storage %s and the device changes", (_, getItem) => {
  vi.stubGlobal("localStorage", { getItem, setItem: refuse });
  const deviceIsLight = fakeDevice(false);
  document.documentElement.dataset.theme = "dark";
  render(<ThemeToggle />);

  fireEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
  deviceIsLight(true);
  deviceIsLight(false);
  expect(shown()).toBe("light");
});
