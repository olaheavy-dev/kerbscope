import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { MyCars } from "@/components/saved/MyCars";
import { takeChatRequest, watchChatRequests } from "@/lib/chat/handoff";
import { onDeleted, openMyCars } from "@/lib/saved/myCars";
import { forgetForTests as forgetAccount, showAccount, watchAccount } from "@/lib/saved/person";
import { finishSteps } from "@/testing/finishSteps";

// My cars (#586), with an API that this file answers. The browser tests have the pictures and the real focus.
vi.mock("@/lib/api/browser", () => import("@/lib/api/browserForTests"));
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const car = (registrationNumber: string, more: object = {}) => ({
  registrationNumber,
  make: "FORD",
  model: "FIESTA",
  motExpiryDate: "2099-03-13",
  checkedOn: "2026-12-31",
  colour: "BLUE",
  bodyArchetype: "hatchback",
  shortAnswer: { code: "clear", count: null },
  savedAnswers: 0,
  ...more,
});
const answer = (conversationId: string, question: string, more: object = {}) => ({
  conversationId,
  question,
  answer: `About: ${question}`,
  agentName: "x",
  reasonCode: "x",
  status: "Completed",
  requiresHumanApproval: false,
  draftLetter: null,
  askedAt: "2026-11-30T10:00:00Z",
  ...more,
});

let replies: Record<string, () => Response | Promise<Response>>;
const fetched = vi.fn<typeof fetch>();
const calls = (path: string) =>
  fetched.mock.calls.filter(([url]) => String(url).endsWith(path)).map(([, init]) => init?.body);
const list =
  (cars: object[], answersWithNoCar = 0, hasMore = false) =>
  () =>
    Response.json({ cars, answersWithNoCar, hasMore });

beforeEach(async () => {
  push.mockReset();
  takeChatRequest();
  replies = { list: list([]) };
  fetched.mockReset().mockImplementation(async (url) => replies[String(url).split("/").at(-1)!]!());
  vi.stubGlobal("fetch", fetched);
  await finishSteps();
});
afterEach(() => vi.unstubAllGlobals());

const press = (name: string | RegExp) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name })));
async function open() {
  render(<MyCars />);
  await press("My cars");
  return screen.getByRole("dialog");
}

it("asks for nothing until it is opened, and then shows shapes until the cars are there", async () => {
  let answerNow: (list: Response) => void = () => {};
  replies.list = () => new Promise((done) => (answerNow = done));
  render(<MyCars />);
  expect(fetched).not.toHaveBeenCalled();
  await press("My cars");
  expect(screen.getByTestId("cars-loading")).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Loading your saved cars.");
  await act(async () => answerNow(list([car("YP17KRI"), car("LD21VWI")])()));
  expect(screen.getByRole("dialog", { name: "My cars (2)" })).toBeInTheDocument();
  expect(screen.queryByTestId("cars-loading")).toBeNull();
});

it("says what each card holds", async () => {
  replies.list = list(
    [
      car("YP17KRI", { savedAnswers: "2", shortAnswer: { code: "items", count: "2" } }),
      car("LD21VWI", { motExpiryDate: "2026-01-02" }),
      car("MK15CLI", {
        make: null,
        model: null,
        checkedOn: null,
        motExpiryDate: null,
        shortAnswer: null,
        savedAnswers: 1,
      }),
    ],
    3,
    true,
  );
  await open();
  const [first, ended, only] = screen.getAllByRole("listitem", { name: /, |MK15/ });
  expect(first).toHaveAccessibleName("YP17 KRI, Ford Fiesta");
  expect(first).toHaveTextContent("Worth viewing, but ask about 2 items from the last MOT");
  expect(first).toHaveTextContent("MOT until 13 March 2099");
  expect(first).toHaveTextContent("Checked 31 December 2026");
  expect(first).toHaveTextContent("2 saved answers");
  expect(ended).toHaveTextContent("MOT ended on 2 January 2026");
  expect(within(ended!).getByTestId("saved-tone")).toHaveAttribute("data-tone", "warning");
  expect(only).toHaveTextContent("Only answers are saved for this car.");
  expect(only).not.toHaveTextContent("Checked");
  expect(screen.getByText(/Only your newest cars are shown here\./)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "General answers (3)" })).toBeInTheDocument();
});

it("sends an empty list to the question box, here or on the home page", async () => {
  await open();
  expect(screen.getByText("No saved cars yet")).toBeInTheDocument();
  await press("Check a car");
  await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  expect(takeChatRequest()).toEqual({ box: true });
  expect(document.querySelector("dialog[open]")).toBeNull();

  const heard = vi.fn(() => takeChatRequest());
  const stop = watchChatRequests(heard);
  push.mockClear();
  await press("My cars");
  await press("Check a car");
  await waitFor(() => expect(heard).toHaveBeenCalled());
  expect(push).not.toHaveBeenCalled();
  stop();
});

it("checks a car again in the chat, also from inside the opened car", async () => {
  replies.list = list([car("YP17KRI")]);
  replies["open-car"] = () => Response.json({ car: car("YP17KRI"), answers: [], hasMore: false });
  await open();
  await press("Check again, YP17 KRI");
  await waitFor(() => expect(takeChatRequest()).toEqual({ check: "YP17 KRI" }));
  await press("My cars");
  await press("Open, YP17 KRI");
  const inner = screen.getAllByRole("dialog").at(-1)!;
  expect(within(inner).getByText(/^No saved answers for this car\./)).toBeInTheDocument();
  await act(
    async () =>
      void fireEvent.click(within(inner).getByRole("button", { name: "Check again, YP17 KRI" })),
  );
  await waitFor(() => expect(takeChatRequest()).toEqual({ check: "YP17 KRI" }));
  expect(document.querySelector("dialog[open]")).toBeNull();
});

it("asks before it deletes, and the focus goes to the next car", async () => {
  const heard = vi.fn();
  const stop = onDeleted(heard);
  replies.list = list([car("YP17KRI", { savedAnswers: 2 }), car("LD21VWI")]);
  replies["delete-car"] = () => new Response(null, { status: 503 });
  await open();
  await press("Delete YP17 KRI");
  const question = screen.getByRole("group", {
    name: "Delete YP17 KRI and its 2 saved answers?",
  });
  expect(question).toHaveFocus();
  expect(question).toHaveTextContent("This cannot be undone.");
  expect(calls("delete-car")).toEqual([]);
  await press("Cancel");
  expect(question).not.toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Delete YP17 KRI" })).toHaveFocus(),
  );

  await press("Delete YP17 KRI");
  await press("Delete");
  expect(screen.getByRole("alert")).toHaveTextContent("Could not delete just now. Try again.");
  replies["delete-car"] = () => new Response(null, { status: 204 });
  await press("Delete");
  expect(calls("delete-car").at(-1)).toBe('{"registrationNumber":"YP17KRI"}');
  expect(screen.getByRole("status")).toHaveTextContent("YP17 KRI is deleted.");
  await waitFor(() => expect(screen.getByRole("listitem", { name: /^LD21 VWI/ })).toHaveFocus());
  expect(screen.getByRole("dialog", { name: "My cars (1)" })).toBeInTheDocument();
  expect(heard).toHaveBeenCalledExactlyOnceWith({ plate: "YP17 KRI" });

  await press("Delete LD21 VWI");
  await press("Delete");
  expect(screen.getByText("No saved cars yet")).toBeInTheDocument();
  stop();
});

it("shows saved answers by conversation, and deletes one", async () => {
  replies.list = list([car("YP17KRI", { savedAnswers: 3 })]);
  replies["open-car"] = () =>
    Response.json({
      car: car("YP17KRI"),
      hasMore: true,
      answers: [
        answer("b", "Is it cheap to run?", { askedAt: "2026-12-01T10:00:00Z" }),
        answer("a", "Any recalls?", { reasonCode: "recall-card", answer: "Safety recalls" }),
        answer("b", "Can I send it back?", {
          answer: "Consumer Rights Act 2015 s.22: You have 30 days.",
          draftLetter: "Dear garage",
        }),
      ],
    });
  replies["delete-conversation"] = () => new Response(null, { status: 204 });
  await open();
  await press("Open, YP17 KRI");
  const [newest, older] = screen.getAllByRole("region", { name: /^Conversation: / });
  expect(newest).toHaveAccessibleName("Conversation: Can I send it back?");
  expect(within(newest!).getByText("Consumer Rights Act 2015, section 22")).toBeInTheDocument();
  expect(newest).toHaveTextContent("Check this letter before you send it");
  expect(newest).toHaveTextContent("Asked 1 December 2026, 10:00am");
  // The recall card is made from today's records, so only a note was saved.
  expect(older).toHaveTextContent("You saw this car's safety recalls.");
  expect(screen.getByText(/Only the newest answers are shown here\./)).toBeInTheDocument();

  await press("Delete the conversation: Can I send it back?");
  expect(screen.getByRole("group", { name: "Delete this conversation?" })).toHaveTextContent(
    "This deletes every answer in it, including any that are not about this car.",
  );
  await act(
    async () => void fireEvent.click(within(newest!).getByRole("button", { name: "Delete" })),
  );
  expect(calls("delete-conversation")).toEqual(['{"conversationId":"b"}']);
  expect(newest).not.toBeInTheDocument();
  // The keyboard goes on at the next conversation.
  expect(older).toHaveFocus();
  // The counts behind this window are old, so the list is read again once it closes.
  expect(calls("list")).toHaveLength(1);
  const inner = screen.getAllByRole("dialog").at(-1)!;
  await act(
    async () => void fireEvent.click(within(inner).getAllByRole("button", { name: "Close" })[0]!),
  );
  await waitFor(() => expect(calls("list")).toHaveLength(2));
});

it("names what goes in the window of the answers about no car", async () => {
  replies.list = list([], 1);
  replies["no-car"] = () =>
    Response.json({ hasMore: false, answers: [answer("a", "What is MOT?")] });
  await open();
  await press("General answers (1)");
  await press("Delete the conversation: What is MOT?");
  expect(screen.getByRole("group", { name: "Delete this conversation?" })).toHaveTextContent(
    "This deletes every answer in it, including any about a car.",
  );
});

it("keeps a deleted car away when two are deleted at once", async () => {
  replies.list = list([car("YP17KRI"), car("LD21VWI"), car("MK15CLI")]);
  const answers: (() => void)[] = [];
  replies["delete-car"] = () =>
    new Promise((done) => answers.push(() => done(new Response(null, { status: 204 }))));
  await open();
  for (const plate of ["YP17 KRI", "LD21 VWI"]) {
    await press(`Delete ${plate}`);
    const question = screen.getByRole("group", { name: `Delete ${plate}?` });
    await act(
      async () => void fireEvent.click(within(question).getByRole("button", { name: "Delete" })),
    );
  }
  // Both answers come before the page is drawn again.
  await act(async () => answers.forEach((each) => each()));
  const [left, ...more] = screen.getAllByRole("listitem", { name: /YP17|LD21|MK15/ });
  expect(more).toEqual([]);
  expect(left).toHaveAccessibleName(/^MK15 CLI/);
  expect(left).toHaveFocus();
});

it("moves the focus after a delete, also when the page is drawn late", async () => {
  // The next frame can come before React has taken the card away.
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => (run(0), 0));
  replies.list = list([car("YP17KRI"), car("LD21VWI")]);
  replies["delete-car"] = () => new Response(null, { status: 204 });
  await open();
  await press("Delete YP17 KRI");
  await press("Cancel");
  expect(screen.getByRole("button", { name: "Delete YP17 KRI" })).toHaveFocus();
  await press("Delete YP17 KRI");
  await press("Delete");
  expect(screen.getByRole("listitem", { name: /^LD21 VWI/ })).toHaveFocus();
});

it("says why nothing shows, and tries again", async () => {
  replies.list = () => new Response(null, { status: 503 });
  await open();
  expect(screen.getByRole("alert")).toHaveTextContent("We could not load your saved cars.");
  const busy = "You have asked a lot in a short time. Wait a moment and try again.";
  replies.list = () => Response.json({ error: busy }, { status: 429 });
  await press("Try again");
  expect(screen.getByRole("alert")).toHaveTextContent(busy);
  replies.list = list([car("YP17KRI")]);
  await press("Try again");
  expect(screen.getByRole("listitem", { name: /^YP17 KRI/ })).toBeInTheDocument();
});

it("cancels a delete with Escape, and the window stays open", async () => {
  replies.list = list([car("YP17KRI")]);
  replies["open-car"] = () =>
    Response.json({ hasMore: false, answers: [answer("a", "Any recalls?")] });
  await open();
  const escape = async (bin: string) => {
    await press(bin);
    const question = screen.getByRole("group", { name: /^Delete / });
    // The browser closes a window for Escape, unless the page took the key.
    let isLeft = true;
    await act(async () => void (isLeft = fireEvent.keyDown(question, { key: "Escape" })));
    expect(isLeft).toBe(false);
    expect(question).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: bin })).toHaveFocus();
  };
  await escape("Delete YP17 KRI");
  await press("Open, YP17 KRI");
  await escape("Delete the conversation: Any recalls?");
});

it("says when there are more cars than it shows, and names pictures only when there are some", async () => {
  const only = { make: null, model: null, checkedOn: null, motExpiryDate: null, shortAnswer: null };
  replies.list = list([car("MK15CLI", only)], 0, true);
  await open();
  expect(screen.getByRole("dialog", { name: "My cars (1+)" })).toBeInTheDocument();
  expect(screen.queryByText(/illustrations/)).toBeNull();
  expect(screen.getByText("Only your newest cars are shown here.")).toBeInTheDocument();
});

it("draws the header again after the window that says signed out", async () => {
  const refresh = vi.fn();
  forgetAccount();
  showAccount("a");
  const stop = watchAccount(refresh);
  replies.list = () => new Response(null, { status: 401 });
  await open();
  expect(screen.getByText("You are signed out")).toBeInTheDocument();
  expect(refresh).not.toHaveBeenCalled();
  await press("Close");
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  stop();
  forgetAccount();
});

it("shows nothing of the person once they are signed out in another tab", async () => {
  replies.list = list([car("YP17KRI")]);
  replies["delete-car"] = () => new Response(null, { status: 401 });
  await open();
  await press("Delete YP17 KRI");
  await press("Delete");
  expect(screen.getByText("You are signed out")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
  expect(screen.queryByText("YP17 KRI")).toBeNull();
  expect(screen.getByRole("dialog", { name: "My cars" })).toBeInTheDocument();
});

it("opens from the notice in the chat, and gives the focus back", async () => {
  render(
    <>
      <button type="button">View</button>
      <MyCars />
    </>,
  );
  const view = screen.getByRole("button", { name: "View" });
  await act(async () => void openMyCars(view));
  expect(screen.getByRole("dialog", { name: "My cars" })).toBeInTheDocument();
  expect(view).toHaveFocus();
});
