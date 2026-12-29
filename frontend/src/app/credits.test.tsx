import { Activity, StrictMode } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { vi } from "vitest";

import { SiteFooter } from "@/components/SiteFooter";
import { sendToChat } from "@/lib/chat/handoff";
import { CREDIT_GROUPS, LICENCES } from "@/lib/credits/credits";
import { CREDITS_SAYS } from "@/lib/credits/question";

import Home from "./page";

const pause = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const page = (mode: "visible" | "hidden") => (
  <StrictMode>
    <Activity mode={mode}>
      <Home />
    </Activity>
  </StrictMode>
);

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn((input: RequestInfo) =>
    /assistant/.test(input instanceof Request ? input.url : String(input))
      ? new Promise(() => undefined)
      : Promise.resolve(Response.json({ plates: [] })),
  );
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const aiCalls = () =>
  fetchMock.mock.calls.filter(([input]) =>
    /assistant|audit/.test(input instanceof Request ? input.url : String(input)),
  );
const ask = (text: string) => {
  const box = screen.getByRole("textbox");
  fireEvent.change(box, { target: { value: text } });
  fireEvent.submit(box.closest("form")!);
};

describe("the credits in the chat", () => {
  it("shows every credit in its window, with its maker, its licence and what we changed", async () => {
    render(<Home />);
    act(() => void sendToChat({ topic: "Credits" }));
    await pause();
    const dialog = within(screen.getByRole("dialog", { name: "Credits" }));
    for (const group of CREDIT_GROUPS) {
      const section = dialog.getByRole("region", { name: group.title });
      if (group.note) expect(section).toHaveTextContent(group.note);
      for (const { name, sources, changes } of group.credits) {
        const row = within(section).getByText(name, { selector: "dt" }).parentElement!;
        if (changes) expect(row).toHaveTextContent(changes);
        for (const { work, maker, link, licence, copyright } of sources) {
          const links = within(row)
            .getAllByRole("link")
            .map((each) => each.getAttribute("href"));
          expect(links).toContain(link);
          const licenceLink = LICENCES[licence].link;
          if (!group.licence) expect(links).toContain(licenceLink);
          else expect(section.querySelector(`a[href="${licenceLink}"]`)).toBeInTheDocument();
          expect(row).toHaveTextContent(work);
          expect(row).toHaveTextContent(copyright ?? `by ${maker}`);
        }
      }
    }
  });

  it("opens from its address, once, and not again when the person comes back", async () => {
    window.history.replaceState(null, "", "/#credits");
    const { rerender } = render(page("visible"));
    expect(await screen.findByRole("dialog", { name: "Credits" })).toBeInTheDocument();
    expect(window.location.hash).toBe("");
    rerender(page("hidden"));
    rerender(page("visible"));
    await pause();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getAllByTestId("chat-turn")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "View credits" }));
    expect(screen.getByRole("dialog", { name: "Credits" })).toBeInTheDocument();
  });

  it("answers a typed question without the AI, and keeps one card", async () => {
    render(<Home />);
    await pause();
    ask("Who made the car pictures?");
    await pause();
    expect(screen.getByRole("dialog", { name: "Credits" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    ask("Where do the MOT records come from?");
    await pause();
    expect(screen.getByRole("dialog", { name: "Credits" })).toBeInTheDocument();
    expect(screen.getAllByRole("article", { name: "Credits", hidden: true })).toHaveLength(1);
    expect(aiCalls()).toEqual([]);
  });

  it("sends a question about a car to the assistant", async () => {
    render(<Home />);
    await pause();
    ask("Who made the brakes on this car?");
    await pause();
    expect(screen.queryByRole("article", { name: "Credits" })).toBeNull();
    expect(aiCalls()).toHaveLength(1);
  });

  it("has a link in the footer and no new button in the chat", async () => {
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "Credits" })).toHaveAttribute("href", "/#credits");
    render(<Home />);
    await pause();
    expect(screen.queryByRole("button", { name: /credits/i })).toBeNull();
    expect(CREDITS_SAYS).toBe("Show me the credits");
  });
});
