// @vitest-environment node
import { emailAddress } from "./emailAddress";
import { countEmail, forgetForTests } from "./emailLimits";

const LIMITS = { addressHour: 3, visitorHour: 10, visitorDay: 20, day: 100, month: 2_900 };
const START = 1_800_000_000_000;
const HOUR = 3_600_000;
const ask = (address: string, visitor: string, at = START) =>
  countEmail(address, visitor, LIMITS, at);
const limitOf = (answer: ReturnType<typeof countEmail>) =>
  "limit" in answer ? answer.limit : "sent";

beforeEach(forgetForTests);
afterEach(() => void vi.unstubAllEnvs());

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

  it("sends 20 a day for one visitor, however slowly they ask", () => {
    for (let at = 0; at < 20; at++)
      expect(limitOf(ask(`person${at}@example.com`, "a", START + at * HOUR))).toBe("sent");
    expect(limitOf(ask("another@example.com", "a", START + 20 * HOUR))).toBe("limit-day");
    expect(limitOf(ask("another@example.com", "b", START + 20 * HOUR))).toBe("sent");
  });

  it("counts an address that Neon refuses for the visitor, and not for the address or the day", () => {
    const limits = { ...LIMITS, day: 1 };
    for (let at = 0; at < 10; at++) {
      const answer = countEmail("alex@example.com", "a", limits, START);
      expect(limitOf(answer)).toBe("sent");
      if ("noEmail" in answer) answer.noEmail();
    }
    expect(limitOf(countEmail("alex@example.com", "a", limits, START))).toBe("limit-hour");
    expect(limitOf(countEmail("alex@example.com", "b", limits, START))).toBe("sent");
  });
});

describe("the limit on sign-in emails in a month", () => {
  const limits = { ...LIMITS, month: 3 };
  const DECEMBER = Date.UTC(2026, 11, 30);
  const JANUARY = Date.UTC(2027, 0, 1);
  let person = 0;
  /** Each email has a new address and a new visitor, so that no other limit is in the way. */
  const send = (at: number, most = limits) => {
    person += 1;
    return countEmail(`person${person}@example.com`, `visitor${person}`, most, at);
  };

  it("sends 2,900 in a calendar month, and refuses the next one", () => {
    const start = Date.UTC(2026, 11, 1);
    for (let at = 0; at < 2_900; at++)
      expect(limitOf(send(start + Math.floor(at / 100) * 24 * HOUR, LIMITS))).toBe("sent");
    // 29 days of 100 emails: only the limit of the month can refuse on the thirtieth.
    expect(limitOf(send(start + 29 * 24 * HOUR, LIMITS))).toBe("limit-month");
    expect(limitOf(send(JANUARY - 1, LIMITS))).toBe("limit-month");
    expect(limitOf(send(JANUARY, LIMITS))).toBe("sent");
  });

  // One place where January begins before it does in UTC, and one where it begins after.
  it.each([
    ["Pacific/Auckland", JANUARY - HOUR, 0],
    ["America/Los_Angeles", JANUARY, 11],
  ])("starts at zero with the month in UTC, on a server in %s", (zone, moment, localMonth) => {
    vi.stubEnv("TZ", zone);
    // The clock here really is another one, or this test would prove nothing.
    expect(new Date(moment).getMonth()).toBe(localMonth);
    for (let at = 0; at < 3; at++) expect(limitOf(send(DECEMBER))).toBe("sent");
    expect(limitOf(send(JANUARY - 1))).toBe("limit-month");
    for (let at = 0; at < 3; at++) expect(limitOf(send(JANUARY))).toBe("sent");
    expect(limitOf(send(JANUARY))).toBe("limit-month");
  });

  it("does not take the same month of another year for this one", () => {
    for (let at = 0; at < 3; at++) send(DECEMBER);
    expect(limitOf(send(Date.UTC(2027, 11, 30)))).toBe("sent");
  });

  it("keeps the limit of 24 hours over the change of the month", () => {
    const most = { ...limits, day: 2 };
    for (let at = 0; at < 2; at++) expect(limitOf(send(JANUARY - HOUR, most))).toBe("sent");
    expect(limitOf(send(JANUARY + HOUR, most))).toBe("limit-day");
    expect(limitOf(send(JANUARY + 23 * HOUR, most))).toBe("sent");
  });

  it("does not count an email that another limit stopped, or that never went out", () => {
    for (let at = 0; at < 5; at++) {
      const answer = send(DECEMBER);
      expect(limitOf(answer)).toBe("sent");
      if ("noEmail" in answer) answer.noEmail();
    }
    const one = { ...limits, addressHour: 1 };
    expect(limitOf(countEmail("alex@example.com", "a", one, DECEMBER))).toBe("sent");
    for (let at = 0; at < 5; at++)
      expect(limitOf(countEmail("alex@example.com", "a", one, DECEMBER))).toBe("limit-hour");
    for (let at = 0; at < 2; at++) expect(limitOf(send(DECEMBER))).toBe("sent");
    expect(limitOf(send(DECEMBER))).toBe("limit-month");
  });

  it("gives back an email that was never asked for, for every limit", () => {
    for (const name of ["addressHour", "visitorHour", "visitorDay", "day", "month"] as const) {
      forgetForTests();
      const one = { ...limits, [name]: 1 };
      const again = () => countEmail("alex@example.com", "a", one, DECEMBER);
      const answer = again();
      expect(limitOf(again()), name).not.toBe("sent");
      if ("giveBack" in answer) answer.giveBack();
      expect(limitOf(again()), name).toBe("sent");
      expect(limitOf(again()), name).not.toBe("sent");
    }
  });

  it("takes a refused address off the month that it was counted in", () => {
    const last = send(JANUARY - 1);
    for (let at = 0; at < 3; at++) send(JANUARY);
    if ("noEmail" in last) last.noEmail();
    expect(limitOf(send(JANUARY))).toBe("limit-month");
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
