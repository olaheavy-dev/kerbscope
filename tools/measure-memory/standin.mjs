// Stands in for DVLA, DVSA, DVSA's recall file, Langfuse and Neon's list of keys, for tools/measure-memory.sh. Every car is made up.
import { createPublicKey } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createSecureServer } from "node:https";

const TESTS = Number(process.env.MEASURE_TESTS);
const FAULTS = Number(process.env.MEASURE_FAULTS);
const MODELS = ["FIESTA", "FOCUS", "KUGA", "PUMA"];

function car(plate) {
  return {
    registrationNumber: plate,
    make: "FORD",
    colour: "BLUE",
    fuelType: "PETROL",
    yearOfManufacture: 2008,
    monthOfFirstRegistration: "2008-06",
    engineCapacity: 1388,
    co2Emissions: 133,
    euroStatus: "EURO 4",
    motStatus: "Valid",
    motExpiryDate: "2027-06-30",
    taxStatus: "Taxed",
    taxDueDate: "2027-05-01",
    dateOfLastV5CIssued: "2020-01-15",
    wheelplan: "2 AXLE RIGID BODY",
  };
}

/** Every fault has words of its own, as nothing here may be kept only once. About 90 letters each. */
function history(plate) {
  const motTests = Array.from({ length: TESTS }, (_, test) => ({
    completedDate: `${2026 - test}-06-1${test % 10}T09:30:00.000Z`,
    testResult: "PASSED",
    expiryDate: `${2027 - test}-06-30`,
    odometerValue: String(150_000 - test * 8_000),
    odometerUnit: "MI",
    odometerResultType: "READ",
    motTestNumber: String(100_000_000_000 + Math.floor(Math.random() * 9e11)),
    defects: Array.from({ length: FAULTS }, (_, fault) => ({
      text: `Nearside Front Tyre worn close to legal limit, seen at ${plate} ${test} ${fault} (5.2.3 (e))`.padEnd(90, "."),
      type: "ADVISORY",
      dangerous: false,
    })),
  }));
  return {
    registration: plate,
    make: "FORD",
    model: MODELS[plate.charCodeAt(6) % MODELS.length],
    firstUsedDate: "2008-06-10",
    fuelType: "Petrol",
    primaryColour: "Blue",
    hasOutstandingRecall: "No",
    motTests,
  };
}

/**
 * As large as DVSA's file in December 2026: about 8 MB, with 15,000 lines that we keep. 200 makes share the
 * lines, so each of our four models has about 19 recalls, and a car's answer has a likely size.
 */
function recallFile() {
  const lines = [
    "Launch Date,Recalls Number,Make,Recalls Model Information,Concern,Defect,Remedy,Vehicle Numbers,Manufacturer Ref,Model,VIN Start,Vin End,Build Start,Build End",
  ];
  for (let line = 0; line < 15_000; line++) lines.push(recallLine(line));
  return Buffer.from(lines.join("\r\n"));
}

function recallLine(line) {
  const words = (kind, length) => `${kind} of recall ${line} `.padEnd(length, "made up words ");
  const [make, model] = [line % 200 === 0 ? "FORD" : `MAKE${line % 200}`, MODELS[Math.floor(line / 200) % 4]];
  return `13/09/2024,R/2024/${line},${make},${model},${words("Concern", 80)},${words("Defect", 220)},${words("Remedy", 130)},896,24C24,${model},,,09/12/2007,08/05/2009`;
}

async function answer(request, response) {
  let body = "";
  for await (const part of request) body += part;
  const send = (value) => {
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify(value));
  };
  if (request.url === "/token") return send({ access_token: "made-up", expires_in: 3600, token_type: "Bearer" });
  if (request.url === "/vehicle-enquiry/v1/vehicles") return send(car(JSON.parse(body).registrationNumber));
  const plate = request.url.match(/^\/v1\/trade\/vehicles\/registration\/(\w+)$/)?.[1];
  if (plate) return send(history(plate));
  response.writeHead(404).end();
}

let isSent = false;

/** The recall file, Neon's list of keys, or Langfuse taking records. It says once that records arrive, and the script looks for that. */
function secure(request, response) {
  if (request.url === "/neondb/auth/.well-known/jwks.json") return response.end(keyList);
  if (request.url !== "/api/public/otel/v1/traces") {
    // One line more each time, so that the API has a new file to read.
    recalls = Buffer.concat([recalls, Buffer.from(`\r\n${recallLine(count++)}`)]);
    return response.end(recalls);
  }
  request.resume();
  request.on("end", () => {
    if (!isSent) console.log("records of AI calls received");
    isSent = true;
    response.end();
  });
}

let count = 15_000;
let recalls = recallFile();
const files = new URL(".", import.meta.url).pathname;
const { x } = createPublicKey(readFileSync(`${files}/signer.key`)).export({ format: "jwk" });
const keyList = JSON.stringify({ keys: [{ kty: "OKP", crv: "Ed25519", alg: "EdDSA", kid: "one", x }] });
console.log(`recall file: ${(recalls.length / 1e6).toFixed(1)} MB`);
createSecureServer(
  { key: readFileSync(`${files}/standin.key`), cert: readFileSync(`${files}/standin.crt`) },
  secure,
).listen(443, () => createServer(answer).listen(8080));
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => process.exit(0));
