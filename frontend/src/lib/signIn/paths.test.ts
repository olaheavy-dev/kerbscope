// @vitest-environment node
import { PAGES } from "@/lib/pages";

import { returnPath, returnState } from "./paths";

describe("the page to return to", () => {
  it("is any page of ours, but not the sign-in page or the chat's own address", () => {
    for (const page of PAGES)
      expect(returnPath(page)).toBe(["/sign-in", "/chat"].includes(page) ? "/" : page);
  });

  it.each([
    "https://evil.example",
    "https://evil.example/guides",
    "//evil.example",
    "//evil.example/guides",
    "///evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "\\/evil.example",
    "/%2F/evil.example",
    "/%2fevil.example",
    "%2F%2Fevil.example",
    "/%5Cevil.example",
    "/guides/..//evil.example",
    "/guides/../..",
    "/guides%00",
    "/guides\n",
    "\t//evil.example",
    " /guides",
    "/guides ",
    "/\t/evil.example",
    "/guides@evil.example",
    "@evil.example",
    "/guides?next=//evil.example",
    "/guides#//evil.example",
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "/javascript:alert(1)",
    "data:text/html,x",
    "http:guides",
    "https:/evil.example",
    "guides",
    "/GUIDES",
    "/guides/",
    "/api/auth/sign-out",
    "/sign-in/finish",
    "/cases/YP17KRI",
    "",
    undefined,
    null,
    ["/guides"],
    ["//evil.example", "/guides"],
    { toString: () => "/guides" },
    7,
  ])("is the home page for %j", (wanted) => {
    expect(returnPath(wanted)).toBe("/");
  });
});

it("takes only its own words as a state", () => {
  expect(returnState("expired")).toBe("expired");
  for (const word of ["sent", "<b>", "", undefined, ["expired"], "constructor"])
    expect(returnState(word)).toBeUndefined();
});
