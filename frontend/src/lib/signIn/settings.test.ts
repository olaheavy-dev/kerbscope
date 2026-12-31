// @vitest-environment node
import { checkSignInSettings, isSignInOn, signInSettings } from "./settings";

const GOOD = {
  SIGN_IN: "on",
  SITE_ORIGIN: "https://www.example.com",
  NEON_AUTH_BASE_URL: "https://auth.example.com/db/auth/",
  NEON_AUTH_COOKIE_SECRET: "x".repeat(32),
};

describe("the settings of signing in", () => {
  it.each([undefined, "", "off", "true", "1", "ON", " on"])("is off with %j", (value) => {
    expect(isSignInOn({ ...GOOD, SIGN_IN: value })).toBe(false);
  });

  it("asks for nothing while it is off", () => {
    expect(() => checkSignInSettings({})).not.toThrow();
  });

  it("starts with the owner's limits, and takes others", () => {
    expect(() => checkSignInSettings(GOOD)).not.toThrow();
    expect(signInSettings(GOOD)).toEqual({
      siteOrigin: "https://www.example.com",
      neonUrl: "https://auth.example.com/db/auth",
      cookieSecret: "x".repeat(32),
      limits: {
        addressHour: 3,
        visitorHour: 10,
        visitorDay: 20,
        day: 100,
        month: 2_900,
        callsHour: 60,
        tokensHour: 300,
      },
    });
    expect(signInSettings({ ...GOOD, SIGN_IN_EMAILS_PER_DAY: "50" }).limits.day).toBe(50);
    const other = { SIGN_IN_EMAILS_PER_MONTH: "9000", SIGN_IN_TOKENS_PER_VISITOR_HOUR: "7" };
    expect(signInSettings({ ...GOOD, ...other }).limits).toMatchObject({
      month: 9_000,
      tokensHour: 7,
    });
  });

  it.each([
    ["SITE_ORIGIN", undefined],
    ["SITE_ORIGIN", "http://www.example.com"],
    ["SITE_ORIGIN", "https://www.example.com/page"],
    ["SITE_ORIGIN", "www.example.com"],
    ["NEON_AUTH_BASE_URL", ""],
    ["NEON_AUTH_BASE_URL", "http://auth.example.com"],
    ["NEON_AUTH_BASE_URL", "https://a:b@auth.example.com"],
    ["NEON_AUTH_COOKIE_SECRET", "too-short-to-use"],
    ["SIGN_IN_EMAILS_PER_ADDRESS_HOUR", "0"],
    ["SIGN_IN_EMAILS_PER_VISITOR_HOUR", "-1"],
    ["SIGN_IN_EMAILS_PER_DAY", "many"],
    ["SIGN_IN_EMAILS_PER_MONTH", "2,900"],
    ["SIGN_IN_TOKENS_PER_VISITOR_HOUR", "0"],
  ])("stops the start for %s = %j, and does not say the value", (name, value) => {
    const start = () => checkSignInSettings({ ...GOOD, [name]: value });
    expect(start).toThrow(name);
    if (value) expect(start).not.toThrow(value);
  });
});
