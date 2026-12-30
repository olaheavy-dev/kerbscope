import { act, fireEvent, render, screen } from "@testing-library/react";

import { ChatPage } from "@/components/chat/ChatPage";
import { CompareForm } from "@/components/CompareForm";
import { QuoteTool } from "@/components/QuoteTool";
import { RightsTool } from "@/components/RightsTool";

import { ErrorReference } from "./ErrorReference";

vi.mock("@/lib/api/browser", () => import("@/lib/api/browserForTests"));

const REFERENCE = "4bf92f3577b34da6a3ce929d0e0e4736";
const OTHER = "0af7651916cd43dd8448eb211c80319c";
const PLATE = "MK15CLI";

/** The API's reply when its own code goes wrong (backend UnexpectedErrors.cs). */
const broken = (traceId: unknown = REFERENCE) =>
  new Response(
    JSON.stringify({ title: "Something went wrong", status: 500, detail: "Try again.", traceId }),
    { status: 500, headers: { "content-type": "application/problem+json" } },
  );
const answers = vi.fn<typeof fetch>();

beforeEach(() => {
  answers.mockReset().mockImplementation(async () => broken());
  vi.stubGlobal("fetch", answers);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const box = () => screen.getByLabelText<HTMLInputElement>(/number plate$/);
const type = (text: string) => {
  fireEvent.change(box(), { target: { value: text } });
  fireEvent.submit(box().closest("form")!);
};

/** The value stands beside the message, and not in the alert, where a screen reader would read all of it at once. */
async function expectReference(message: RegExp, label = "Reference:") {
  const alert = await screen.findByText(message);
  const value = screen.getByText(REFERENCE);
  expect(value.closest("p")).toHaveTextContent(`${label} ${REFERENCE}`);
  expect(value.closest('[role="alert"]')).toBeNull();
  expect(alert.compareDocumentPosition(value) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByRole("button", { name: /^Copy the reference/ })).toBeEnabled();
}

describe("the reference under an error", () => {
  it("shows for a car check, and goes with the next try", async () => {
    render(<ChatPage />);
    type("YP17 KRI");
    await expectReference(/^We could not check this car just now/, "Reference");
    expect(box()).toHaveAccessibleDescription(/^We could not check this car just now\. [^:]*$/);

    answers.mockImplementation(async () => Response.json({ error: "Not found." }, { status: 404 }));
    fireEvent.click(screen.getByRole("button", { name: /^Try again/ }));
    expect(await screen.findByText("Not found.")).toBeInTheDocument();
    expect(screen.queryByText(/Reference/)).toBeNull();
  });

  it("shows for a question", async () => {
    render(<ChatPage />);
    type("Can I get my money back?");
    await expectReference(/^Kerbscope could not answer just now/, "Reference");
  });

  it("shows for an answer that breaks after it has started", async () => {
    answers.mockImplementation(
      async () =>
        new Response(
          `event: run-started\ndata: {}\n\nevent: error\ndata: {"traceId":"${REFERENCE}"}\n\n`,
          { headers: { "content-type": "text/event-stream" } },
        ),
    );
    render(<ChatPage />);
    type("Can I get my money back?");
    await expectReference(/^Kerbscope could not answer just now/, "Reference");
  });

  it("shows for a question when the answer is not streamed", async () => {
    answers.mockImplementation(async (address) =>
      String(address).endsWith("/stream") ? new Response(null, { status: 404 }) : broken(),
    );
    render(<ChatPage />);
    type("Can I get my money back?");
    await expectReference(/^Kerbscope could not answer just now/, "Reference");
  });

  it("shows for each car of a comparison that failed", async () => {
    let calls = 0;
    answers.mockImplementation(async () => broken([REFERENCE, OTHER][calls++]));
    render(<CompareForm samplePlates={[]} onCompared={() => {}} />);
    const [first, second] = screen.getAllByRole("textbox");
    fireEvent.change(first!, { target: { value: "YP17KRI" } });
    fireEvent.change(second!, { target: { value: "LD21VWI" } });
    fireEvent.click(screen.getByRole("button", { name: /^Compare/ }));
    expect(await screen.findByText(REFERENCE)).toBeInTheDocument();
    expect(screen.getByText(OTHER)).toBeInTheDocument();
    // Two buttons, so each says which car it is for.
    for (const plate of ["YP17KRI", "LD21VWI"])
      expect(
        screen.getByRole("button", { name: `Copy the reference for ${plate}` }),
      ).toBeInTheDocument();
    fireEvent.change(first!, { target: { value: "YP17KR" } });
    expect(screen.queryByText(/Reference/)).toBeNull();
  });

  it("shows for a quote", async () => {
    render(<QuoteTool />);
    fireEvent.change(screen.getByLabelText("Price, in pounds"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Check the quote" }));
    await expectReference(/^We could not check the quote just now/);
  });

  it("shows for the last MOT beside a quote", async () => {
    answers.mockImplementation(async (address) =>
      String(address).includes("/audit")
        ? broken()
        : Response.json({ error: "No." }, { status: 400 }),
    );
    render(<QuoteTool />);
    fireEvent.change(screen.getByLabelText("Number plate (optional)"), {
      target: { value: "YP17 KRI" },
    });
    fireEvent.change(screen.getByLabelText("Price, in pounds"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Check the quote" }));
    await expectReference(/^We could not check this car just now/);
  });

  it("shows for the rights check", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-07-08T12:00:00Z") });
    render(<RightsTool />);
    fireEvent.click(screen.getByLabelText("A dealer"));
    fireEvent.change(screen.getByLabelText("When did you get the car?"), {
      target: { value: "2026-03-10" },
    });
    fireEvent.change(screen.getByLabelText("When did you first notice the fault?"), {
      target: { value: "2026-07-01" },
    });
    fireEvent.click(screen.getByLabelText("Hire purchase (HP)"));
    fireEvent.click(screen.getByRole("button", { name: "Check your rights" }));
    await expectReference(/^We could not check your dates just now/);
  });

  it.each([undefined, null, 15, PLATE, `${REFERENCE} ${PLATE}`, REFERENCE.toUpperCase()])(
    "does not show when the API sends none, or something else: %j",
    async (traceId) => {
      answers.mockImplementation(async () => broken(traceId === undefined ? null : traceId));
      render(<ChatPage />);
      type("YP17 KRI");
      expect(await screen.findByText(/^We could not check this car just now/)).toBeInTheDocument();
      expect(screen.queryByText(/Reference/)).toBeNull();
      expect(document.body).not.toHaveTextContent(PLATE);
    },
  );
});

describe("the button that copies the reference", () => {
  const press = async () => {
    await act(async () => fireEvent.click(screen.getByRole("button")));
  };

  it("copies only the value, and says so", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(<ErrorReference value={REFERENCE} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    await press();
    expect(writeText).toHaveBeenCalledExactlyOnceWith(REFERENCE);
    expect(screen.getByRole("status")).toHaveTextContent("Reference copied");
    // The name stays, so a screen reader does not lose the button.
    expect(screen.getByRole("button", { name: /^Copy the reference/ })).toBeInTheDocument();
  });

  it("says when the browser does not allow it", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    render(<ErrorReference value={REFERENCE} />);
    await press();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Could not copy. Select the text instead.",
    );
  });
});
