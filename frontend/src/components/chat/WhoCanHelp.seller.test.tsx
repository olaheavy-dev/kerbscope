import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CarResult } from "@/components/chat/CarResult";
import { AssistantAnswer, FaultAnswer } from "@/components/chat/ChatCards";
import { QuoteCard, RightsCard } from "@/components/chat/ToolCards";
import { api } from "@/lib/api/browser";
import { dealerOnlyEntries, type Seller } from "@/lib/help/entries";
import type { PaymentMethod } from "@/lib/rights/rightsForm";
import type { AgentRunResult, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import type { Fault } from "@/lib/vehicles/faults";

// The Motor Ombudsman and finance entries are about dealer remedies. Every seller type, every place.

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T12:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const SELLERS: Seller[] = ["dealer", "garage", "private", "auction", "unclear", "not-asked"];
const PAYMENTS: (PaymentMethod | undefined)[] = [
  undefined,
  "Cash",
  "CreditCard",
  "HpFinance",
  "PcpFinance",
];
const shown = () => ({
  ombudsman: document.body.textContent.includes("Is the business a member?"),
  finance: document.body.textContent.includes("Complain to the finance company first."),
});
const NEITHER = { ombudsman: false, finance: false };
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("the one place that decides the entries", () => {
  it.each(SELLERS.flatMap((seller) => PAYMENTS.map((payment) => [seller, payment] as const)))(
    "for a %s, paid by %s",
    (seller, payment) => {
      expect(dealerOnlyEntries(seller, payment)).toEqual({
        ombudsman: seller === "dealer" || seller === "garage",
        finance: seller === "dealer" && (payment === "HpFinance" || payment === "PcpFinance"),
      });
    },
  );
});

describe("the chat's answers in words, where the seller is never known", () => {
  const WORDS: Record<Exclude<Seller, "garage">, string> = {
    dealer: "I bought it from a dealer on PCP",
    private: "I bought it from a private seller",
    auction: "I bought it at a public auction",
    unclear: "It was sold privately from a forecourt",
    "not-asked": "My car has a fault",
  };
  const REPLIES = [
    ["a rights answer", "consumer-rights-specialist", "Completed", false],
    ["a request to send", "advocate-letter-drafter", "PolicyBlocked", true],
    ["a history answer", "mot-history-analyst", "Completed", false],
  ] as const;

  it.each(
    Object.values(WORDS).flatMap((words) => REPLIES.map((reply) => [words, ...reply] as const)),
  )("after %s, %s", (question, _reply, agent, status, requiresHumanApproval) => {
    render(
      <AssistantAnswer
        question={question}
        result={
          {
            status,
            requiresHumanApproval,
            summary: "The dealer remedies do not apply to a private sale.",
            handoff: { toAgentId: agent, reasonCode: "topic-chosen" },
            toolReceipts: [],
            citations: [],
          } as unknown as AgentRunResult
        }
        busy={false}
        onChoose={() => {}}
        onRetry={() => {}}
      />,
    );
    expect(shown()).toEqual(NEITHER);
  });

  it("nor under one MOT item", () => {
    render(
      <FaultAnswer
        fault={{ completedDate: "2025-03-14", seenBefore: [], text: "Worn" } as unknown as Fault}
      >
        {null}
      </FaultAnswer>,
    );
    expect(shown()).toEqual(NEITHER);
  });
});

describe("the rights card", () => {
  const LABEL: Record<PaymentMethod, string> = {
    Cash: "Debit card, bank transfer, cash or a bank loan",
    CreditCard: "Credit card",
    HpFinance: "Hire purchase (HP)",
    PcpFinance: "PCP finance",
  };

  it.each(
    (["A dealer", "A private seller"] as const).flatMap((seller) =>
      (Object.keys(LABEL) as PaymentMethod[]).map((payment) => [seller, payment] as const),
    ),
  )("%s, paid by %s", async (seller, payment) => {
    vi.spyOn(api, "POST").mockResolvedValue({
      data: {
        tier: "ShortTermRightToReject",
        lastDayToReject: "2027-01-10",
        lastDayOfSixMonths: "2027-06-10",
      },
      response: new Response(),
    } as never);
    render(<RightsCard number={1} />);
    press("Answer four questions");
    fireEvent.click(screen.getByLabelText(seller));
    if (seller === "A dealer") {
      for (const label of ["When did you get the car?", "When did you first notice the fault?"]) {
        fireEvent.change(screen.getByLabelText(label), { target: { value: "2026-12-11" } });
      }
      fireEvent.click(screen.getByLabelText(LABEL[payment]));
    }
    press("Check your rights");
    // The card and the window next to it offer the same people.
    await waitFor(() => expect(screen.getAllByText("Talk to a person")).toHaveLength(2));
    const isDealer = seller === "A dealer";
    expect(shown()).toEqual({
      ombudsman: isDealer,
      finance: isDealer && payment.endsWith("Finance"),
    });
  });
});

describe("the other cards", () => {
  it("a garage quote with a wrong total asks about the garage only", async () => {
    vi.spyOn(api, "POST").mockResolvedValue({
      data: {
        lines: [],
        subtotalGbp: 100,
        vatGbp: 20,
        totalGbp: 120,
        vatDifferenceGbp: null,
        totalDifferenceGbp: 48,
        result: "WrongTotal",
      },
      response: new Response(),
    } as never);
    render(<QuoteCard number={1} />);
    press("Type in the quote");
    fireEvent.change(screen.getByLabelText("Price, in pounds"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText(/^Total on the quote/), { target: { value: "168" } });
    press("Check the quote");
    await screen.findByText("Talk to a person");
    expect(shown()).toEqual({ ombudsman: true, finance: false });
    cleanup();
  });

  it.each([true, false])("a car, with its MOT history read: %s", (motHistoryRead) => {
    render(
      <CarResult
        audit={
          {
            vehicle: {
              registrationNumber: "LD21 VWI",
              make: "VOLKSWAGEN",
              model: "GOLF",
              taxStatus: "Taxed",
              motStatus: "Valid",
              bodyArchetype: "hatchback",
            },
            motHistory: [],
            motHistoryRead,
            verification: {
              ulezStatus: "Compliant",
              ulezCompliant: true,
              ulezReason: "",
              clockingDetected: false,
              clockingFlags: [],
            },
            provenance: { vehicleSource: "mock", motSource: "mock" },
          } as unknown as VehicleAuditResponse
        }
        busy={false}
        onAskFault={() => {}}
        onCompare={() => {}}
        onRecalls={() => {}}
        onSimilar={() => {}}
        onReportCard={() => {}}
      />,
    );
    expect(shown()).toEqual(NEITHER);
  });
});
