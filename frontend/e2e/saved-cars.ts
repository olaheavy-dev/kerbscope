import type { IncomingMessage } from "node:http";

import { listen, send, startWeb } from "../own-servers";
import { car as audit } from "../src/lib/reportCard/testing/cars";
import { startNeon } from "../stand-in-neon";

// The site with sign-in on, before a stand-in for our API that keeps saved cars in memory (#586). The journeys use the
// real API. This one shows states that the real one reaches only with luck: a limit, a fault, a slow answer.

export const listed = (registrationNumber: string, more: object = {}) => ({
  registrationNumber,
  make: "FORD",
  model: "FIESTA",
  motExpiryDate: "2099-03-13",
  checkedOn: "2026-12-31",
  colour: "BLUE",
  bodyArchetype: "hatchback",
  shortAnswer: { code: "items", count: 2 },
  savedAnswers: 0,
  ...more,
});
export const FIESTA = listed("YP17KRI", { savedAnswers: 3 });
export const GOLF = listed("LD21VWI", {
  make: "VOLKSWAGEN",
  model: "GOLF",
  colour: "WHITE",
  shortAnswer: { code: "clear", count: null },
  checkedOn: "2026-12-29",
});
export const CLIO = listed("MK15CLI", {
  make: "RENAULT",
  model: "CLIO",
  colour: "RED",
  shortAnswer: { code: "mot", count: null },
  motExpiryDate: "2026-11-02",
  checkedOn: "2026-12-20",
  savedAnswers: 1,
});
/** A car of which only a conversation was saved. */
export const ONLY_ANSWERS = {
  ...listed("MK15CLI", { savedAnswers: 1 }),
  make: null,
  model: null,
  motExpiryDate: null,
  checkedOn: null,
  colour: null,
  bodyArchetype: null,
  shortAnswer: null,
};

export const answer = (conversationId: string | null, question: string, more: object = {}) => ({
  conversationId,
  question,
  answer:
    "Consumer Rights Act 2015 s.22: You can reject a faulty car from a dealer in the first 30 days.",
  agentName: "x",
  reasonCode: "x",
  status: "Completed",
  requiresHumanApproval: false,
  draftLetter: null,
  askedAt: "2026-12-30T14:05:00Z",
  ...more,
});
export const ANSWERS = [
  answer("a", "What should I check first?", {
    answer: "MOT test of 13 March 2026: Look at the front brake discs and the suspension arm.",
    askedAt: "2026-12-30T14:02:00Z",
  }),
  answer("a", "Can I take it back if a fault shows up?"),
  answer("b", "Does it have any safety recalls?", {
    reasonCode: "recall-card",
    askedAt: "2026-12-29T09:30:00Z",
  }),
];

export type Site = Awaited<ReturnType<typeof startSavedSite>>;

export async function startSavedSite() {
  const neon = await startNeon();
  let runs = 0;
  const state = {
    cars: [] as { registrationNumber: string }[],
    /** For two people: what each has, by email address. The others share `cars`. */
    carsOf: {} as Record<string, { registrationNumber: string }[]>,
    answers: ANSWERS as object[],
    general: 0,
    hasMore: false,
    /** A status and a body in place of the answer to a call, by its last part. */
    refuse: {} as Record<string, [number, object]>,
    /** Calls wait for this. */
    until: Promise.resolve() as Promise<unknown>,
    calls: [] as { path: string; body: Record<string, unknown>; token?: string }[],
  };

  function reply(path: string, body: Record<string, unknown>, who = ""): [number, object?] {
    const refused = state.refuse[path];
    if (refused) return refused;
    switch (path) {
      case "sample-cars":
        return [200, { plates: [] }];
      case "audit":
        return [200, audit()];
      case "stream":
        runs++;
        return [
          200,
          {
            runId: `run-${runs}`,
            handoff: { fromAgent: "x", toAgent: "x", toAgentId: "", intent: "", reasonCode: "" },
            status: "Completed",
            summary: "A trader must sell a car that is of satisfactory quality.",
            effectiveTools: [],
            toolReceipts: [],
            citations: [],
            requiresHumanApproval: false,
            approvalNote: null,
            events: [],
            draftLetter: null,
            saveSeal: { runId: `run-${runs}`, registrationNumber: "YP17KRI", seal: "made-up" },
          },
        ];
      case "save-car":
        state.cars = [FIESTA, ...state.cars.filter((each) => each !== FIESTA)];
        return [200, { keptEarlier: false }];
      case "list":
        return [
          200,
          {
            cars: state.carsOf[who] ?? state.cars,
            answersWithNoCar: state.general,
            hasMore: state.hasMore,
          },
        ];
      case "open-car":
        return [200, { car: FIESTA, answers: state.answers, hasMore: false }];
      case "no-car":
        return [200, { answers: state.answers, hasMore: false }];
      case "delete-car":
        state.cars = state.cars.filter(
          (each) => each.registrationNumber !== body.registrationNumber,
        );
        return [204];
      case "delete-conversation":
        state.answers = state.answers.filter(
          (each) => (each as { conversationId: string }).conversationId !== body.conversationId,
        );
        return [204];
      case "save-conversation":
        return [204];
      default:
        return [404, {}];
    }
  }

  const api = await listen((request, response) => {
    void bodyOf(request).then(async (text) => {
      const path = new URL(request.url!, "http://api").pathname.split("/").at(-1)!;
      const body = text.startsWith("{") ? JSON.parse(text) : {};
      state.calls.push({ path, body, token: request.headers.authorization });
      await state.until;
      const [status, json] = reply(path, body, whoIs(request.headers.authorization));
      response.writeHead(status, { "content-type": "application/json" });
      response.end(json && JSON.stringify(json));
    });
  });
  /** Everything that the web server sent to its stand-in for Grafana. */
  let traces = "";
  const collector = await listen((request, response) => {
    request.on("data", (part: Buffer) => (traces += part.toString("latin1")));
    request.on("end", () => response.writeHead(200).end());
  });
  const web = await startWeb((origin) => ({
    API_BASE_URL: `http://127.0.0.1:${api.port}`,
    SIGN_IN: "on",
    SITE_ORIGIN: origin,
    NEON_AUTH_BASE_URL: neon.url,
    NEON_AUTH_COOKIE_SECRET: "only-for-these-tests-0123456789abcdef",
    OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${collector.port}`,
    OTEL_BSP_SCHEDULE_DELAY: "100",
  }));
  for (let tries = 0; (await send(web.port, "/sign-in").catch(() => 0)) !== 200; tries++) {
    if (tries > 100) throw new Error(web.output());
    await new Promise((done) => setTimeout(done, 100));
  }
  return {
    origin: `http://127.0.0.1:${web.port}`,
    neon,
    state,
    callsTo: (path: string) => state.calls.filter((call) => call.path === path),
    traces: () => traces,
    /** Everything that was printed or traced. */
    stop() {
      const printed = web.output();
      web.stop();
      neon.stop();
      for (const { server } of [api, collector]) {
        server.closeAllConnections();
        server.close();
      }
      return printed + traces;
    },
  };
}

/** The email address in a token of the stand-in for Neon. */
export const whoIs = (token?: string): string =>
  token ? JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString()).email : "";

async function bodyOf(request: IncomingMessage) {
  let text = "";
  for await (const part of request) text += String(part);
  return text;
}
