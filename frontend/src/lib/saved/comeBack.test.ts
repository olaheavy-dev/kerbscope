import { askForChat, forgetChat, keepChat, offerChat, takeChat } from "./comeBack";

const KEY = "kerbscope-come-back";
const settle = () => new Promise((done) => setTimeout(done, 20));
const stops: (() => void)[] = [];
const until = <T>(stop: T & (() => void)) => (stops.push(stop), stop);

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

it("gives the chat back once, and nothing of it stays", () => {
  keepChat({ plate: "YP17 KRI" }, { plate: "" });
  expect(takeChat()).toEqual({ plate: "YP17 KRI" });
  expect(sessionStorage).toHaveLength(0);
  expect(takeChat()).toBeNull();
});

it("does not count after 30 minutes, from another version, or when it is no chat", () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  keepChat({ a: 1 }, { a: 0 });
  vi.advanceTimersByTime(30 * 60_000);
  expect(takeChat()).toBeNull();
  for (const text of ["no json", "null", "{}", '{"version":0,"at":0,"chat":{}}']) {
    sessionStorage.setItem(KEY, text);
    expect(takeChat(), text).toBeNull();
    expect(sessionStorage).toHaveLength(0);
  }
});

it("keeps the smaller one when there is no room, and nothing when storage is refused", () => {
  const set = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (value.length > 100) throw new DOMException("full", "QuotaExceededError");
    set.call(this, key, value);
  });
  keepChat("x".repeat(200), "small");
  expect(takeChat()).toBe("small");
  keepChat("x".repeat(200), "y".repeat(200));
  expect(takeChat()).toBeNull();
});

it("goes from the tab that waits to the new one, once", async () => {
  keepChat({ plate: "YP17 KRI" }, { plate: "" });
  until(offerChat());
  const first = vi.fn();
  until(askForChat(first));
  await settle();
  expect(first).toHaveBeenCalledExactlyOnceWith({ plate: "YP17 KRI" });
  expect(sessionStorage).toHaveLength(0);
  const second = vi.fn();
  until(askForChat(second));
  await settle();
  expect(second).not.toHaveBeenCalled();
});

it("offers nothing without a chat, and stops when it is told to", async () => {
  until(offerChat());
  keepChat("later", "");
  const use = vi.fn();
  askForChat(use)();
  until(askForChat(use));
  await settle();
  expect(use).not.toHaveBeenCalled();
  forgetChat();
  expect(sessionStorage).toHaveLength(0);
});
