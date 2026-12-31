import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { forgetForTests, keepChat } from "@/lib/saved/comeBack";

import { SignInForm } from "./SignInForm";
import { NOTICES } from "./signInWords";

const field = () => screen.getByLabelText<HTMLInputElement>("Email address");
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const fetched = vi.fn<typeof fetch>();
const reply = (body: object, status = 200) =>
  fetched.mockResolvedValueOnce(Response.json(body, { status }));

beforeEach(() => vi.stubGlobal("fetch", fetched));
afterEach(() => {
  fetched.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("sends the address and the page to return to, and says where the link went", async () => {
  render(<SignInForm to="/guides" />);
  reply({ state: "sent" });
  type("alex@example.com");
  press("Send sign-in link");
  const status = await screen.findByRole("status");
  expect(status).toHaveTextContent(
    "Check your emailWe sent a one-time sign-in link to alex@example.com.",
  );
  expect(status).toHaveFocus();
  const [path, options] = fetched.mock.calls[0]!;
  expect(path).toBe("/api/auth/email");
  expect(JSON.parse(options!.body as string)).toEqual({ email: "alex@example.com", to: "/guides" });

  // Back to the field, with the address still in it.
  press("Send a new link");
  expect(field()).toHaveFocus();
  expect(field()).toHaveValue("alex@example.com");
});

it("sends the attempt of the chat that waits, and none for a second person in the same tab", async () => {
  keepChat({ a: 1 }, {});
  const { attempt } = JSON.parse(sessionStorage.getItem("kerbscope-come-back")!);
  render(<SignInForm to="/" />);
  const send = async (address: string, name = "Send sign-in link") => {
    reply({ state: "sent" });
    type(address);
    press(name);
    await screen.findByRole("status");
    return JSON.parse(fetched.mock.calls.at(-1)![1]!.body as string).attempt;
  };
  expect(await send("alex@example.com")).toBe(attempt);
  press("Send a new link");
  expect(await send("alex@example.com")).toBe(attempt);
  press("Send a new link");
  expect(await send("sam@example.com")).toBeUndefined();
  expect(sessionStorage).toHaveLength(0);
  forgetForTests();
});

it("asks for a real address without a call, beside the field", () => {
  render(<SignInForm to="/" />);
  type("alex@");
  press("Send sign-in link");
  expect(fetched).not.toHaveBeenCalled();
  expect(field()).toHaveFocus();
  expect(field()).toBeInvalid();
  expect(field()).toHaveAccessibleDescription(/Enter a valid email address.*Check for a missing @/);
});

it.each(["limit-hour", "limit-day", "limit-month", "limit-tries", "unavailable"] as const)(
  "shows %s",
  async (state) => {
    render(<SignInForm to="/" />);
    reply({ state }, 429);
    type("alex@example.com");
    press("Send sign-in link");
    expect(await screen.findByText(NOTICES[state].title)).toBeVisible();
    // Read out, and the next Tab goes on from here.
    const message = screen.getByRole("group", { name: NOTICES[state].title });
    expect(message).toHaveFocus();
    expect(message).toHaveAccessibleDescription(NOTICES[state].line);
    expect(field()).toHaveValue("alex@example.com");
    expect(screen.getByRole("button", { name: "Send sign-in link" })).toBeEnabled();
  },
);

it.each([
  [false, "You are offline"],
  [true, "Sign-in is not available right now"],
])("says so when no answer comes, with the browser online: %s", async (onLine, title) => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(onLine);
  fetched.mockRejectedValue(new TypeError("failed"));
  render(<SignInForm to="/" />);
  type("alex@example.com");
  press("Send sign-in link");
  expect(await screen.findByText(title)).toBeVisible();
  press("Continue with Google");
  await waitFor(() => expect(fetched).toHaveBeenCalledTimes(2));
  expect(await screen.findByText(title)).toBeVisible();
});

it("says so when Google was tried too often", async () => {
  render(<SignInForm to="/" />);
  reply({ state: "limit-tries" }, 429);
  press("Continue with Google");
  expect(await screen.findByRole("group", { name: NOTICES["limit-tries"].title })).toHaveFocus();
});

it("lets nobody press twice while it waits, and is ready again after Back from Google", async () => {
  fetched.mockReturnValue(new Promise(() => {}));
  render(<SignInForm to="/" />);
  press("Continue with Google");
  expect(screen.getByRole("button", { name: "Opening Google..." })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Send sign-in link" })).toBeDisabled();
  act(() => {
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
  });
  expect(screen.getByRole("button", { name: "Continue with Google" })).toBeEnabled();
});

it("says why a person came back, and offers a new link when the old one is no use", () => {
  const { unmount } = render(<SignInForm to="/" arrivedWith="expired" />);
  expect(screen.getByRole("group", { name: NOTICES.expired.title })).toHaveFocus();
  expect(screen.getByRole("button", { name: "Send a new link" })).toBeVisible();
  unmount();
  render(<SignInForm to="/" arrivedWith="google-cancelled" />);
  expect(screen.getByRole("group", { name: NOTICES["google-cancelled"].title })).toHaveFocus();
  expect(screen.getByRole("button", { name: "Send sign-in link" })).toBeVisible();
});

it("has no name on the field, so no browser can put the address in the page's address", () => {
  render(<SignInForm to="/" />);
  expect(field()).not.toHaveAttribute("name");
});
