import { render, screen } from "@testing-library/react";

import { HeaderAccount } from "./HeaderAccount";

const signedInEmail = vi.hoisted(() => vi.fn<() => Promise<string | undefined>>());
const loaded = vi.hoisted(() => vi.fn());
vi.mock("@/lib/signIn/neon", () => {
  loaded();
  return { signedInEmail, accountCode: async () => (await signedInEmail()) && "a" };
});
vi.mock("next/server", () => ({ connection: async () => {} }));
let pathname = "/with-account/guides";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

/** The part inside <Suspense>, as the server draws it. */
async function draw() {
  const { type } = HeaderAccount().props.children;
  return render(await type());
}

afterEach(() => vi.unstubAllEnvs());

it("is nothing while sign-in is off, and does not load Neon's package", async () => {
  const { container } = await draw();
  expect(container).toBeEmptyDOMElement();
  expect(loaded).not.toHaveBeenCalled();
});

it("is a link that comes back to this page, or the account", async () => {
  vi.stubEnv("SIGN_IN", "on");
  const { unmount } = await draw();
  expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    "/sign-in?to=%2Fguides",
  );
  unmount();
  pathname = "/sign-in";
  const second = await draw();
  expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("aria-current", "page");
  second.unmount();
  signedInEmail.mockResolvedValue("alex@example.com");
  await draw();
  expect(screen.getByRole("button", { name: "Account, alex@example.com" })).toBeVisible();
  expect(screen.getByRole("button", { name: "My cars" })).toBeVisible();
});
