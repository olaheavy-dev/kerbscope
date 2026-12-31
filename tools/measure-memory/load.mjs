// The visitors, for tools/measure-memory.sh. Each request comes from an internet address of its own, in the header
// that the server's proxy sets.
//   fill <cars>             check that many cars, each for the first time
//   count <from> <to> <cars>  one car check from each of these visitors, of a car that is already kept
//   crowd <seconds> <cars> <on|off>  new visitors, as fast as the servers answer. One in five asks the API itself
//                           for saved cars with a sign-in token, half of them signed with a wrong key. "on" says that
//                           the API checks tokens, so that a good one must work
import { createHash, createPrivateKey, generateKeyPairSync, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { Agent, request } from "node:http";

const AT_ONCE = 100;
const agent = new Agent({ keepAlive: true, maxSockets: AT_ONCE });
const answers = new Map();
let sent = 0;

const note = (kind) => answers.set(kind, (answers.get(kind) ?? 0) + 1);

function send(options, name, text) {
  return new Promise((resolve) => {
    // A server that stops gives no answer. The visitors wait a moment and go on, so that the script can report it.
    const failed = () => {
      note("no answer");
      setTimeout(resolve, 200);
    };
    request({ agent, ...options }, (response) => {
      note(`${name} ${response.statusCode}`);
      response.resume().on("end", resolve).on("error", failed);
    })
      .on("error", failed)
      .end(text);
  });
}

function post(path, visitor, body) {
  const text = JSON.stringify(body);
  const address = [10, (visitor >> 16) & 255, (visitor >> 8) & 255, visitor & 255].join(".");
  const headers = { "content-type": "application/json", "content-length": Buffer.byteLength(text), "x-forwarded-for": address };
  return send({ host: "kerbscope-web", port: 3000, path: `/api/v1/${path}`, method: "POST", headers }, path, text);
}

const goodKey = createPrivateKey(readFileSync(new URL("signer.key", import.meta.url)));
const wrongKey = generateKeyPairSync("ed25519").privateKey;

/** Asks for saved cars, with a token as Neon's page shows it. Every person is made up. */
function savedCars(visitor, isGood) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const origin = "https://auth.example.com";
  const person = `person-${visitor}`;
  const claims = { iat: now, name: "Made Up", email: `${person}@example.com`, sub: person, role: "authenticated", exp: now + 900, iss: origin, aud: origin };
  const text = `${part({ alg: "EdDSA", kid: "one" })}.${part(claims)}`;
  const token = `${text}.${sign(null, Buffer.from(text), isGood ? goodKey : wrongKey).toString("base64url")}`;
  const code = createHash("sha256").update(person).digest("hex");
  const headers = { authorization: `Bearer ${token}`, "x-kerbscope-visitor": code };
  return send({ host: "kerbscope-api", port: 8080, path: "/v1/cases/list", method: "GET", headers }, `saved cars, ${isGood ? "good" : "bad"} token`);
}

function plate(number) {
  const letter = (place) => String.fromCharCode(65 + (Math.floor(number / 26 ** place) % 26));
  return `AB08${letter(2)}${letter(1)}${letter(0)}`;
}

const checkCar = (visitor, car) => post("vehicles/audit", visitor, { registrationNumber: plate(car) });

/** Of ten, one checks a car, one asks about it, two ask for saved cars, and the others are refused for an empty question. */
function anyVisit(visitor, cars) {
  const car = Math.floor(Math.random() * cars);
  if (visitor % 10 === 0) return checkCar(visitor, car);
  if (visitor % 10 === 2 || visitor % 10 === 3) return savedCars(visitor, visitor % 10 === 2);
  const isQuestion = visitor % 10 === 1;
  return post("assistant/stream", visitor, {
    message: isQuestion ? "Check the MOT history and mileage" : " ",
    registrationNumber: plate(car),
    topic: "History",
  });
}

async function run(next) {
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let task = next(); task; task = next()) {
        sent++;
        await task();
      }
    }),
  );
}

const [phase, ...numbers] = process.argv.slice(2);
const [first, second, third] = numbers.map(Number);
const start = Date.now();
let number = 0;
if (phase === "fill") {
  await run(() => (number < first ? ((n) => () => checkCar(n, n))(number++) : undefined));
} else if (phase === "count") {
  number = first;
  await run(() => (number < second ? ((n) => () => checkCar(n, n % third))(number++) : undefined));
} else if (phase === "crowd") {
  number = 1_000_000;
  await run(() => (Date.now() - start < first * 1000 ? ((n) => () => anyVisit(n, second))(number++) : undefined));
} else {
  throw new Error(`Unknown phase: ${phase}`);
}

const seconds = (Date.now() - start) / 1000;
const kinds = [...answers].map(([kind, count]) => `${count} x ${kind}`).join(", ");
console.log(`${phase}: ${sent} new visitors in ${seconds.toFixed(0)} s, ${Math.round(sent / seconds)} a second (${kinds})`);
agent.destroy();
const isOn = process.argv[5] === "on";
const crowdKinds = ["assistant/stream 400", "saved cars, bad token 401", `saved cars, good token ${isOn ? 200 : 401}`];
const isExpected = (kind) => crowdKinds.includes(kind) || (kind.endsWith(" 200") && !kind.startsWith("saved cars"));
if ([...answers.keys()].some((kind) => !isExpected(kind))) {
  process.exit(1);
}
