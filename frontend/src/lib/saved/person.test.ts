import { listCars, saveCar } from "./calls";
import {
  accountHeaders,
  forgetForTests,
  onOtherAccount,
  place,
  showAccount,
  tellSignedOut,
  watchAccount,
} from "./person";

// One browser, two people (#586): what a page does when it is not its own person who is signed in now.
vi.mock("@/lib/api/browser", () => import("@/lib/api/browserForTests"));

const settle = () => new Promise((done) => setTimeout(done, 20));
const load = vi.spyOn(place, "load");
const draw = vi.fn();
const fetched = vi.fn<typeof fetch>();
const isHidden = () => document.documentElement.style.visibility === "hidden";
let stop: () => void;

function openPage(account: string | null) {
  stop?.();
  forgetForTests();
  showAccount(account);
  stop = watchAccount(draw);
}
const now = (account: string | null) =>
  fetched.mockImplementation(async () => Response.json({ account }));
const show = (persisted: boolean) =>
  window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted }));

beforeEach(() => {
  load.mockReset().mockImplementation(() => {});
  draw.mockReset();
  fetched.mockReset();
  vi.stubGlobal("fetch", fetched);
});
afterEach(() => {
  stop?.();
  forgetForTests();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

it("sends the account of the page with each call, also after its person signed out", async () => {
  openPage("a");
  showAccount(null);
  fetched.mockImplementation(async () => new Response(null, { status: 401 }));
  await listCars();
  expect(new Headers(fetched.mock.calls[0]![1]!.headers).get("x-kerbscope-account")).toBe("a");
  openPage(null);
  expect(accountHeaders().headers).toEqual({ "x-kerbscope-account": "" });
});

it("clears the page and loads it again, once, when our server says that it is somebody else", async () => {
  openPage("a");
  fetched.mockImplementation(async () => Response.json({}, { status: 412 }));
  expect((await saveCar("YP17KRI")).kind).toBe("refused");
  onOtherAccount();
  expect(isHidden()).toBe(true);
  expect(load).toHaveBeenCalledTimes(1);
});

it("only draws the header again on a page from before anybody signed in", async () => {
  openPage(null);
  fetched.mockImplementation(async () => Response.json({}, { status: 412 }));
  expect(await saveCar("YP17KRI")).toMatchObject({
    words: expect.stringMatching(/^This browser is signed in to an account now\./),
  });
  expect(draw).toHaveBeenCalledTimes(1);
  expect(load).not.toHaveBeenCalled();
  showAccount("b");
  expect(isHidden()).toBe(false);
});

it("starts again when the header is drawn for somebody else", () => {
  openPage("a");
  showAccount("a");
  expect(load).not.toHaveBeenCalled();
  showAccount("b");
  expect(isHidden()).toBe(true);
  expect(load).toHaveBeenCalledTimes(1);
});

describe("when the person comes back to the tab", () => {
  it.each([
    ["the same person", "a", 0, 0],
    ["nobody", null, 1, 0],
    ["somebody else", "b", 0, 1],
  ])("looks who is signed in: %s", async (_, account, draws, loads) => {
    openPage("a");
    now(account);
    window.dispatchEvent(new Event("focus"));
    await settle();
    expect(draw).toHaveBeenCalledTimes(draws);
    expect(load).toHaveBeenCalledTimes(loads);
  });

  it("asks nothing for a page without an account, and changes nothing without a connection", async () => {
    openPage(null);
    window.dispatchEvent(new Event("focus"));
    expect(fetched).not.toHaveBeenCalled();
    stop();
    openPage("a");
    fetched.mockRejectedValue(new TypeError("offline"));
    window.dispatchEvent(new Event("focus"));
    await settle();
    expect(load).not.toHaveBeenCalled();
    expect(isHidden()).toBe(false);
  });
});

describe("when Back shows a page as it was left", () => {
  it.each([
    ["the same person", "a", false],
    ["nobody", null, true],
    ["somebody else", "b", true],
  ])("shows nothing until it knows who is signed in: %s", async (_, account, isNew) => {
    openPage("a");
    now(account);
    show(true);
    expect(isHidden()).toBe(true);
    await settle();
    expect(isHidden()).toBe(isNew);
    expect(load).toHaveBeenCalledTimes(isNew ? 1 : 0);
  });

  it("starts again on a page from before the sign-in, once somebody signed out in this tab", () => {
    openPage(null);
    show(true);
    expect(load).not.toHaveBeenCalled();
    tellSignedOut();
    show(false);
    expect(load).not.toHaveBeenCalled();
    show(true);
    expect(load).toHaveBeenCalledTimes(1);
    expect(fetched).not.toHaveBeenCalled();
  });
});

it("clears the other tabs of the person who signs out, and no page without an account", async () => {
  // What another tab says.
  const heard: unknown[] = [];
  const line = new BroadcastChannel("kerbscope-account");
  line.onmessage = ({ data }) => heard.push(data);
  openPage("a");
  tellSignedOut();
  await settle();
  line.close();
  // The page that signs out goes home itself, so it does not load twice.
  expect(load).not.toHaveBeenCalled();
  for (const [account, loads] of [
    [null, 0],
    ["a", 1],
  ] as const) {
    openPage(account);
    const other = new BroadcastChannel("kerbscope-account");
    heard.forEach((word) => other.postMessage(word));
    await settle();
    other.close();
    expect(load, String(account)).toHaveBeenCalledTimes(loads);
  }
});
