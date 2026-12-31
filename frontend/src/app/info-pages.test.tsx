import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import AboutPage, { metadata as aboutMetadata } from "@/app/about/page";
import Home from "@/app/page";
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

const paragraphsOf = (element: HTMLElement) =>
  [...element.querySelectorAll("p")].map((p) => p.textContent!.replace(/\s+/g, " ").trim());

describe("the sections under the example on the home page", () => {
  // jsdom has no ResizeObserver, so the line of the example is not drawn here.
  const home = () => render(<Home />).container;

  it("say how answers are made, then that Kerbscope is free", () => {
    home();
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(["Follow one fault", "How answers are made", "Kerbscope is free"]);
    expect(
      screen
        .getAllByRole("heading", { level: 3 })
        .slice(-3)
        .map((heading) => heading.textContent),
    ).toEqual([
      "1. Official records first",
      "2. Then fixed checks",
      "3. AI selects, it does not write",
    ]);
    expect(screen.getByText("Every check is free, with no account.")).toBeVisible();
    const free = within(screen.getByRole("list", { name: "What you get" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(free).toHaveLength(11);
    expect(free.slice(8)).toEqual([
      "Garage quote check",
      "Finance offer check",
      "Letter to the dealer",
    ]);
  });

  it("show no price while paid checks are off", () => {
    const container = home();
    expect(screen.getByRole("region", { name: "Kerbscope is free" })).toHaveAttribute(
      "id",
      "pricing",
    );
    expect(container.textContent).not.toMatch(/£[\d.]+/);
  });

  it("go when the chat starts", () => {
    home();
    fireEvent.click(screen.getByRole("button", { name: "Garage quote" }));
    expect(screen.queryByText("How answers are made")).toBeNull();
    expect(screen.queryByText("Kerbscope is free")).toBeNull();
  });
});

describe("the prices, with the switch on", () => {
  it("shows both prices as an example, with nothing to press to buy", () => {
    render(<Pricing isPaidOn />);
    expect(screen.getByText("Example only. You cannot buy this yet.")).toBeVisible();
    expect(screen.getByText("£9.99")).toBeVisible();
    expect(screen.getByText("£14.99")).toBeVisible();
    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/"]);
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
    // One line in the free list and one row in the table, as for every free check.
    expect(answers("Finance offer check")).toEqual(["Yes", "Yes"]);
    expect(screen.getAllByText("Finance offer check")).toHaveLength(2);
  });
});

describe("about and privacy", () => {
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
    expect(about.container.textContent).not.toContain("To write before launch");
    about.unmount();
    render(<PrivacyPage />);
    expect(screen.getAllByText("To write before launch:")).toHaveLength(8);
    // The owner has not settled the name, and a privacy notice probably needs one (infra#250).
    expect(screen.getByText(/the name of the person or the company/)).toHaveTextContent(
      "To write before launch",
    );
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

  it("says on the about page the words that the owner approved", () => {
    render(<AboutPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /^Shine a light on any car's history\.$/,
    );
    const paragraphs = paragraphsOf(screen.getByRole("main"));
    expect(paragraphs).toEqual(
      expect.arrayContaining([
        "A car's MOT history is public, but it may be hard to read and visualise. Kerbscope puts it in plain English, and shows the faults on a picture of the car.",
      ]),
    );
    const maker = screen.getByRole("heading", { name: "Who made Kerbscope" }).parentElement!;
    expect(paragraphsOf(maker)).toEqual([
      "Kerbscope is made in the UK by one independent maker.",
      "A car's MOT history is free to look up, but it may be hard to read and visualise. Kerbscope puts it in plain English, whether you own the car or are thinking of buying it. It can also check the sums on a garage quote, and explain your rights if a car from a dealer has a fault.",
      "Kerbscope is not part of DVLA, DVSA or any car dealer.",
      "Found a mistake, or have an idea? Write to hello@kerbscope.com.",
    ]);
    expect(within(maker).getByRole("link", { name: "hello@kerbscope.com" })).toHaveAttribute(
      "href",
      "mailto:hello@kerbscope.com",
    );
  });

  it("says on the privacy page who runs Kerbscope and how to complain", () => {
    render(<PrivacyPage />);
    const runs = screen.getByRole("heading", { name: "Who runs Kerbscope" }).parentElement!;
    expect(paragraphsOf(runs)[0]).toBe(
      "Kerbscope is run from the UK. For anything about your data, email hello@kerbscope.com.",
    );
    const rights = screen.getByRole("heading", { name: "Your data rights" }).parentElement!;
    expect(paragraphsOf(rights).slice(-3)).toEqual([
      'If you are not happy with how we use your data, email hello@kerbscope.com with the subject "Data complaint". Tell us what happened and what you would like us to do.',
      "We will tell you within 30 days that we have your complaint. We will look into it without undue delay, and then tell you the result.",
      "You can also complain to the Information Commission, the UK's data protection regulator.",
    ]);
    expect(
      within(rights).getByRole("link", { name: "complain to the Information Commission" }),
    ).toHaveAttribute("href", "https://ico.org.uk/make-a-complaint/");
    expect(rights.textContent).not.toContain("Commissioner");
  });

  it("names Langfuse and Grafana on the privacy page in the approved words", () => {
    render(<PrivacyPage />);
    const row = screen.getByText("How well Kerbscope works").closest("details")!;
    expect(row.querySelector("summary")).toHaveTextContent("No plate, question or answer");
    expect(paragraphsOf(row)).toEqual([
      "We use Langfuse to record how long each AI answer takes, what it costs and if it worked. We use Grafana to record errors. These records do not hold your number plate, your question or the answer.",
    ]);
  });

  it("have no link from the header or the footer", () => {
    render(<AboutPage />);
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
    // Sign-in has cookies, and it is off. Its one file is loaded only when it is on, as the next tests hold. The
    // sentence about cookies must change before accounts open (#567). So must the first one: during a sign-in from
    // "Save", this tab keeps the chat with its number plates for 5 minutes, or for 30 when the person asks for a link or
    // for Google, and after a sign-out it keeps a random word (#586). It never does while sign-in is off, as
    // src/components/saved/chatSaving.test.tsx holds.
    expect(using(/sessionStorage|indexedDB|document\.cookie|\bcookies\(\)/)).toEqual([
      "/src/lib/saved/comeBack.ts",
      "/src/lib/saved/person.ts",
      "/src/lib/signIn/neon.ts",
    ]);
    expect(using(/@neon\/auth\//)).toEqual(["/src/lib/signIn/neon.ts"]);
    const loading = Object.entries(sources).filter(
      ([path, code]) => !path.includes(".test.") && /signIn\/neon"|\.\/neon"/.test(code),
    );
    expect(loading.length).toBeGreaterThan(5);
    for (const [path, code] of loading) {
      expect(code, path).not.toMatch(/from "[^"]*\/neon"/);
      expect(code, path).toMatch(/isSignInOn\(\)|refusedCall\(/);
    }
  });
});
