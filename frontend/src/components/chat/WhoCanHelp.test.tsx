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
const SELLER =
  "An adviser can explain your rights with a seller or garage, and what to do next. Choose where you live.";

describe("talk to a person", () => {
  it("waits for a nation before it shows a service for one", () => {
    render(<WhoCanHelp about="seller" seller="dealer" payment="PcpFinance" />);
    expect(screen.getByRole("heading", { name: "Talk to a person" })).toBeTruthy();
    expect(screen.getByText(SELLER)).toBeTruthy();
    for (const radio of screen.getAllByRole<HTMLInputElement>("radio")) {
      expect(radio.checked).toBe(false);
    }
    expect(hrefs()).toEqual([
      "https://www.themotorombudsman.org/consumers/make-a-complaint/",
      CONTACTS.financialOmbudsman.link,
    ]);
  });

  it("keeps the ombudsman and finance as closed rows of one line, with the words inside", () => {
    const { container } = render(<WhoCanHelp about="seller" seller="dealer" payment="HpFinance" />);
    const rows = [...container.querySelectorAll("details")];
    expect(rows.map((row) => row.open)).toEqual([false, false]);
    expect(rows.map((row) => row.querySelector("summary")!.textContent)).toEqual([
      "A member of the Motor Ombudsman",
      "A car on finance",
    ]);
    expect(rows[0]!.textContent).toContain(
      "Is the business a member? The Motor Ombudsman may help for free. Complain to the business first.",
    );
    expect(rows[1]!.querySelector("p")!.textContent).toBe(
      "Complain to the finance company first. The Financial Ombudsman can then look at it for free.",
    );
  });

  it.each([
    ["England", CONTACTS.england],
    ["Wales", CONTACTS.wales],
    ["Scotland", CONTACTS.scotland],
    ["Northern Ireland", CONTACTS.northernIreland],
  ])("shows the consumer service of %s, with a phone link", (nation, contact) => {
    render(<WhoCanHelp about="seller" seller="not-asked" />);
    choose(nation);
    expect(hrefs()).toEqual([contact.link, `tel:${contact.phone!.replaceAll(" ", "")}`]);
    expect(screen.getByRole("link", { name: contact.name })).toBeTruthy();
  });

  it("names on each link what the person can do there", () => {
    render(<WhoCanHelp about="records" />);
    choose("England, Scotland or Wales");
    const links = screen.getAllByRole("link").map((link) => link.textContent);
    expect(links).toEqual(
      expect.arrayContaining([
        "Appeal an MOT result on GOV.UK",
        "Complain about an MOT result on GOV.UK",
        "Report an MOT mistake on GOV.UK",
        "Correct a DVLA record on GOV.UK",
      ]),
    );
    expect(new Set(links).size).toBe(links.length);
  });

  it("is closed under a record, and asks where the MOT was done", () => {
    const { container } = render(<WhoCanHelp about="records" isClosed />);
    const details = container.querySelector("details")!;
    expect(details.open).toBe(false);
    expect(details.querySelector("summary")!.textContent).toBe("Is a record wrong?");
    expect(screen.getByRole("group", { name: "Where was the MOT done?" })).toBeTruthy();
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(screen.queryByText("Choose where you live.")).toBeNull();
    expect(hrefs()).toEqual([CONTACTS.dvla.link]);
  });

  it("gives an MOT in Great Britain the help of DVSA", () => {
    render(<WhoCanHelp about="records" />);
    choose("England, Scotland or Wales");
    expect(hrefs()).toEqual([
      CONTACTS.motProblems.link,
      CONTACTS.motProblems.link,
      CONTACTS.motRecordMistake.link,
      CONTACTS.dvla.link,
    ]);
    expect(screen.queryByText("In Northern Ireland, ask the DVA.")).toBeNull();
    expect(screen.queryByText(/You have 14 days/)).toBeNull();
    expect(screen.queryByText(/MOT test missing/)).toBeNull();
  });

  it("gives an MOT in Northern Ireland its own help, time limit and link to the DVA", () => {
    render(<WhoCanHelp about="records" isTestMissing />);
    choose("Northern Ireland");
    expect(screen.getByText(/You have 14 days to appeal\./)).toBeTruthy();
    expect(screen.getByText("In Northern Ireland, ask the DVA.")).toBeTruthy();
    expect(screen.queryByText(/appeal to DVSA/)).toBeNull();
    expect(screen.queryByText(/MOT test missing/)).toBeNull();
    expect(hrefs()).toEqual([
      CONTACTS.motNorthernIreland.link,
      "tel:03002007862",
      "https://www.nidirect.gov.uk/ask-dva",
      CONTACTS.dvla.link,
    ]);
  });

  it("says that a missing test can be reported, only for Great Britain", () => {
    render(<WhoCanHelp about="records" isTestMissing />);
    expect(screen.queryByText(/MOT test missing/)).toBeNull();
    choose("England, Scotland or Wales");
    expect(screen.getByText("Is an MOT test missing? You can report it on GOV.UK.")).toBeTruthy();
    expect(hrefs()[0]).toBe("https://www.gov.uk/report-a-mistake-on-your-mot-record");
  });

  it("announces only a seller's new links, never the choices or the MOT entries", () => {
    const records = render(<WhoCanHelp about="records" />);
    expect(records.container.querySelector("[aria-live]")).toBeNull();
    records.unmount();

    const { container } = render(<WhoCanHelp about="seller" seller="dealer" />);
    // The region is there before the choice, or a screen reader can miss what arrives in it.
    const regions = container.querySelectorAll("[aria-live]");
    expect(regions).toHaveLength(1);
    expect(regions[0]!.textContent).toBe("");
    choose("Wales");
    expect(regions[0]!.querySelector("input")).toBeNull();
    expect([...regions[0]!.querySelectorAll("a")].map((a) => a.textContent)).toEqual([
      "Citizens Advice in Wales",
      "0808 223 1133",
    ]);
  });

  it("keeps the choice of two panels apart, and stores it nowhere", () => {
    localStorage.clear();
    sessionStorage.clear();
    render(
      <>
        <WhoCanHelp about="seller" seller="not-asked" />
        <WhoCanHelp about="seller" seller="not-asked" />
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
    ["a limit on questions or car checks", "mot-history-analyst", "LimitReached"],
    ["a status that is new to this page", "mot-history-analyst", "SomethingNew"],
  ])("not after %s", (_case, agent, status) => {
    reply(agent, status);
    expect(person()).toBeNull();
    expect(wrongRecord()).toBeNull();
  });

  it("not under one MOT item, because the car's own card has it", () => {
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
    expect(wrongRecord()).toBeNull();
  });

  const car = (motHistory: object[], motHistoryRead = true, motSource = "mock", made = 2021) =>
    render(
      <CarResult
        audit={
          {
            vehicle: {
              registrationNumber: "LD21 VWI",
              make: "VOLKSWAGEN",
              model: "GOLF",
              yearOfManufacture: made,
              monthOfFirstRegistration: `${made}-03`,
              taxStatus: "Taxed",
              motStatus: "Valid",
              bodyArchetype: "hatchback",
            },
            motHistory,
            motHistoryRead,
            verification: {
              ulezStatus: "Compliant",
              ulezCompliant: true,
              ulezReason: "",
              clockingDetected: false,
              clockingFlags: [],
            },
            provenance: { vehicleSource: "mock", motSource },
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

  const missing = () => {
    choose("England, Scotland or Wales");
    return screen.queryByText(/MOT test missing/) !== null;
  };

  it("closed under a new car with no test, and says nothing is missing", () => {
    car([], true, "live", new Date().getFullYear());
    expect(wrongRecord()).not.toBeNull();
    expect(person()).toBeNull();
    expect(missing()).toBe(false);
  });

  it("open under an old car with no test, which can be reported as missing", () => {
    car([], true, "live", 2017);
    expect(person()).not.toBeNull();
    expect(missing()).toBe(true);
  });

  it("open when DVSA did not answer, and does not call a test missing", () => {
    car([], false, "unavailable", 2017);
    expect(person()).not.toBeNull();
    expect(missing()).toBe(false);
  });
});
