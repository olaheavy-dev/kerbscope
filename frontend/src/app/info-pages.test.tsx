import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import AboutPage, { metadata as aboutMetadata } from "@/app/about/page";
import PricingPage from "@/app/pricing/page";
import PrivacyPage, { metadata as privacyMetadata } from "@/app/privacy/page";
import { Pricing } from "@/components/Pricing";
import { THEME_SCRIPT } from "@/lib/theme";

vi.mock("@/assets/pricing-hero.webp", () => ({
  default: { src: "/p.webp", width: 1280, height: 720 },
}));
vi.mock("@/assets/vehicles/models/ford-fiesta.webp", () => ({
  default: { src: "/f.webp", width: 1280, height: 720 },
}));
vi.mock("@/assets/vehicles/models/nissan-qashqai.webp", () => ({
  default: { src: "/q.webp", width: 1280, height: 720 },
}));
vi.mock("@/assets/vehicles/models/volkswagen-golf.webp", () => ({
  default: { src: "/g.webp", width: 1280, height: 720 },
}));
vi.mock("@/assets/vehicles/van.webp", () => ({
  default: { src: "/van.webp", width: 1280, height: 720 },
}));
vi.mock("@/assets/privacy-hero.webp", () => ({
  default: { src: "/v.webp", width: 1280, height: 720 },
}));

describe("pricing", () => {
  it("shows no price, and what is not checked, while paid checks are off", () => {
    const { container } = render(<PricingPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Kerbscope is free");
    expect(screen.getByText("Every check is free, with no account.")).toBeVisible();
    expect(container.textContent).not.toMatch(/£[\d.]+/);
    expect(screen.getByRole("heading", { name: "What we do not check" })).toBeVisible();
  });

  it("shows both prices as an example, with nothing to press to buy", () => {
    render(<Pricing isPaidOn />);
    expect(screen.getByText("Example only. You cannot buy this yet.")).toBeVisible();
    expect(screen.getByText("£9.99")).toBeVisible();
    expect(screen.getByText("£14.99")).toBeVisible();
    const main = within(screen.getByRole("main"));
    expect(main.queryAllByRole("button")).toEqual([]);
    expect(main.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/"]);
  });

  it("says yes to the three paid records only in the full check", () => {
    render(<Pricing isPaidOn />);
    const answers = (name: string) =>
      within(screen.getByRole("row", { name: new RegExp(`^${name}`) }))
        .getAllByRole("cell")
        .map((cell) => cell.textContent);
    for (const paid of ["Money owed", "Recorded as stolen", "Written off"]) {
      expect(answers(paid)).toEqual(["No", "Yes"]);
    }
    expect(answers("Garage quote check")).toEqual(["Yes", "Yes"]);
  });
});

describe("about and privacy, before the owner's words", () => {
  // The owner approves this page word for word (#392).
  it("says on the privacy page only what the owner approved", () => {
    const { container } = render(<PrivacyPage />);
    const text = container.textContent!.replace(/\s+/g, " ");
    expect(screen.getByRole("heading", { name: "Your data rights" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Saved checks" }).nextSibling).toHaveTextContent(
      /^We do not save your checks or questions\.$/,
    );
    expect(text).toContain(
      "We use your IP address to limit how much one visitor can check, ask and rate. We turn it into a code,",
    );
    expect(text).not.toContain("number of your internet connection");
    expect(privacyMetadata.description).toBe(
      "What happens to your number plate and your question.",
    );
  });

  it("mark what is still to write, and stay out of search engines", () => {
    const about = render(<AboutPage />);
    expect(screen.getByText(/who made Kerbscope, why/)).toHaveTextContent("To write before launch");
    about.unmount();
    render(<PrivacyPage />);
    expect(screen.getAllByText("To write before launch:")).toHaveLength(8);
    for (const { robots } of [aboutMetadata, privacyMetadata]) {
      expect(robots).toEqual({ index: false });
    }
  });

  it("says what a rating keeps and for how long, and never that it cannot be traced", () => {
    const { container } = render(<PrivacyPage />);
    const text = container.textContent;
    expect(text).toContain("we save the topic, your choice, any reasons that you pick and the day");
    expect(text).toContain("which kinds of fact the answer showed, such as the latest MOT");
    expect(text).toContain("but not what they said");
    expect(text).toContain("we do not save the time with it");
    expect(text).toContain("We do not save your question, the answer or a number plate");
    expect(text).toContain(
      "We save the rating with a random reference that our page makes, so that it never counts twice. We delete the rating and its reference after 90 days.",
    );
    expect(text).not.toMatch(/anonymous|cannot be (linked|traced|matched)/i);
  });

  it("says how long records stay, and that no check or question is saved", () => {
    const text = render(<PrivacyPage />).container.textContent;
    expect(text).toContain(
      "We keep their answers in our server's memory for up to 24 hours, so that we do not ask twice.",
    );
    expect(text).toContain("We do not save your checks or questions.");
    expect(text).not.toContain("how long saved checks are kept");
  });

  it("have no link from the header or the footer", () => {
    render(<PricingPage />);
    const paths = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    for (const path of ["/about", "/privacy", "/pricing"]) expect(paths).not.toContain(path);
  });
});

/** The page's claims about the browser, held against all the code that could break them. */
describe("what the privacy page says about the browser", () => {
  const sources = import.meta.glob<string>("/src/**/*.{ts,tsx}", {
    query: "?raw",
    import: "default",
    eager: true,
  });
  const using = (pattern: RegExp) =>
    Object.entries(sources)
      .filter(([path, code]) => !path.includes(".test.") && pattern.test(code))
      .map(([path]) => path);

  it("is true: only the theme and the checklist's ticks are stored, and there are no cookies", () => {
    expect(using(/localStorage/)).toEqual(["/src/lib/theme.ts", "/src/lib/vehicles/viewing.ts"]);
    expect(THEME_SCRIPT).toContain("localStorage");
    const privacy = sources["/src/app/privacy/page.tsx"];
    expect(privacy).toMatch(
      /Your browser keeps your display setting and your progress on viewing checklists, with the number plates/,
    );
    expect(using(/sessionStorage|indexedDB|document\.cookie|\bcookies\(\)/)).toEqual([]);
  });
});
