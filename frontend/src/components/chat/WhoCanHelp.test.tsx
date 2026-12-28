import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CarResult } from "@/components/chat/CarResult";
import { AssistantAnswer, FaultAnswer } from "@/components/chat/ChatCards";
import { WhoCanHelp } from "@/components/chat/WhoCanHelp";
import { CONTACTS } from "@/lib/help/contacts";
import type { AgentRunResult, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import type { Fault } from "@/lib/vehicles/faults";

const choose = (nation: string) => fireEvent.click(screen.getByRole("radio", { name: nation }));
const hrefs = () => screen.getAllByRole("link").map((link) => link.getAttribute("href"));
const SELLER = "They can explain your rights and what to do next. Choose where you live.";

describe("talk to a person", () => {
  it("waits for a nation before it shows a service for one", () => {
    render(<WhoCanHelp about="seller" ombudsman finance />);
    expect(screen.getByRole("heading", { name: "Talk to a person" })).toBeTruthy();
    expect(screen.getByText(SELLER)).toBeTruthy();
    for (const radio of screen.getAllByRole<HTMLInputElement>("radio")) {
      expect(radio.checked).toBe(false);
    }
    expect(hrefs()).toEqual([CONTACTS.motorOmbudsman.link, CONTACTS.financialOmbudsman.link]);
  });

  it.each([
    ["England", CONTACTS.england],
    ["Wales", CONTACTS.wales],
    ["Scotland", CONTACTS.scotland],
    ["Northern Ireland", CONTACTS.northernIreland],
  ])("shows the consumer service of %s, with a phone link", (nation, contact) => {
    render(<WhoCanHelp about="seller" />);
    choose(nation);
    expect(hrefs()).toEqual([contact.link, `tel:${contact.phone!.replaceAll(" ", "")}`]);
    expect(screen.getByRole("link", { name: contact.name })).toBeTruthy();
  });

  it("is closed under a record, and asks where the person lives", () => {
    const { container } = render(<WhoCanHelp about="records" isClosed />);
    const details = container.querySelector("details")!;
    expect(details.open).toBe(false);
    expect(details.querySelector("summary")!.textContent).toBe("Is a record wrong?");
    expect(screen.getByRole("group", { name: "Choose where you live." })).toBeTruthy();
  });

  it.each(["England", "Wales", "Scotland"])("gives %s the MOT help of DVSA", (nation) => {
    render(<WhoCanHelp about="records" />);
    choose(nation);
    expect(hrefs()).toEqual([
      CONTACTS.motProblems.link,
      CONTACTS.motProblems.link,
      CONTACTS.mileage.link,
      CONTACTS.dvla.link,
    ]);
    expect(screen.queryByText("In Northern Ireland, ask the DVA.")).toBeNull();
    expect(screen.queryByText(/You have 14 days/)).toBeNull();
  });

  it("gives Northern Ireland its own MOT help and time limit", () => {
    render(<WhoCanHelp about="records" />);
    choose("Northern Ireland");
    expect(screen.getByText(/You have 14 days to appeal\./)).toBeTruthy();
    expect(screen.getByText("In Northern Ireland, ask the DVA.")).toBeTruthy();
    expect(screen.queryByText(/appeal to DVSA/)).toBeNull();
    expect(hrefs()).toEqual([
      CONTACTS.motNorthernIreland.link,
      "tel:03002007862",
      CONTACTS.dvla.link,
    ]);
  });

  it("keeps the choice of two panels apart, and stores it nowhere", () => {
    localStorage.clear();
    sessionStorage.clear();
    render(
      <>
        <WhoCanHelp about="seller" />
        <WhoCanHelp about="seller" />
      </>,
    );
    fireEvent.click(screen.getAllByRole("radio", { name: "Wales" })[0]!);
    expect(screen.getAllByRole("link", { name: "Citizens Advice in Wales" })).toHaveLength(1);
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
    expect(document.cookie).toBe("");
  });
});

const person = () => screen.queryByRole("heading", { name: "Talk to a person" });
const wrongRecord = () => screen.queryByText("Is a record wrong?");

describe("where the chat offers a person", () => {
  const reply = (toAgentId: string, status: string, requiresHumanApproval = false) =>
    render(
      <AssistantAnswer
        question="A question"
        result={
          {
            status,
            requiresHumanApproval,
            summary: "The answer.",
            handoff: { toAgentId, reasonCode: "topic-chosen" },
            toolReceipts: [],
            citations: [],
          } as unknown as AgentRunResult
        }
        busy={false}
        onChoose={() => {}}
        onRetry={() => {}}
      />,
    );

  it("closed under an answer about the car's history", () => {
    reply("mot-history-analyst", "Completed");
    expect(wrongRecord()).not.toBeNull();
    expect(person()).toBeNull();
  });

  it.each([
    ["the records are missing", "mot-history-analyst", "EvidenceUnavailable", false],
    ["an answer about rights", "consumer-rights-specialist", "Completed", false],
    ["a request to send something", "advocate-letter-drafter", "PolicyBlocked", true],
  ])("open when %s", (_case, agent, status, approval) => {
    reply(agent, status, approval);
    expect(person()).not.toBeNull();
    expect(wrongRecord()).toBeNull();
  });

  it("puts the answer before the person", () => {
    reply("consumer-rights-specialist", "Completed");
    const answer = screen.getByText("The answer.");
    expect(answer.compareDocumentPosition(person()!) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(
      0,
    );
  });

  it.each([
    ["a question we do not have words for", "consumer-rights-specialist", "EvidenceUnavailable"],
    ["a refusal that is not about sending", "mot-history-analyst", "PolicyBlocked"],
    ["a letter", "advocate-letter-drafter", "Completed"],
    ["a choice of topic", "mot-history-analyst", "TopicNeeded"],
  ])("not after %s", (_case, agent, status) => {
    reply(agent, status);
    expect(person()).toBeNull();
    expect(wrongRecord()).toBeNull();
  });

  it("closed under one MOT item", () => {
    render(
      <FaultAnswer
        fault={
          {
            completedDate: "2025-03-14",
            part: "other",
            seenBefore: [],
            text: "Worn",
          } as unknown as Fault
        }
      >
        {null}
      </FaultAnswer>,
    );
    expect(wrongRecord()).not.toBeNull();
  });

  const car = (motHistory: object[]) =>
    render(
      <CarResult
        audit={
          {
            vehicle: {
              registrationNumber: "LD21 VWI",
              make: "VOLKSWAGEN",
              model: "GOLF",
              yearOfManufacture: 2021,
              taxStatus: "Taxed",
              motStatus: "Valid",
              bodyArchetype: "hatchback",
            },
            motHistory,
            motHistoryRead: motHistory.length > 0,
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

  it("closed under a car with its MOT history", () => {
    car([{ completedDate: "2025-04-05", result: "PASSED", defects: [] }]);
    expect(wrongRecord()).not.toBeNull();
    expect(person()).toBeNull();
  });

  it("open under a car whose MOT history is missing", () => {
    car([]);
    expect(person()).not.toBeNull();
    expect(wrongRecord()).toBeNull();
  });
});
