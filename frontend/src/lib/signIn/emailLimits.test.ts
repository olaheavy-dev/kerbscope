// @vitest-environment node
import { emailAddress } from "./emailAddress";
import { countEmail, forgetForTests } from "./emailLimits";

const LIMITS = { addressHour: 3, visitorHour: 10, day: 100 };
const START = 1_800_000_000_000;
const HOUR = 3_600_000;
const ask = (address: string, visitor: string, at = START) =>
  countEmail(address, visitor, LIMITS, at);
const limitOf = (answer: ReturnType<typeof countEmail>) =>
  "limit" in answer ? answer.limit : "sent";

beforeEach(forgetForTests);

describe("the limits on sign-in emails", () => {
  it("sends 3 an hour to one address, whoever asks", () => {
    for (const visitor of ["a", "b", "c"])
      expect(limitOf(ask("alex@example.com", visitor))).toBe("sent");
    expect(limitOf(ask("alex@example.com", "d"))).toBe("limit-hour");
    expect(limitOf(ask("sam@example.com", "d"))).toBe("sent");
    expect(limitOf(ask("alex@example.com", "d", START + HOUR - 1))).toBe("limit-hour");
    expect(limitOf(ask("alex@example.com", "d", START + HOUR))).toBe("sent");
  });

  it("counts other ways to write one inbox as that inbox", () => {
    for (const address of ["Alex@Example.com", "alex+1@example.com", "alex+2@example.com"])
      expect(limitOf(ask(address, address))).toBe("sent");
    expect(limitOf(ask("alex@example.com", "d"))).toBe("limit-hour");
    for (const address of ["a.lex@gmail.com", "al.ex@googlemail.com", "alex@gmail.com"])
      expect(limitOf(ask(address, address))).toBe("sent");
    expect(limitOf(ask("a.l.e.x@gmail.com", "d"))).toBe("limit-hour");
  });

  it("sends 10 an hour for one visitor, whatever the address", () => {
    for (let at = 0; at < 10; at++)
      expect(limitOf(ask(`person${at}@example.com`, "a"))).toBe("sent");
    expect(limitOf(ask("another@example.com", "a"))).toBe("limit-hour");
    expect(limitOf(ask("another@example.com", "b"))).toBe("sent");
  });

  it("sends 100 a day in all, and starts again a day later", () => {
    for (let at = 0; at < 100; at++)
      expect(limitOf(ask(`person${at}@example.com`, `visitor${at}`))).toBe("sent");
    expect(limitOf(ask("another@example.com", "b"))).toBe("limit-day");
    expect(limitOf(ask("another@example.com", "b", START + 24 * HOUR))).toBe("sent");
  });

  it("puts visitors without an address of their own under one limit", () => {
    for (let at = 0; at < 10; at++)
      expect(limitOf(countEmail(`person${at}@example.com`, undefined, LIMITS, START))).toBe("sent");
    expect(limitOf(countEmail("another@example.com", undefined, LIMITS, START))).toBe("limit-hour");
  });

  it("does not count one that is taken back", () => {
    for (let at = 0; at < 5; at++) {
      const answer = ask("alex@example.com", "a");
      expect(limitOf(answer)).toBe("sent");
      if ("takeBack" in answer) answer.takeBack();
    }
  });
});

describe("an email address", () => {
  it.each([
    "alex@example.com",
    " alex@example.com ",
    "a.b+c@mail.example.co.uk",
    "o'neil@example.com",
  ])("can be %j", (typed) => expect(emailAddress(typed)).toBe(typed.trim()));

  it.each([
    "",
    "alex",
    "alex@",
    "@example.com",
    "alex@example",
    "alex@@example.com",
    "alex@example.com, sam@example.com",
    "alex@example.com\nbcc: sam@example.com",
    "Alex <alex@example.com>",
    "alex@exam ple.com",
    "alex@-example.com",
    `${"a".repeat(250)}@example.com`,
    undefined,
    null,
    ["alex@example.com"],
  ])("cannot be %j", (typed) => expect(emailAddress(typed)).toBeUndefined());
});
