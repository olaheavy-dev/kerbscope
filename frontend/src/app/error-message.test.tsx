import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ErrorBoundary } from "next/dist/client/components/error-boundary";
import { Activity, type ReactNode, useState } from "react";

import { ErrorMessage } from "./error-message";

const answers = vi.fn<typeof fetch>();
beforeEach(() => {
  answers.mockReset().mockImplementation(() => Promise.resolve(new Response("{}")));
  vi.stubGlobal("fetch", answers);
});
afterEach(() => vi.unstubAllGlobals());

// True with no network and also when the fault is ours: the browser does not always tell us which.
const CANNOT_REACH =
  "We still cannot reach Kerbscope. Check your internet connection, or try again in a few minutes.";

describe("the error page", () => {
  it("shows the server's reference, never the error's message", () => {
    const error = Object.assign(new Error("password=hunter2"), { digest: "1234567" });
    render(<ErrorMessage error={error} retry={() => {}} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "We could not show this page",
    );
    expect(
      screen.getByText("Try again. If it still does not work, go to the home page."),
    ).toBeInTheDocument();
    expect(screen.getByText("1234567")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("hunter2");
  });

  it("copes with a thrown value that isn't an Error", () => {
    render(<ErrorMessage error="just a string" retry={() => {}} />);
    expect(screen.queryByText(/Reference/)).not.toBeInTheDocument();
  });

  it.each(["YP17 KRI", "YP17KRI", "password=hunter2", 15])(
    "leaves out a reference that is not a plain number: %j",
    (digest) => {
      render(<ErrorMessage error={Object.assign(new Error("x"), { digest })} retry={() => {}} />);
      expect(screen.queryByText(/Reference/)).not.toBeInTheDocument();
      expect(document.body).not.toHaveTextContent(String(digest));
    },
  );

  it("draws its picture in the page, and hides it from a screen reader", () => {
    const { container } = render(<ErrorMessage error={new Error("x")} retry={() => {}} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector('svg[aria-hidden="true"]')).toBeInTheDocument();
  });

  it("also offers the home page", () => {
    render(<ErrorMessage error={new Error("x")} retry={() => {}} />);
    expect(screen.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");
  });

  it("tries again when asked, once our server answers", async () => {
    const retry = vi.fn();
    render(<ErrorMessage error={new Error("x")} retry={retry} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).not.toHaveBeenCalled();
    await waitFor(() => expect(retry).toHaveBeenCalledOnce());
    const [address, options] = answers.mock.calls[0]!;
    expect(address).toBe("/health/live");
    expect(options).toMatchObject({ cache: "no-store", signal: expect.anything() });
  });

  it.each([
    ["does not answer", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["answers with a fault", () => Promise.resolve(new Response("", { status: 502 }))],
  ])("stays, and says so each time, when our server %s", async (_, answer) => {
    answers.mockImplementation(answer);
    const retry = vi.fn();
    render(<ErrorMessage error={new Error("x")} retry={retry} />);
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();
    const button = screen.getByRole("button", { name: "Try again" });
    button.focus();
    fireEvent.click(button);
    const first = await screen.findByText(CANNOT_REACH);
    expect(status).toContainElement(first);
    expect(status.closest('[role="alert"]')).toBeNull();
    expect(button).toHaveFocus();
    expect(button).toHaveTextContent("Try again");

    // A new line, so a screen reader says it again.
    fireEvent.click(button);
    await waitFor(() => expect(first).not.toBeInTheDocument());
    expect(status).toHaveTextContent(CANNOT_REACH);
    expect(retry).not.toHaveBeenCalled();
  });

  it("shows that it is working, keeps the focus, and ignores a second press", async () => {
    let answer: (response: Response) => void = () => {};
    answers.mockImplementation(() => new Promise((done) => (answer = done)));
    const retry = vi.fn();
    render(<ErrorMessage error={new Error("x")} retry={retry} />);
    const button = screen.getByRole("button", { name: "Try again" });
    button.focus();
    fireEvent.click(button);
    expect(button).toHaveTextContent("Trying");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveFocus();
    fireEvent.click(button);
    expect(fireEvent.click(screen.getByRole("link"))).toBe(false);
    expect(answers).toHaveBeenCalledOnce();
    answer(new Response("{}"));
    await waitFor(() => expect(retry).toHaveBeenCalledOnce());
  });

  it("does nothing when the person has left before our server answers", async () => {
    let answer: (response: Response) => void = () => {};
    answers.mockImplementation(() => new Promise((done) => (answer = done)));
    const retry = vi.fn();
    const { unmount } = render(<ErrorMessage error={new Error("x")} retry={retry} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    unmount();
    answer(new Response("{}"));
    await new Promise((done) => setTimeout(done));
    expect(retry).not.toHaveBeenCalled();
  });

  it("starts afresh when Next.js hides this page during a check and shows it again", async () => {
    const done: ((response: Response) => void)[] = [];
    answers.mockImplementation(() => new Promise((resolve) => done.push(resolve)));
    const retry = vi.fn();
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <ErrorMessage error={new Error("x")} retry={retry} />
      </Activity>
    );
    const { rerender } = render(page("visible"));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    rerender(page("hidden"));
    rerender(page("visible"));
    const button = await screen.findByRole("button", { name: "Try again" });
    // The answer to the old press must not do anything now.
    done[0]!(new Response("{}"));
    await new Promise((resolve) => setTimeout(resolve));
    expect(retry).not.toHaveBeenCalled();
    fireEvent.click(button);
    done[1]!(new Response("{}"));
    await waitFor(() => expect(retry).toHaveBeenCalledOnce());
  });

  it("stops waiting after five seconds, also in a browser without AbortSignal.timeout", async () => {
    vi.stubGlobal("AbortSignal", { ...AbortSignal, timeout: undefined });
    // Not a fake clock: jsdom makes its animation frames with the same timer. A frame that waits when
    // the fake clock goes away never comes, and nor does any later one.
    const timers = vi.spyOn(globalThis, "setTimeout");
    answers.mockImplementation(
      (_, options) =>
        new Promise((_, reject) =>
          options!.signal!.addEventListener("abort", () => reject(new Error("aborted"))),
        ),
    );
    render(<ErrorMessage error={new Error("x")} retry={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    const [stopWaiting] = timers.mock.calls.find(([, delay]) => delay === 5_000)!;
    timers.mockRestore();
    expect(screen.getByRole("button")).toHaveTextContent("Trying");
    act(() => stopWaiting());
    expect(await screen.findByText(CANNOT_REACH)).toBeInTheDocument();
  });

  it("leaves a press that opens the home page in a new tab to the browser", () => {
    render(<ErrorMessage error={new Error("x")} retry={() => {}} />);
    expect(fireEvent.click(screen.getByRole("link"), { metaKey: true })).toBe(true);
    expect(answers).not.toHaveBeenCalled();
  });

  describe("after Try again works", () => {
    function Page({ children }: { children: ReactNode }) {
      const [isBroken, setIsBroken] = useState(true);
      return isBroken ? (
        <ErrorMessage error={new Error("x")} retry={() => setIsBroken(false)} />
      ) : (
        <main>{children}</main>
      );
    }
    const tryAgain = () => {
      const button = screen.getByRole("button", { name: "Try again" });
      button.focus();
      fireEvent.click(button);
    };

    it("moves the focus to the page's heading, not to the start of the page", async () => {
      render(
        <>
          <main style={{ display: "none" }}>
            <h1>An earlier page</h1>
          </main>
          <Page>
            <h1>Check a garage quote</h1>
          </Page>
        </>,
      );
      tryAgain();
      const heading = await screen.findByRole("heading", { name: "Check a garage quote" });
      await waitFor(() => expect(heading).toHaveFocus());
    });

    describe("on a page that is still loading", () => {
      function SlowPage({ isLoaded }: { isLoaded: boolean }) {
        return (
          <Page>
            {isLoaded ? <h1>2025 Kia Picanto</h1> : <p>Getting the records</p>}
            <a href="/pricing">Pricing</a>
          </Page>
        );
      }

      it("waits in the main part, then goes to the heading", async () => {
        const { rerender } = render(<SlowPage isLoaded={false} />);
        tryAgain();
        await waitFor(() => expect(screen.getByRole("main")).toHaveFocus());
        const focus = vi.spyOn(HTMLElement.prototype, "focus");
        rerender(<SlowPage isLoaded />);
        await waitFor(() => expect(screen.getByRole("heading")).toHaveFocus());
        expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
        focus.mockRestore();
      });

      it("does not take the focus back from a person who has moved on", async () => {
        const { rerender } = render(<SlowPage isLoaded={false} />);
        tryAgain();
        await waitFor(() => expect(screen.getByRole("main")).toHaveFocus());
        screen.getByRole("link").focus();
        rerender(<SlowPage isLoaded />);
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        expect(screen.getByRole("link")).toHaveFocus();
      });
    });

    it("goes to the message again when the page breaks again, with Next.js's own retry", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      let triesLeft = 2;
      function Breaks() {
        if (triesLeft > 0) throw new Error("x");
        return (
          <main>
            <h1>It works</h1>
          </main>
        );
      }
      render(
        <ErrorBoundary errorComponent={ErrorMessage}>
          <Breaks />
        </ErrorBoundary>,
      );
      triesLeft = 1;
      tryAgain();
      await waitFor(() => expect(screen.getByText("We could not show this page")).toHaveFocus());
      triesLeft = 0;
      tryAgain();
      await waitFor(() => expect(screen.getByText("It works")).toHaveFocus());
    });

    it("leaves the focus where the page itself put it", async () => {
      render(
        <Page>
          <h1>Your car</h1>
          <input aria-label="Plate" autoFocus />
        </Page>,
      );
      tryAgain();
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      expect(screen.getByLabelText("Plate")).toHaveFocus();
    });
  });
});
