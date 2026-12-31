import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ChatPage } from "@/components/chat/ChatPage";

vi.mock("@/lib/api/browser", () => import("@/lib/api/browserForTests"));

const asked: string[] = [];
const sent: string[] = [];
beforeEach(() => {
  asked.length = sent.length = 0;
  vi.stubGlobal("fetch", async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    asked.push(url);
    if (url.includes("/assistant/")) sent.push(String(init?.body));
    if (url.endsWith("/sample-cars")) return Response.json({ plates: [] });
    if (url.endsWith("/audit"))
      return Response.json({
        vehicle: {
          registrationNumber: "YP17 KRI",
          make: "FORD",
          model: "FIESTA",
          yearOfManufacture: 2017,
          fuelType: "PETROL",
          taxStatus: "Taxed",
          motStatus: "Valid",
          bodyArchetype: "hatchback",
        },
        motHistory: [],
        motHistoryRead: true,
        verification: {
          averageAnnualMiles: 6000,
          ulezStatus: "Compliant",
          clockingDetected: false,
          clockingFlags: [],
        },
        provenance: { vehicleSource: "mock", motSource: "mock" },
      });
    return new Response("{}", { status: 503 });
  });
});
afterEach(() => vi.unstubAllGlobals());

const box = () => screen.getByRole("textbox", { name: /number plate$/ });
async function say(text: string) {
  fireEvent.change(box(), { target: { value: text } });
  fireEvent.submit(box().closest("form")!);
  await act(async () => {});
}
const paid = () => asked.filter((url) => url.includes("/assistant/"));

it("opens the finance check for a finance question, with no AI and no number plate", async () => {
  render(<ChatPage />);
  await say("Can you check this finance offer?");
  expect(screen.getByRole("article", { name: "Finance check" })).toBeInTheDocument();
  expect(
    screen.getByText("Finance check card is ready, above the question box."),
  ).toBeInTheDocument();
  await say("Is this finance deal fair?");
  expect(screen.getByRole("article", { name: "Finance check 2" })).toBeInTheDocument();
  expect(paid()).toEqual([]);
});

it("opens it from the button after Garage quote, with and without a car", async () => {
  render(<ChatPage />);
  const button = () => screen.getByRole("button", { name: "Finance offer" });
  expect(button().previousElementSibling).toHaveAccessibleName("Garage quote");
  fireEvent.click(button());
  expect(screen.getByRole("article", { name: "Finance check" })).toBeInTheDocument();
  expect(screen.getByText("Can you check this finance offer?")).toBeInTheDocument();
  await say("YP17 KRI");
  await screen.findByRole("article", { name: /^Result for/ });
  fireEvent.click(button());
  expect(screen.getByRole("article", { name: "Finance check 2" })).toBeInTheDocument();
  expect(paid()).toEqual([]);
});

it("never sends a finance question to the assistant with a later question", async () => {
  render(<ChatPage />);
  await say("What does P0420 mean?");
  await say("Can I get out of my PCP early?");
  await say("Is that serious?");
  expect(sent).toHaveLength(2);
  // "That" can be the finance, so the question before it is not sent either (#590).
  expect(sent[1]).not.toMatch(/PCP|P0420/);
});

it("opens it in a chat about a car too", async () => {
  render(<ChatPage />);
  await say("YP17 KRI");
  await screen.findByRole("article", { name: /^Result for/ });
  await say("Can I get out of my PCP early?");
  expect(screen.getByRole("article", { name: "Finance check" })).toBeInTheDocument();
  expect(paid()).toEqual([]);
});

it.each(["Can you check the car finance?", "Can I cancel my finance agreement?"])(
  "leaves it to the assistant, with or without a car: %s",
  async (question) => {
    render(<ChatPage />);
    await say(question);
    expect(paid()).toHaveLength(1);
    await say("YP17 KRI");
    await screen.findByRole("article", { name: /^Result for/ });
    await say(question);
    expect(screen.queryByRole("article", { name: "Finance check" })).toBeNull();
    expect(paid()).toHaveLength(2);
  },
);

it("leaves a question about a faulty car on finance to the assistant", async () => {
  render(<ChatPage />);
  await say("The car is on finance and it is faulty");
  expect(screen.queryByRole("article", { name: "Finance check" })).toBeNull();
  expect(paid()).toHaveLength(1);
});
