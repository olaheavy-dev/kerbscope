import { Activity } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { vi } from "vitest";
import { api } from "@/lib/api/browser";
import Home from "./page";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

const SAMPLE_AUDIT: VehicleAuditResponse = {
  vehicle: {
    registrationNumber: "YP17KRI",
    make: "FORD",
    model: "FIESTA",
    yearOfManufacture: 2017,
    colour: "SILVER",
    fuelType: "PETROL",
    engineCapacityCc: 998,
    co2Emissions: 99,
    euroStatus: "EURO 6",
    taxStatus: "Taxed",
    motStatus: "Valid",
    bodyArchetype: "unknown",
    taxDueDate: "2099-03-01",
    motExpiryDate: "2099-03-14",
    dateOfLastV5CIssued: "2022-05-10",
    markedForExport: false,
    monthOfFirstRegistration: "2017-03",
  },
  motHistory: [
    {
      testNumber: "1001",
      completedDate: "2024-03-14",
      result: "PASSED",
      odometerMiles: 42100,
      defects: [],
      expiryDate: "2025-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2024-03-14T10:00:00Z",
    },
    {
      testNumber: "1002",
      completedDate: "2098-03-14",
      result: "PASSED",
      odometerMiles: 51250,
      defects: [
        {
          text: "Nearside front brake disc worn, pitted or scored",
          severity: "ADVISORY",
          zone: "front_left_brake",
        },
        {
          text: "Offside rear suspension arm bush worn",
          severity: "MINOR",
          zone: "rear_right_suspension",
        },
        { text: "Item 3 defect", severity: "ADVISORY", zone: "tyres" },
        { text: "Item 4 defect", severity: "ADVISORY", zone: "exhaust_emissions" },
        { text: "Item 5 defect", severity: "ADVISORY", zone: "chassis_underbody" },
        { text: "Item 6 defect", severity: "ADVISORY", zone: "general" },
        { text: "Item 7 dangerous defect", severity: "DANGEROUS", zone: "brakes" },
      ],
      expiryDate: "2099-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2025-03-14T11:30:00Z",
    },
  ],
  verification: {
    ulezCompliant: true,
    ulezReason: "EURO 6 petrol/hybrid meets UK ULEZ standard (Euro 4+).",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 9150,
  },
  provenance: {
    vehicleSource: "live-production",
    motSource: "live",
  },
};

function mockApiFetch(auditPayload: VehicleAuditResponse = SAMPLE_AUDIT) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;

    if (url.endsWith("/api/v1/vehicles/audit")) {
      return new Response(JSON.stringify(auditPayload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url.endsWith("/api/v1/verifiers/quote-math")) {
      const items = JSON.parse(String(init?.body ?? "[]")) as Array<{
        exVatAmountGbp: number;
        matchesMotDefect: boolean;
      }>;
      const subtotal = items.reduce((s, i) => s + i.exVatAmountGbp, 0);
      const unmatched = items
        .filter((i) => !i.matchesMotDefect)
        .reduce((s, i) => s + i.exVatAmountGbp, 0);
      return new Response(
        JSON.stringify({
          subtotalExVatGbp: subtotal,
          vatAmountGbp: Math.round(subtotal * 20) / 100,
          totalIncVatGbp: Math.round(subtotal * 120) / 100,
          unmatchedExVatGbp: unmatched,
          potentialSavingsIncVatGbp: Math.round(unmatched * 120) / 100,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    if (url.endsWith("/api/v1/assistant/stream")) {
      return new Response(
        JSON.stringify({
          runId: "12345678-aaaa-bbbb-cccc-1234567890ab",
          handoff: {
            fromAgent: "Kerbscope Orchestrator",
            toAgent: "Kerbscope MOT & History Analyst",
            toAgentId: "mot-history-analyst",
            intent: "vehicle-mot-and-history",
            reasonCode: "registration-audit-requested",
          },
          status: "Completed",
          summary: "Brake discs significantly and obviously worn are a major defect.",
          effectiveTools: ["dvla_ves_lookup", "dvsa_mot_history", "search_uk_knowledge"],
          toolReceipts: [
            {
              toolName: "dvsa_mot_history",
              succeeded: true,
              summary: "DVSA (live): FORD FIESTA, 2 MOT tests.",
              executedAt: "2026-12-23T21:40:00Z",
            },
          ],
          citations: [
            {
              sectionRef: "s.1.1.14",
              title: "DVSA MOT Inspection Manual",
              canonicalUrl:
                "https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles",
              licence: "OGL-3.0",
            },
          ],
          requiresHumanApproval: false,
          approvalNote: null,
          events: [],
          draftLetter: null,
          synthesisMode: "llm-anthropic",
          modelId: "claude-haiku-4-5-20251001",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    return new Response("Not found", { status: 404 });
  });
}

describe("Home (Page 1 v5.1 Idle & Active 40/60 Split Workspace)", () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme;
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("renders a single main heading and the UK registration composer", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "What car are we checking today?",
    );
    expect(screen.getByLabelText("Number plate")).toBeInTheDocument();
    expect(screen.getByLabelText("Your question (optional)")).toBeInTheDocument();
  });

  it("calls /api/v1/vehicles/audit, /v1/verifiers/quote-math, and /v1/knowledge/search cleanly and exposes all MOT defects", async () => {
    const fetchMock = mockApiFetch();

    render(<Home />);

    fireEvent.change(screen.getByLabelText("Number plate"), {
      target: { value: "yp17 kri" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check this car" }));

    await waitFor(() => {
      expect(screen.getByRole("region", { name: "3D vehicle showroom stage" })).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/vehicles/audit",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ registrationNumber: "YP17KRI" }),
      }),
    );

    // The quote check returns £264.00 payable (kept only) and £174.00 removed savings.
    await waitFor(() => {
      expect(screen.getByText("£264.00")).toBeInTheDocument();
      expect(screen.getByText(/Saved by removing: £174\.00/)).toBeInTheDocument();
    });

    // Toggling Removed -> Keep re-invokes /api/v1/verifiers/quote-math and updates total to £438.00 and savings to £0.00.
    fireEvent.click(screen.getByRole("button", { name: "Removed" }));
    await waitFor(() => {
      expect(screen.getByText("£438.00")).toBeInTheDocument();
      expect(screen.getByText(/Saved by removing: £0\.00/)).toBeInTheDocument();
    });

    // Expanding all MOT items gives access to defect #7 (beyond the 6 stage pins).
    fireEvent.click(screen.getByRole("button", { name: "Show all 7 MOT items" }));
    fireEvent.click(screen.getByRole("button", { name: /Item 7 dangerous defect/i }));
    expect(screen.getByLabelText("Vehicle detail tray")).toHaveTextContent(
      "Item 7 dangerous defect",
    );

    // Clicking "Ask Kerbscope" queries /api/v1/assistant/stream and shows the answer, its source and how it was made.
    fireEvent.click(screen.getByRole("button", { name: "Ask Kerbscope" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Car history and MOT" })).toBeInTheDocument();
      expect(screen.getByText(/^An AI \(claude-haiku-4-5-20251001\) chose/)).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "DVSA MOT Inspection Manual (s.1.1.14)" }),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Brake discs significantly and obviously worn are a major defect."),
      ).toBeInTheDocument();
    });

    const asked = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith("/api/v1/assistant/stream"),
    );
    expect(JSON.parse(String(asked?.[1]?.body))).toMatchObject({ topic: "History" });
    expect(document.body.textContent).not.toMatch(/verified|JEV|AG-UI|\bagents?\b/i);

    // OGL v3.0 attribution link is rendered alongside live DVLA/DVSA records.
    expect(screen.getByRole("link", { name: "Open Government Licence v3.0" })).toHaveAttribute(
      "href",
      "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
    );

    // Going back to home preserves the checked registration in Recent checks.
    fireEvent.click(screen.getByRole("button", { name: "Back to home" }));
    expect(screen.getByRole("button", { name: "YP17KRI" })).toBeInTheDocument();
  });

  it("renders the matching 3D archetype cutout on Page 1 when the audit returns a classified bodyArchetype", async () => {
    const suvAudit: VehicleAuditResponse = {
      ...SAMPLE_AUDIT,
      vehicle: {
        ...SAMPLE_AUDIT.vehicle,
        registrationNumber: "YD25GRI",
        make: "NISSAN",
        model: "QASHQAI",
        bodyArchetype: "suv",
      },
    };
    mockApiFetch(suvAudit);

    render(<Home />);
    fireEvent.change(screen.getByLabelText("Number plate"), {
      target: { value: "YD25 GRI" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check this car" }));

    await waitFor(() => {
      expect(screen.getByTestId("page1-vehicle-cutout")).toHaveAttribute("data-archetype", "SUV");
    });
    expect(screen.getByTestId("page1-vehicle-cutout")).toHaveAttribute(
      "data-model-key",
      "nissan-qashqai",
    );
    expect(screen.getByTestId("page1-vehicle-cutout")).toHaveAttribute(
      "alt",
      "3D Nissan Qashqai showroom model for 2017 NISSAN QASHQAI",
    );
    expect(screen.getByTestId("vehicle-illustration-caption")).toHaveTextContent(/illustration/i);
  });

  it("says the answer is ready, not that AI text is streaming, once the checked text arrives", async () => {
    const api = mockApiFetch();
    const answer = api.getMockImplementation()!;
    api.mockImplementation(async (input, init) => {
      if (String(input).endsWith("/api/v1/assistant/stream")) {
        const frame = `event: text-delta\ndata: ${JSON.stringify({ data: { delta: "Checked sentence." } })}\n\n`;
        const open = new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(frame));
          },
        });
        return new Response(open, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      }
      return answer(input, init);
    });

    render(<Home />);
    fireEvent.change(screen.getByLabelText("Number plate"), {
      target: { value: "YP17 KRI" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check this car" }));
    fireEvent.click(await screen.findByRole("button", { name: "Ask Kerbscope" }));

    const pending = await screen.findByTestId("page1-assistant-streaming");
    await waitFor(() => expect(pending).toHaveTextContent("Checked sentence."));
    expect(pending).toHaveTextContent("Answer ready");
    expect(pending).not.toHaveTextContent(/streaming|haiku/i);
  });

  it("shows a draft letter with its warning, and why Kerbscope will not send one", async () => {
    let streamCall = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith("/api/v1/vehicles/audit")) {
        return new Response(JSON.stringify(SAMPLE_AUDIT), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/api/v1/verifiers/quote-math")) {
        return new Response(
          JSON.stringify({
            subtotalExVatGbp: 220,
            vatAmountGbp: 44,
            totalIncVatGbp: 264,
            unmatchedExVatGbp: 145,
            potentialSavingsIncVatGbp: 174,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/api/v1/assistant/stream")) {
        streamCall += 1;
        if (streamCall === 1) {
          return new Response(
            JSON.stringify({
              runId: "draft-1",
              handoff: {
                fromAgent: "Kerbscope Orchestrator",
                toAgent: "Kerbscope Advocate & Letter Drafter",
                toAgentId: "advocate-letter-drafter",
                intent: "letter-drafting-and-advocacy",
                reasonCode: "advocacy-intent-detected",
              },
              status: "Completed",
              summary: "Review the draft rejection letter below before sending.",
              effectiveTools: ["dvla_ves_lookup", "search_uk_knowledge"],
              toolReceipts: [],
              citations: [],
              requiresHumanApproval: true,
              approvalNote: "Verify dates and dealer details before sending.",
              events: [],
              draftLetter: "DRAFT LETTER FOR HUMAN REVIEW\nTo: Example Motors",
              synthesisMode: "llm-anthropic",
              modelId: "claude-haiku-4-5-20251001",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            runId: "blocked-2",
            handoff: {
              fromAgent: "Kerbscope Orchestrator",
              toAgent: "Kerbscope Advocate & Letter Drafter",
              toAgentId: "advocate-letter-drafter",
              intent: "letter-drafting-and-advocacy",
              reasonCode: "advocacy-intent-detected",
            },
            status: "PolicyBlocked",
            summary: "Kerbscope never sends emails automatically.",
            effectiveTools: [],
            toolReceipts: [],
            citations: [],
            requiresHumanApproval: true,
            approvalNote: "External correspondence requires human dispatch.",
            events: [],
            draftLetter: null,
            synthesisMode: "deterministic-fallback",
            modelId: null,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Not found", { status: 404 });
    });

    render(<Home />);
    fireEvent.change(screen.getByLabelText("Number plate"), {
      target: { value: "YP17 KRI" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check this car" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Ask a follow-up question")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Ask a follow-up question"), {
      target: { value: "Draft a rejection letter for this car" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit follow-up or check new plate" }));

    await waitFor(() => {
      expect(screen.getByText("Check this letter before you send it")).toBeInTheDocument();
      expect(screen.getByText(/DRAFT LETTER FOR HUMAN REVIEW/)).toBeInTheDocument();
      expect(
        screen.getByText("Verify dates and dealer details before sending."),
      ).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Ask a follow-up question"), {
      target: { value: "Send this email directly to the dealer" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit follow-up or check new plate" }));

    await waitFor(() => {
      expect(screen.getByText("Kerbscope never sends emails automatically.")).toBeInTheDocument();
    });
  });

  async function startCheck(audit: VehicleAuditResponse) {
    mockApiFetch(audit);
    render(<Home />);
    fireEvent.change(screen.getByLabelText("Number plate"), {
      target: { value: "YP17 KRI" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check this car" }));
    await screen.findByRole("region", { name: "3D vehicle showroom stage" });
  }

  async function copiedSummary() {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    fireEvent.click(screen.getByRole("button", { name: "Copy summary" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    return writeText.mock.calls[0]?.[0] as string;
  }

  const UNKNOWN_ULEZ = {
    ...SAMPLE_AUDIT.verification,
    ulezStatus: "Unknown",
    ulezCompliant: false,
    ulezReason: "Euro emissions status is not recorded by DVLA.",
  } as const;

  it("says the mileage could not be checked when no MOT history was read", async () => {
    await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: [],
      motHistoryRead: false,
      provenance: { vehicleSource: "live-production", motSource: "unconfigured" },
    });

    expect(screen.getAllByText("Mileage could not be checked").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Mileage verified|Not enough mileage readings/)).toBeNull();
    expect(screen.getByTestId("verdict-icon")).toHaveAttribute("data-tone", "neutral");
    expect(screen.getByLabelText("Vehicle detail tray")).toHaveTextContent(
      "DVSA MOT History is currently unconfigured; inspection records were not checked.",
    );

    const copied = await copiedSummary();
    expect(copied).toContain("Odometer check: Mileage could not be checked");
    expect(copied).toContain("Recorded MOT tests: Not checked");
  });

  it("does not report no MOT defects when the history was not read", async () => {
    await startCheck({ ...SAMPLE_AUDIT, motHistory: [], motHistoryRead: false });

    const tray = screen.getByLabelText("Vehicle detail tray");
    expect(tray).toHaveTextContent("MOT history could not be checked.");
    expect(tray).not.toHaveTextContent("No MOT defects recorded");
    expect(tray).toHaveTextContent("Mileage could not be checked because no MOT history");
  });

  it("says when there are not enough mileage readings", async () => {
    await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: SAMPLE_AUDIT.motHistory.slice(0, 1),
      motHistoryRead: true,
    });

    expect(screen.getAllByText("Not enough mileage readings").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId("verdict-icon")).toHaveAttribute("data-tone", "neutral");
    expect(await copiedSummary()).toContain("Odometer check: Not enough mileage readings");
  });

  it("shows the all clear only for a compliant car with no mileage drop", async () => {
    const [older, latest] = SAMPLE_AUDIT.motHistory;
    await startCheck({ ...SAMPLE_AUDIT, motHistory: [older!, { ...latest!, defects: [] }] });

    expect(screen.getByTestId("verdict-icon")).toHaveAttribute("data-tone", "clear");
    expect(screen.getByText("Vehicle check summary")).toBeInTheDocument();
    expect(screen.getAllByText("No mileage drop found").length).toBeGreaterThanOrEqual(1);
    const copied = await copiedSummary();
    expect(copied).toContain("ULEZ: Compliant");
    expect(copied).toContain("Odometer check: No mileage drop found");
  });

  it("warns about faults on the latest MOT and shows their severity on the pins", async () => {
    await startCheck(SAMPLE_AUDIT);

    expect(screen.getByTestId("verdict-icon")).toHaveAttribute("data-tone", "warning");
    expect(screen.getByRole("list", { name: "Why" })).toHaveTextContent(
      "The latest MOT (14 March 2098) recorded 7 items.",
    );
    const pin = screen.getByRole("button", { name: /Inspect MOT defect 1, advisory/ });
    expect(pin).toHaveAttribute("aria-pressed", "true");
    expect(pin).toHaveClass("bg-status-warning");
  });

  it("shows an unknown ULEZ status neutrally, never as a failure", async () => {
    const [older, latest] = SAMPLE_AUDIT.motHistory;
    await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: [older!, { ...latest!, defects: [] }],
      verification: UNKNOWN_ULEZ,
    });

    expect(screen.getByTestId("verdict-icon")).toHaveAttribute("data-tone", "neutral");
    const pill = screen.getByText("Check ULEZ").parentElement!;
    expect(pill.className).not.toMatch(/danger|accent/);
    const copied = await copiedSummary();
    expect(copied).toContain("ULEZ: Unknown (Euro emissions status is not recorded by DVLA.)");
    expect(copied).not.toContain("on-compliant");
  });

  it("shows a ULEZ estimate with TfL's link, and the tester's notes apart from the MOT items", async () => {
    const ulezReason = "Probably meets the ULEZ standard, based on its age. Check with TfL.";
    const [older, latest] = SAMPLE_AUDIT.motHistory;
    await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: [
        older!,
        {
          ...latest!,
          defects: [
            {
              text: "Front brake disc worn (1.1.14 (a) (ii))",
              severity: "ADVISORY",
              zone: "front_brakes",
            },
            {
              text: "Undertray fitted",
              severity: "ADVISORY",
              zone: "general",
              note: "PartNotSeen",
            },
          ],
        },
      ],
      verification: { ...UNKNOWN_ULEZ, ulezStatus: "ProbablyCompliant", ulezReason },
    });

    expect(screen.getAllByText(ulezReason)).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Check this car on TfL's website" })).toHaveAttribute(
      "href",
      "https://tfl.gov.uk/modes/driving/check-your-vehicle/",
    );
    expect(screen.getByText("ULEZ: probably compliant").parentElement!.className).not.toMatch(
      /danger|accent/,
    );
    expect(
      screen.getByText("Notes from the tester, not faults: Undertray fitted."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Undertray|1\.1\.14/ })).toBeNull();
  });

  it("says a non-compliant car is worth a look, for its running costs", async () => {
    const [older, latest] = SAMPLE_AUDIT.motHistory;
    await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: [older!, { ...latest!, defects: [] }],
      verification: { ...UNKNOWN_ULEZ, ulezStatus: "NotCompliant" },
    });

    expect(screen.getByTestId("verdict-icon")).toHaveAttribute("data-tone", "attention");
    expect(screen.getByText("Worth a look, but check the running costs")).toBeInTheDocument();
    expect(screen.getByText(/We did not check for money owed on the car/)).toBeInTheDocument();
    expect(screen.getByText("Not ULEZ compliant").parentElement!.className).toMatch(/danger/);
    expect(await copiedSummary()).toContain("Worth a look, but check the running costs");
  });

  it("keeps current expired MOT status visible even when historical defects exist", async () => {
    const expiredMotAudit: VehicleAuditResponse = {
      ...SAMPLE_AUDIT,
      vehicle: {
        ...SAMPLE_AUDIT.vehicle,
        motStatus: "Not valid",
        motExpiryDate: "2024-03-14",
      },
    };
    mockApiFetch(expiredMotAudit);

    render(<Home />);
    fireEvent.change(screen.getByLabelText("Number plate"), {
      target: { value: "YP17 KRI" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check this car" }));

    await waitFor(() => {
      expect(screen.getByText(/Not valid · 14 March 2024/)).toBeInTheDocument();
    });
  });

  describe("the first question from the home page", () => {
    const ask = async (question: string) => {
      render(<Home />);
      fireEvent.change(screen.getByLabelText("Number plate"), {
        target: { value: "YP17 KRI" },
      });
      fireEvent.change(screen.getByLabelText("Your question (optional)"), {
        target: { value: question },
      });
      fireEvent.click(screen.getByRole("button", { name: "Check this car" }));
      await screen.findByText("Vehicle check summary");
    };
    const runs = (api: ReturnType<typeof mockApiFetch>) =>
      api.mock.calls.filter(([url]) => String(url).endsWith("/api/v1/assistant/stream"));

    it("is sent once and answered above the checks", async () => {
      const api = mockApiFetch();
      await ask("Is this a good buy?");

      const answer = await screen.findByTestId("page1-assistant-turn");
      expect(answer).toHaveTextContent("Brake discs significantly and obviously worn");
      expect(runs(api)).toHaveLength(1);
      expect(JSON.parse(String(runs(api)[0]![1]?.body))).toMatchObject({
        message: "Is this a good buy?",
        registrationNumber: "YP17KRI",
      });
      expect(screen.getAllByText(/Is this a good buy\?/)).toHaveLength(1);
      expect(
        answer.compareDocumentPosition(screen.getByText("Vehicle check summary")) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("can be tried again after a failure", async () => {
      const api = mockApiFetch();
      const answer = api.getMockImplementation()!;
      let failures = 1;
      api.mockImplementation(async (input, init) => {
        if (String(input).endsWith("/api/v1/assistant/stream") && failures-- > 0) {
          return new Response(JSON.stringify({ title: "Bad Gateway", status: 502 }), {
            status: 502,
          });
        }
        return answer(input, init);
      });
      await ask("Is this a good buy?");

      const turn = await screen.findByTestId("page1-assistant-turn");
      expect(within(turn).getByRole("alert")).toHaveTextContent(
        "Kerbscope could not answer just now",
      );
      fireEvent.click(within(turn).getByRole("button", { name: "Try again" }));

      await waitFor(() =>
        expect(screen.getByTestId("page1-assistant-turn")).toHaveTextContent(
          "Brake discs significantly and obviously worn",
        ),
      );
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      expect(screen.getAllByTestId("page1-assistant-turn")).toHaveLength(1);
      expect(runs(api)).toHaveLength(2);
    });

    it("starts no assistant run when there is no question", async () => {
      const api = mockApiFetch();
      await ask("   ");

      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(runs(api)).toHaveLength(0);
    });
  });

  it("offers another try when the evidence was unavailable, and waits while another car loads", async () => {
    const api = mockApiFetch();
    const answer = api.getMockImplementation()!;
    let audits = 0;
    api.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/api/v1/vehicles/audit") && ++audits > 1) return new Promise(() => {});
      const response = await answer(input, init);
      if (!url.endsWith("/api/v1/assistant/stream")) return response;
      const run = (await response.json()) as object;
      return new Response(JSON.stringify({ ...run, status: "EvidenceUnavailable" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    render(<Home />);
    fireEvent.change(screen.getByLabelText("Number plate"), {
      target: { value: "YP17 KRI" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check this car" }));
    fireEvent.click(await screen.findByRole("button", { name: "Ask Kerbscope" }));

    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(retry).toBeEnabled();
    expect(screen.getByText(/^Answer: Brake discs/)).toHaveAttribute("role", "status");

    fireEvent.change(screen.getByLabelText("Check another UK registration"), {
      target: { value: "LD21 VWI" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit follow-up or check new plate" }));
    await waitFor(() => expect(retry).toBeDisabled());
    expect(screen.getByRole("button", { name: "Ask Kerbscope" })).toBeDisabled();
  });

  it("does not say that an MOT history was checked when none was read", async () => {
    await startCheck({ ...SAMPLE_AUDIT, motHistory: [], motHistoryRead: false });

    const records = screen.getByText("Records we checked").closest("details")!;
    expect(records).toHaveTextContent("DVLA vehicle recordLive record");
    expect(records).toHaveTextContent("DVSA MOT historyNot checked");
  });

  it("asks what the person needs when no AI can choose, then answers the same question", async () => {
    const api = mockApiFetch();
    const answer = api.getMockImplementation()!;
    const asked: { message: string; topic?: string }[] = [];
    api.mockImplementation(async (input, init) => {
      const response = await answer(input, init);
      if (!String(input).endsWith("/api/v1/assistant/stream")) return response;
      asked.push(JSON.parse(String(init?.body)));
      if (asked.length > 1) return response;
      const run = (await response.json()) as object;
      return new Response(
        JSON.stringify({ ...run, status: "TopicNeeded", summary: "For the API" }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    });
    render(<Home />);
    fireEvent.change(screen.getByLabelText("Number plate"), {
      target: { value: "YP17 KRI" },
    });
    fireEvent.change(screen.getByLabelText("Your question (optional)"), {
      target: { value: "Is this fair?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check this car" }));

    const choices = await screen.findByRole("group", { name: "What do you need help with?" });
    expect(screen.queryByText(/For the API/)).toBeNull();
    fireEvent.click(within(choices).getByRole("button", { name: "Car history and MOT" }));

    expect(await screen.findByText(/^Brake discs significantly/)).toBeInTheDocument();
    expect(screen.queryByTestId("topic-choices")).toBeNull();
    expect(asked.map(({ message, topic }) => [message, topic])).toEqual([
      ["Is this fair?", undefined],
      ["Is this fair?", "History"],
    ]);
  });

  it("does not offer to try again when the answer asks for details", async () => {
    const api = mockApiFetch();
    const answer = api.getMockImplementation()!;
    api.mockImplementation(async (input, init) => {
      const response = await answer(input, init);
      if (!String(input).endsWith("/api/v1/assistant/stream")) return response;
      const run = (await response.json()) as object;
      return new Response(
        JSON.stringify({
          ...run,
          status: "EvidenceUnavailable",
          verificationReasonCode: "missing-cra-input",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    render(<Home />);
    fireEvent.change(screen.getByLabelText("Number plate"), {
      target: { value: "YP17 KRI" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check this car" }));
    fireEvent.click(await screen.findByRole("button", { name: "Ask Kerbscope" }));

    expect(await screen.findByText("How Kerbscope worked this out")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("shows an accessible alert with retry when the backend returns 404", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      Promise.resolve(
        Response.json(
          { error: "We could not find that number plate. Check it and try again." },
          { status: 404 },
        ),
      ),
    );

    render(<Home />);

    fireEvent.change(screen.getByLabelText("Number plate"), {
      target: { value: "ZZ99 ZZZ" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check this car" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "We could not find that number plate. Check it and try again.",
      );
    });
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("asks for a number plate, and puts the person in that box, when there is none", () => {
    const api = mockApiFetch();
    render(<Home />);
    fireEvent.change(screen.getByLabelText("Your question (optional)"), {
      target: { value: "Is this a good buy?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check this car" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Enter a number plate");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    const plate = screen.getByLabelText("Number plate");
    expect(plate).toHaveFocus();
    expect(plate).toBeInvalid();
    expect(screen.getByLabelText("Your question (optional)")).toHaveValue("Is this a good buy?");
    expect(api.mock.calls.filter(([url]) => String(url).endsWith("/audit"))).toEqual([]);
  });

  it("fills in an example question and goes to the number plate", () => {
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Has the mileage ever gone down?" }));

    expect(screen.getByLabelText("Your question (optional)")).toHaveValue(
      "Has the mileage ever gone down?",
    );
    expect(screen.getByLabelText("Number plate")).toHaveFocus();
  });

  it("shows a sample result, marked as a sample, whose pins open its fault cards", () => {
    render(<Home />);
    const sample = screen.getByRole("region", { name: /^Sample result: worth a look/ });
    expect(sample).toHaveTextContent("not a real car.");

    const tyre = within(sample).getByRole("button", {
      name: /rear tyre.*Advisory/is,
      expanded: false,
    });
    fireEvent.click(within(sample).getByRole("button", { name: /Inspect MOT defect 2/ }));
    expect(tyre).toHaveAttribute("aria-expanded", "true");
  });

  it("uses no internal names or shortened law names", () => {
    const { container } = render(<Home />);
    expect(container.textContent).not.toMatch(
      /JEV|AG-UI|\bAPIs?\b|\bagents?\b|deterministic|copilot|CRA|\bs\.\d|verif/i,
    );
  });

  it("lists the cars checked since the page opened", async () => {
    await startCheck(SAMPLE_AUDIT);
    fireEvent.click(screen.getByRole("button", { name: /back|home/i }));

    expect(screen.getByRole("heading", { name: "Cars you checked" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "YP17KRI" }));
    expect(screen.getByRole("button", { name: "Check this car" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Checking the records for YP17KRI...");
    expect(await screen.findByText("Vehicle check summary")).toBeInTheDocument();
  });

  const SOURCE = {
    unknown: /Each result says where its records come from\./,
    real: /The records come from DVLA and DVSA\./,
    sample: /The cars and their records are made up\./,
  };

  /** The answer to "which cars are made up?": a list, or null for a failed request. */
  function answerSampleCars(answer: () => Promise<string[] | null>) {
    mockApiFetch();
    return vi.spyOn(api, "GET").mockImplementation(async () => {
      const plates = await answer();
      return { data: plates ? { plates } : undefined } as never;
    });
  }

  it("says when only made-up cars are available, and checks one with a single press", async () => {
    answerSampleCars(() => Promise.resolve(["YP17 KRI", "MK15 CLI"]));
    render(<Home />);
    expect(await screen.findByText("This demo has made-up cars only.")).toBeInTheDocument();
    expect(screen.getByText(SOURCE.sample)).toBeInTheDocument();
    expect(screen.queryByText(SOURCE.real)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try YP17 KRI" }));
    expect(await screen.findByText("Vehicle check summary")).toBeInTheDocument();
  });

  it("names DVLA and DVSA only once it knows that real records are used", async () => {
    let answer: (plates: string[]) => void = () => {};
    answerSampleCars(() => new Promise((resolve) => (answer = resolve)));
    render(<Home />);
    expect(screen.getByText(SOURCE.unknown)).toBeInTheDocument();
    expect(screen.queryByText(SOURCE.real)).not.toBeInTheDocument();
    answer([]);
    expect(await screen.findByText(SOURCE.real)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Try / })).not.toBeInTheDocument();
  });

  it("keeps what it knows about made-up cars when a later answer fails", async () => {
    let asked = 0;
    let failed = false;
    answerSampleCars(async () => {
      if (++asked === 1) return ["YP17 KRI"];
      failed = true;
      return null;
    });
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Home />
      </Activity>
    );
    const { rerender } = render(page("visible"));
    await screen.findByText(SOURCE.sample);
    rerender(page("hidden"));
    rerender(page("visible"));
    await waitFor(() => expect(failed).toBe(true));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.getByText(SOURCE.sample)).toBeInTheDocument();
  });

  it("makes no claim about the records when the answer fails", async () => {
    const asked = answerSampleCars(() => Promise.reject(new TypeError("offline")));
    render(<Home />);
    await waitFor(() => expect(asked).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.getByText(SOURCE.unknown)).toBeInTheDocument();
    expect(screen.queryByText(SOURCE.real)).not.toBeInTheDocument();
  });

  it("can check again after someone leaves the page during a check and comes back", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Home />
      </Activity>
    );
    const { rerender } = render(page("visible"));
    fireEvent.change(screen.getByLabelText("Number plate"), { target: { value: "YP17 KRI" } });
    fireEvent.click(screen.getByRole("button", { name: "Check this car" }));
    expect(screen.getByRole("button", { name: "Check this car" })).toBeDisabled();

    rerender(page("hidden"));
    rerender(page("visible"));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Check this car" })).toBeEnabled(),
    );
  });

  describe("bringing follow-ups into view", () => {
    const original = Element.prototype.scrollIntoView;
    let shown: string[] = [];

    beforeEach(() => {
      shown = [];
      Element.prototype.scrollIntoView = function (this: Element) {
        const question = this.textContent.includes("Has it failed before?");
        if (!question) return;
        const answered = this.querySelector('[data-testid="page1-assistant-turn"]') !== null;
        shown.push(answered ? "answer" : "wait");
      };
    });
    afterEach(() => {
      Element.prototype.scrollIntoView = original;
    });

    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Home />
      </Activity>
    );

    async function askFollowUp() {
      const box = await screen.findByLabelText("Ask a follow-up question");
      fireEvent.change(box, { target: { value: "Has it failed before?" } });
      fireEvent.submit(box.closest("form")!);
    }

    function checkCar() {
      fireEvent.change(screen.getByLabelText("Number plate"), { target: { value: "YP17 KRI" } });
      fireEvent.click(screen.getByRole("button", { name: "Check this car" }));
    }

    it("shows the wait, then the answer, and coming back does not move the page", async () => {
      mockApiFetch();
      const { rerender } = render(page("visible"));
      checkCar();
      await askFollowUp();
      await waitFor(() => expect(shown).toEqual(["wait", "answer"]));

      rerender(page("hidden"));
      rerender(page("visible"));
      await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
      expect(shown).toEqual(["wait", "answer"]);
    });

    it("shows the wait again when a topic is chosen for the same question", async () => {
      const respond = mockApiFetch().getMockImplementation()!;
      let runs = 0;
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        const response = await respond(input, init);
        const url = input instanceof Request ? input.url : String(input);
        if (!url.endsWith("/api/v1/assistant/stream") || ++runs > 1) return response;
        const run = (await response.json()) as object;
        return new Response(JSON.stringify({ ...run, status: "TopicNeeded" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      });
      render(page("visible"));
      checkCar();
      await askFollowUp();
      const choices = await screen.findByRole("group", { name: "What do you need help with?" });
      const before = shown.filter((what) => what === "wait").length;
      fireEvent.click(within(choices).getByRole("button", { name: "Car history and MOT" }));
      await waitFor(() => expect(shown.at(-1)).toBe("answer"));
      expect(shown.filter((what) => what === "wait")).toHaveLength(before + 1);
    });
  });

  it("defaults to dark theme, toggles to light, and persists the choice", () => {
    render(<Home />);

    const [toggleButton] = screen.getAllByRole("button", { name: "Switch to light theme" });
    expect(toggleButton).toBeDefined();
    fireEvent.click(toggleButton!);

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(window.localStorage.getItem("kerbscope-theme")).toBe("light");
  });
});
