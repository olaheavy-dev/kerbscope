// The settings of signing in (#567). It is off until SIGN_IN is "on". They are read on each request, so one build
// serves every environment, and instrumentation.ts checks them once, when the server starts.

type Env = Record<string, string | undefined>;

export const isSignInOn = (env: Env = process.env) => env.SIGN_IN === "on";

/** The owner's figures of 30 and 31 December 2026 (docs/superpowers/plans/2026-12-30-accounts.md, choices 8, 15 and 19). */
const LIMITS = {
  SIGN_IN_EMAILS_PER_ADDRESS_HOUR: 3,
  SIGN_IN_EMAILS_PER_VISITOR_HOUR: 10,
  // The email account sends other mail too, and its free plan ends at 100 a day and 3,000 a month.
  SIGN_IN_EMAILS_PER_DAY: 80,
  SIGN_IN_EMAILS_PER_MONTH: 2_400,
  SIGN_IN_EMAILS_PER_VISITOR_DAY: 20,
  // Calls to Neon, except for a new token. Those keep people signed in, and have a limit of their own.
  SIGN_IN_CALLS_PER_VISITOR_HOUR: 60,
  SIGN_IN_TOKENS_PER_VISITOR_HOUR: 300,
} as const;

export type SignInSettings = {
  /** This website as a browser sees it, such as https://www.example.com. */
  siteOrigin: string;
  neonUrl: string;
  cookieSecret: string;
  limits: {
    addressHour: number;
    visitorHour: number;
    visitorDay: number;
    day: number;
    month: number;
    callsHour: number;
    tokensHour: number;
  };
};

const LEAST_SECRET = 32;
const LOOPBACK = ["127.0.0.1", "localhost"];

/** An address with https. Our own tests use this computer, without it. */
function webAddress(value: string | undefined): URL | undefined {
  if (!value || !URL.canParse(value)) return;
  const url = new URL(value);
  const isSafe =
    url.protocol === "https:" || (url.protocol === "http:" && LOOPBACK.includes(url.hostname));
  return isSafe && !url.username && !url.password && !url.search && !url.hash ? url : undefined;
}

function read(env: Env): { settings: SignInSettings; wrong: string[] } {
  const wrong: string[] = [];
  const site = webAddress(env.SITE_ORIGIN);
  if (!site || site.pathname !== "/") wrong.push("SITE_ORIGIN");
  const neon = webAddress(env.NEON_AUTH_BASE_URL);
  if (!neon) wrong.push("NEON_AUTH_BASE_URL");
  const cookieSecret = env.NEON_AUTH_COOKIE_SECRET ?? "";
  if (cookieSecret.length < LEAST_SECRET) wrong.push("NEON_AUTH_COOKIE_SECRET");
  const limit = (name: keyof typeof LIMITS) => {
    const value = env[name];
    if (!value) return LIMITS[name];
    if (!/^[1-9]\d{0,5}$/.test(value)) wrong.push(name);
    return Number(value);
  };
  return {
    settings: {
      siteOrigin: site?.origin ?? "",
      neonUrl: neon?.href.replace(/\/+$/, "") ?? "",
      cookieSecret,
      limits: {
        addressHour: limit("SIGN_IN_EMAILS_PER_ADDRESS_HOUR"),
        visitorHour: limit("SIGN_IN_EMAILS_PER_VISITOR_HOUR"),
        visitorDay: limit("SIGN_IN_EMAILS_PER_VISITOR_DAY"),
        day: limit("SIGN_IN_EMAILS_PER_DAY"),
        month: limit("SIGN_IN_EMAILS_PER_MONTH"),
        callsHour: limit("SIGN_IN_CALLS_PER_VISITOR_HOUR"),
        tokensHour: limit("SIGN_IN_TOKENS_PER_VISITOR_HOUR"),
      },
    },
    wrong,
  };
}

export const signInSettings = (env: Env = process.env): SignInSettings => read(env).settings;

/** Stops the start when sign-in is on and a setting is missing or wrong. It names the setting, never its value. */
export function checkSignInSettings(env: Env) {
  if (!isSignInOn(env)) return;
  const { wrong } = read(env);
  if (wrong.length > 0)
    throw new Error(`Sign-in is on, but these settings are missing or wrong: ${wrong.join(", ")}.`);
}
