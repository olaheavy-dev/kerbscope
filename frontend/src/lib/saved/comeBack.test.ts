import {
  attemptFor,
  endOldChat,
  forgetForTests,
  keepChat,
  noteAsked,
  offerChat,
  takeChat,
} from "./comeBack";
import { forgetForTests as forgetAccount, showAccount } from "./person";

const KEY = "kerbscope-come-back";
const OTHER = "00000000-0000-4000-8000-000000000001";
const settle = () => new Promise((done) => setTimeout(done, 20));
const stops: (() => void)[] = [];
const until = (stop: () => void) => void stops.push(stop);
const kept = () => JSON.parse(sessionStorage.getItem(KEY) ?? "null");
/** The browser comes from the end of a sign-in, or by any other way. */
const arrive = (path: string, attempt?: string) =>
  window.history.replaceState(null, "", attempt ? `${path}#signed-in=${attempt}` : path);
/** Every chat that comes, in this tab or from another. */
function took() {
  const chats: unknown[] = [];
  until(takeChat((chat) => chats.push(chat)));
  return chats;
}
/** The browser stops the tab, or loads another page: no timer runs. Clearing them also sets the clock back. */
function sleep(ms: number) {
  const now = Date.now();
  vi.clearAllTimers();
  vi.setSystemTime(now + ms);
}
const PLATE = { plate: "YP17 KRI" };

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStorage.clear();
  arrive("/");
  forgetForTests();
  forgetAccount();
});

it("gives the chat back once, at the end of its own sign-in, and nothing of it stays", () => {
  keepChat(PLATE, PLATE);
  arrive("/", kept().attempt);
  until(endOldChat());
  // Not in the address any more, where Back or a copy of it could use it again.
  expect(window.location.hash).toBe("");
  expect(took()).toEqual([PLATE]);
  expect(sessionStorage).toHaveLength(0);
  expect(took()).toEqual([]);
});

it.each([
  ["any other way", undefined],
  ["another sign-in", OTHER],
  ["something that is no attempt", "x"],
])("gives nothing back to a person who comes by %s", async (_, attempt) => {
  keepChat(PLATE, PLATE);
  arrive("/", attempt);
  const chats = took();
  until(endOldChat());
  await settle();
  expect(chats).toEqual([]);
  expect(sessionStorage).toHaveLength(0);
});

it("goes away with the next page of ours, and stays on the sign-in page", () => {
  keepChat(PLATE, PLATE);
  arrive("/sign-in");
  until(endOldChat());
  expect(sessionStorage).toHaveLength(1);
  window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  expect(sessionStorage).toHaveLength(1);
  arrive("/guides");
  until(endOldChat());
  expect(sessionStorage).toHaveLength(0);
});

it("is removed after 5 minutes when nobody asked for a link or for Google", () => {
  vi.useFakeTimers();
  arrive("/sign-in");
  keepChat(PLATE, PLATE);
  vi.advanceTimersByTime(5 * 60_000 - 1);
  expect(sessionStorage).toHaveLength(1);
  vi.advanceTimersByTime(1);
  expect(sessionStorage).toHaveLength(0);
  // Also when the timer did not run, because the browser had stopped the tab.
  keepChat(PLATE, PLATE);
  sleep(5 * 60_000);
  expect(sessionStorage).toHaveLength(1);
  until(endOldChat());
  expect(sessionStorage).toHaveLength(0);
});

it("is removed 30 minutes after it was kept, once somebody asked, also after a new load", () => {
  vi.useFakeTimers();
  arrive("/sign-in");
  keepChat(PLATE, PLATE);
  vi.advanceTimersByTime(4 * 60_000);
  noteAsked("alex@example.com");
  vi.advanceTimersByTime(26 * 60_000 - 1);
  expect(sessionStorage).toHaveLength(1);
  vi.advanceTimersByTime(1);
  expect(sessionStorage).toHaveLength(0);

  keepChat(PLATE, PLATE);
  noteAsked("alex@example.com");
  // Another load: its own timer, for what is left of the time.
  sleep(20 * 60_000);
  until(endOldChat());
  vi.advanceTimersByTime(10 * 60_000 - 1);
  expect(sessionStorage).toHaveLength(1);
  vi.advanceTimersByTime(1);
  expect(sessionStorage).toHaveLength(0);
});

it("does not count after its time, from another version, or when it is no chat", () => {
  const old = { version: 1, at: Date.now(), attempt: OTHER, chat: PLATE };
  const late = {
    version: 2,
    isAsked: true,
    at: Date.now() - 30 * 60_000,
    attempt: OTHER,
    chat: PLATE,
  };
  for (const text of ["no json", "null", "{}", JSON.stringify(old), JSON.stringify(late)]) {
    sessionStorage.setItem(KEY, text);
    arrive("/", OTHER);
    until(endOldChat());
    expect(took(), text).toEqual([]);
    expect(sessionStorage).toHaveLength(0);
  }
});

it("keeps the smaller one when there is no room, and nothing when storage is refused", () => {
  const set = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (value.length > 250) throw new DOMException("full", "QuotaExceededError");
    set.call(this, key, value);
  });
  keepChat("x".repeat(300), "small");
  expect(kept().chat).toBe("small");
  // Then the older one does not stay in its place.
  keepChat("x".repeat(300), "y".repeat(300));
  expect(sessionStorage).toHaveLength(0);
});

describe("in a new tab", () => {
  /** This tab waits on the sign-in page. The page with the link has a storage of its own, which is empty here. */
  function otherTab<Value>(work: () => Value): Value {
    const mine = sessionStorage.getItem(KEY)!;
    sessionStorage.removeItem(KEY);
    try {
      return work();
    } finally {
      sessionStorage.setItem(KEY, mine);
    }
  }
  const openLink = (attempt?: string) => {
    arrive("/", attempt);
    return otherTab(took);
  };

  it("comes from the tab of the same sign-in, once", async () => {
    keepChat(PLATE, PLATE);
    const { attempt } = kept();
    until(offerChat());
    const chats = openLink(attempt);
    await settle();
    expect(chats).toEqual([PLATE]);
    expect(sessionStorage).toHaveLength(0);
  });

  it("does not come for another sign-in, which leaves it where it waits", async () => {
    keepChat(PLATE, PLATE);
    until(offerChat());
    const chats = [openLink(OTHER), openLink()];
    await settle();
    expect(chats).toEqual([[], []]);
    expect(kept().chat).toEqual(PLATE);
  });

  it("leaves a second tab that waits alone", async () => {
    keepChat(PLATE, PLATE);
    until(offerChat());
    const line = new BroadcastChannel(KEY);
    line.postMessage({ say: "taken", attempt: OTHER });
    await settle();
    line.close();
    expect(kept().chat).toEqual(PLATE);
  });
});

describe("the account that it comes from", () => {
  it("is the only one that gets it back", () => {
    showAccount("a");
    keepChat(PLATE, PLATE);
    const { attempt } = kept();
    const text = sessionStorage.getItem(KEY)!;
    for (const [now, chats] of [
      ["a", [PLATE]],
      ["b", []],
    ] as const) {
      sessionStorage.setItem(KEY, text);
      forgetAccount();
      showAccount(now);
      arrive("/", attempt);
      expect(took(), now).toEqual(chats);
      expect(sessionStorage).toHaveLength(0);
    }
  });
});

describe("who asks for the sign-in", () => {
  it("is the same person with the same address, and maybe another one with a different way in", () => {
    for (const next of ["sam@example.com", "google"]) {
      keepChat(PLATE, PLATE);
      const { attempt } = kept();
      expect(attemptFor("alex@example.com")).toBe(attempt);
      // It did not go out, so a corrected address is still the first.
      expect(attemptFor("alexa@example.com")).toBe(attempt);
      noteAsked("alexa@example.com");
      expect(attemptFor("alexa@example.com")).toBe(attempt);
      expect(attemptFor(next)).toBeUndefined();
      expect(sessionStorage).toHaveLength(0);
    }
  });

  it("is the same person after a sign-in that did not work, in this tab or in a new one", () => {
    keepChat(PLATE, PLATE);
    const { attempt } = kept();
    noteAsked("google");
    arrive("/sign-in", attempt);
    until(endOldChat());
    expect(attemptFor("alex@example.com")).toBe(attempt);
    sessionStorage.clear();
    expect(attemptFor("alex@example.com")).toBe(attempt);
  });

  it("is not known on a page that was loaded again", () => {
    keepChat(PLATE, PLATE);
    noteAsked("alex@example.com");
    forgetForTests();
    expect(attemptFor("alex@example.com")).toBeUndefined();
    expect(sessionStorage).toHaveLength(0);
  });
});
