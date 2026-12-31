import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ChatPage } from "@/components/chat/ChatPage";
import { forgetForTests, leaveToSignIn } from "@/lib/saved/comeBack";
import { forgetForTests as forgetAccount, showAccount } from "@/lib/saved/person";
import { offerMyCars, tellDeleted } from "@/lib/saved/myCars";
import { finishSteps } from "@/testing/finishSteps";

// Saving in the chat (#586), with an API that this file answers. The browser tests have the pictures.
vi.mock("@/lib/api/browser", () => import("@/lib/api/browserForTests"));

const AUDIT = {
  vehicle: {
    registrationNumber: "YP17 KRI",
    make: "FORD",
    model: "FIESTA",
    colour: "BLUE",
    fuelType: "PETROL",
    euroStatus: "EURO 6",
    taxStatus: "Taxed",
    motStatus: "Valid",
    bodyArchetype: "hatchback",
    taxDueDate: "2099-03-01",
    motExpiryDate: "2099-03-13",
  },
  motHistory: [],
  motHistoryRead: true,
  verification: {
    ulezStatus: "Compliant",
    ulezReason: "",
    clockingFlags: [],
    averageAnnualMiles: 0,
  },
  provenance: { vehicleSource: "sample", motSource: "sample" },
};
const runOf = (n: number) => ({
  runId: `run-${n}`,
  handoff: {
    toAgentId: "mot-history-analyst",
    toAgent: "x",
    fromAgent: "x",
    intent: "",
    reasonCode: "",
  },
  status: "Completed",
  summary: `Answer number ${n}.`,
  effectiveTools: [],
  toolReceipts: [],
  citations: [],
  requiresHumanApproval: false,
  approvalNote: null,
  events: [],
  draftLetter: null,
  saveSeal: { runId: `run-${n}`, registrationNumber: "YP17KRI", seal: `seal-${n}` },
});

let runs: number;
let saves: (path: string) => Response;
const fetched = vi.fn<typeof fetch>();
const calls = (path: string) =>
  fetched.mock.calls
    .filter(([url]) => String(url).endsWith(path))
    .map(([, init]) => JSON.parse(String(init?.body)));
const refuse = (status: number, body: unknown) => () => Response.json(body, { status });
const signedOut = refuse(401, { title: "Unauthorized" });

beforeEach(async () => {
  runs = 0;
  saves = (path) =>
    path.endsWith("save-car")
      ? Response.json({ keptEarlier: false })
      : new Response(null, { status: 204 });
  fetched.mockReset().mockImplementation(async (input) => {
    const path = String(input);
    if (path.endsWith("/vehicles/audit")) return Response.json(AUDIT);
    if (path.endsWith("/assistant/stream")) return Response.json(runOf(++runs));
    if (path.includes("/cases/")) return saves(path);
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal("fetch", fetched);
  sessionStorage.clear();
  await finishSteps();
});
const stops: (() => void)[] = [];
afterEach(() => {
  vi.unstubAllGlobals();
  stops.splice(0).forEach((stop) => stop());
  forgetForTests();
  forgetAccount();
  window.history.replaceState(null, "", "/");
});
/** The end of the sign-in of the chat that waits: the header then has an account. */
function finishSignIn(account = "a") {
  const { attempt } = JSON.parse(sessionStorage.getItem("kerbscope-come-back")!);
  window.history.replaceState(null, "", `/#signed-in=${attempt}`);
  forgetAccount();
  showAccount(account);
  stops.push(offerMyCars(() => {}));
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const page = () => render(<ChatPage account={<i />} />);
async function say(text: string) {
  fireEvent.change(screen.getByRole("textbox", { name: /number plate$/ }), {
    target: { value: text },
  });
  await act(
    async () =>
      void fireEvent.submit(
        screen.getByRole("textbox", { name: /number plate$/ }).closest("form")!,
      ),
  );
}
async function check() {
  const shown = page();
  await say("YP17 KRI");
  await screen.findByRole("article", { name: "Result for YP17 KRI" });
  return shown;
}
async function ask(text: string) {
  await say(text);
  await screen.findByText(`Answer number ${runs}.`);
}
const press = (name: string | RegExp) => act(async () => void fireEvent.click(button(name)));

const isSavedSaid = () =>
  within(screen.getByTestId("save-conversation")).queryByText("Saved") !== null &&
  screen.queryByRole("button", { name: "Saved" }) === null;

it("shows nothing about saving while sign-in is off", async () => {
  sessionStorage.setItem("kerbscope-come-back", "not ours to read");
  render(<ChatPage />);
  await say("YP17 KRI");
  await screen.findByRole("article", { name: "Result for YP17 KRI" });
  await ask("Is it reliable?");
  expect(screen.queryByRole("button", { name: /save/i })).toBeNull();
  expect(sessionStorage).toHaveLength(1);
});

it("saves the car, says so, and a second press only says it again", async () => {
  await check();
  await press("Save car, YP17 KRI");
  expect(calls("save-car")).toEqual([{ registrationNumber: "YP17KRI" }]);
  expect(button("Saved, YP17 KRI")).toBeVisible();
  const notice = screen.getByTestId("saved-notice");
  expect(notice).toHaveTextContent("Saved to My cars");
  await press("Saved, YP17 KRI");
  expect(screen.getByTestId("saved-notice")).not.toBe(notice);
  expect(calls("save-car")).toHaveLength(1);
  // My cars deletes it, so the chat no longer says that it is saved.
  act(() => tellDeleted({ plate: "YP17 KRI" }));
  expect(button("Save car, YP17 KRI")).toBeVisible();
  expect(screen.queryByTestId("saved-notice")).toBeNull();
});

it("opens My cars from the notice, and the notice goes after a time", async () => {
  const open = vi.fn();
  const stop = offerMyCars(open);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    render(<ChatPage account={<i />} />);
    await say("YP17 KRI");
    await press("Save car, YP17 KRI");
    await press("View");
    expect(open).toHaveBeenCalledWith(button("View"));
    fireEvent.pointerEnter(screen.getByTestId("saved-notice"));
    act(() => void vi.advanceTimersByTime(60_000));
    fireEvent.pointerLeave(screen.getByTestId("saved-notice"));
    act(() => void vi.advanceTimersByTime(9_000));
    expect(screen.getByTestId("saved-notice")).toBeVisible();
    act(() => void vi.advanceTimersByTime(1_000));
    expect(screen.queryByTestId("saved-notice")).toBeNull();
  } finally {
    vi.useRealTimers();
    stop();
  }
});

it("takes the notice away when the next save fails", async () => {
  await check();
  await ask("Is it reliable?");
  await press("Save car, YP17 KRI");
  expect(screen.getByTestId("saved-notice")).toBeVisible();
  saves = refuse(503, {});
  await press("Save conversation");
  expect(screen.queryByTestId("saved-notice")).toBeNull();
  expect(screen.getByText("Could not save just now. Try again.")).toBeVisible();
});

it("says that the earlier result stays when the MOT history was not read", async () => {
  saves = () => Response.json({ keptEarlier: true });
  await check();
  await press("Save car, YP17 KRI");
  expect(screen.getByTestId("saved-notice")).toHaveTextContent(
    "The MOT history could not be read this time, so My cars keeps your earlier result.",
  );
});

it("says what went wrong, and never that it is saved", async () => {
  await check();
  saves = refuse(503, { title: "Service Unavailable" });
  await press("Save car, YP17 KRI");
  expect(screen.getByText("Could not save just now. Try again.")).toBeVisible();
  const full = "You can keep up to 50 cars. Delete one to save another.";
  saves = refuse(409, { code: "too-many-cars", error: full });
  await press("Save car, YP17 KRI");
  expect(screen.getByText(full)).toBeVisible();
  expect(button("View in My cars")).toBeVisible();
  expect(screen.queryByTestId("saved-notice")).toBeNull();
});

describe("without a sign-in", () => {
  it("opens a small box, which Escape and a press outside close", async () => {
    saves = signedOut;
    await check();
    await press("Save car, YP17 KRI");
    const box = screen.getByRole("group", { name: "Sign in to save this car" });
    expect(box).toHaveFocus();
    expect(box).toHaveAccessibleDescription("Find it again on any device. No password needed.");
    fireEvent.keyDown(box, { key: "Escape" });
    expect(box).not.toBeInTheDocument();
    expect(button("Save car, YP17 KRI")).toHaveFocus();
    await press("Save car, YP17 KRI");
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("group", { name: "Sign in to save this car" })).toBeNull();
    expect(sessionStorage).toHaveLength(0);
  });

  /** Presses "Sign in" in the box, and comes back to a page that was loaded again. */
  async function signInFrom(save: string | RegExp, thenSaves = saves) {
    const shown = await check();
    await ask("Is it reliable?");
    saves = signedOut;
    await press(save);
    const link = screen.getByRole("link", { name: "Sign in" });
    // No plate in the address.
    expect(link).toHaveAttribute("href", "/sign-in");
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(sessionStorage).toHaveLength(1);
    expect(link.getAttribute("href")).toMatch(/\/sign-in#chat=[0-9a-f-]{36}$/);
    shown.unmount();
    await finishSteps();
    saves = thenSaves;
    fetched.mockClear();
    finishSignIn();
    page();
    await screen.findByRole("article", { name: "Result for YP17 KRI" });
    expect(sessionStorage).toHaveLength(0);
  }

  it("comes back to the same car and conversation, and saves the car once", async () => {
    await signInFrom("Save car, YP17 KRI");
    expect(screen.getByText("Answer number 1.")).toBeVisible();
    await waitFor(() => expect(button("Saved, YP17 KRI")).toBeVisible());
    expect(calls("save-car")).toEqual([{ registrationNumber: "YP17KRI" }]);
    expect(button("Save conversation")).toBeVisible();
    // The page is at the car, and not at the newest answer.
    expect(screen.getAllByTestId("chat-turn")[0]).toHaveFocus();
    // Nothing was looked up or asked again.
    expect(calls("audit")).toEqual([]);
    expect(calls("stream")).toEqual([]);
    // A new turn gets a new number.
    await ask("Is it cheap to run?");
    expect(screen.getAllByTestId("chat-turn")).toHaveLength(3);
    expect(calls("stream")[0].history).toMatchObject([{ question: "Is it reliable?" }]);
  });

  it("comes back to the conversation and saves that", async () => {
    await signInFrom("Save conversation");
    await waitFor(() => expect(isSavedSaid()).toBe(true));
    expect(calls("save-conversation")).toHaveLength(1);
    expect(calls("save-car")).toEqual([]);
  });

  it("comes back without an account: the chat is there, nothing is saved, and no box opens", async () => {
    await signInFrom("Save car, YP17 KRI", signedOut);
    await waitFor(() => expect(calls("save-car")).toHaveLength(1));
    expect(button("Save car, YP17 KRI")).toBeVisible();
    expect(screen.queryByRole("group", { name: "Sign in to save this car" })).toBeNull();
  });
});

it("keeps an open chat for a person who presses Sign in in the header, and saves nothing", async () => {
  const shown = await check();
  await ask("Is it reliable?");
  const link = Object.assign(document.createElement("a"), { href: "/sign-in" });
  const noKeys = { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
  act(() => leaveToSignIn({ ...noKeys, currentTarget: link }));
  expect(link.hash).toMatch(/^#chat=[0-9a-f-]{36}$/);
  shown.unmount();
  await finishSteps();
  finishSignIn();
  page();
  await screen.findByRole("article", { name: "Result for YP17 KRI" });
  expect(screen.getAllByTestId("chat-turn").at(-1)).toHaveFocus();
  expect(calls("save-car")).toEqual([]);
  expect(sessionStorage).toHaveLength(0);
});

it("does not go on from the one turn of a smaller chat, because the others came between", async () => {
  const shown = await check();
  await ask("Is it reliable?");
  await ask("my pedal goes to the floor");
  const link = Object.assign(document.createElement("a"), { href: "/sign-in" });
  const noKeys = { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
  act(() => leaveToSignIn({ ...noKeys, currentTarget: link }));
  shown.unmount();
  await finishSteps();
  const kept = JSON.parse(sessionStorage.getItem("kerbscope-come-back")!);
  kept.chat.turns = kept.chat.turns.slice(1, 2);
  sessionStorage.setItem("kerbscope-come-back", JSON.stringify(kept));
  finishSignIn();
  page();
  await screen.findByText("Answer number 1.");
  fetched.mockClear();
  await ask("is that dangerous?");
  expect(calls("stream")[0]).not.toHaveProperty("history");
});

it("says Saved about nothing once nobody is signed in", async () => {
  await check();
  await ask("Is it reliable?");
  await press("Save conversation");
  expect(isSavedSaid()).toBe(true);
  saves = signedOut;
  await press("Save car, YP17 KRI");
  expect(button("Save conversation")).toBeVisible();
});

describe("a conversation", () => {
  it("sends each answer once, all under one id", async () => {
    await check();
    expect(screen.queryByRole("button", { name: "Save conversation" })).toBeNull();
    await ask("Is it reliable?");
    act(() => button("Save conversation").focus());
    await press("Save conversation");
    // It is words, because there is nothing more to press. The keyboard goes on at what there is.
    expect(isSavedSaid()).toBe(true);
    expect(button("View in My cars")).toHaveFocus();
    // Only a screen reader hears of it: the button shows it.
    expect(screen.queryByTestId("saved-notice")).toBeNull();
    expect(screen.getByText("Saved to My cars")).toBeInTheDocument();

    await ask("Is it cheap to run?");
    await press("Save conversation");
    const [first, second] = calls("save-conversation");
    expect(first.answers).toEqual([runOf(1).saveSeal]);
    expect(second.answers).toEqual([runOf(2).saveSeal]);
    expect(first.conversationId).toMatch(/^[0-9a-f-]{36}$/);
    expect(second.conversationId).toBe(first.conversationId);

    act(() => tellDeleted({ conversationId: first.conversationId }));
    await press("Save conversation");
    expect(calls("save-conversation")[2].answers).toHaveLength(2);

    await press("Start again");
    await ask("What is an MOT?");
    await press("Save conversation");
    const last = calls("save-conversation").at(-1);
    expect(last.answers).toEqual([runOf(3).saveSeal]);
    expect(last.conversationId).not.toBe(first.conversationId);
  });

  it("names what this page made itself, and has no button when there is nothing else", async () => {
    await check();
    await press("Similar cars");
    expect(screen.queryByRole("button", { name: "Save conversation" })).toBeNull();
    await ask("Is it reliable?");
    await press("Safety recalls");
    const save = within(screen.getByTestId("save-conversation"));
    expect(save.getByText("Not included: similar cars and safety recalls.")).toBeVisible();
    // Under the newest answer, also when that one cannot be saved.
    expect(
      within(screen.getAllByTestId("chat-turn").at(-1)!).getByTestId("save-conversation"),
    ).toBeVisible();
    await press("Save conversation");
    expect(save.getByText(/^Not included/)).toBeVisible();
  });

  it("does not say Saved after the first of two calls when the second is refused", async () => {
    await check();
    for (let n = 1; n <= 11; n++) await ask(`Question ${n}?`);
    let count = 0;
    saves = () => new Response(null, { status: ++count === 1 ? 204 : 503 });
    await press("Save conversation");
    expect(screen.getByText("Could not save just now. Try again.")).toBeVisible();
    saves = () => new Response(null, { status: 204 });
    await press("Save conversation");
    expect(calls("save-conversation").map(({ answers }) => answers.length)).toEqual([10, 1, 1]);
    expect(isSavedSaid()).toBe(true);
  });
});
