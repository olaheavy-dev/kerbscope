import { describe, expect, it } from "vitest";
import type { AgentRunResult } from "@/lib/vehicles/auditClient";
import { answerTitle, howItWasMade } from "./topics";

const result = (
  change: Partial<AgentRunResult> = {},
  reasonCode = "ai-chosen",
): AgentRunResult => ({
  runId: "1",
  handoff: {
    fromAgent: "Kerbscope Orchestrator",
    toAgent: "Kerbscope UK Consumer Rights Specialist",
    toAgentId: "consumer-rights-specialist",
    intent: "uk-consumer-rights",
    reasonCode,
  },
  status: "Completed",
  summary: "",
  effectiveTools: [],
  toolReceipts: [
    { toolName: "verify_cra_eligibility", succeeded: true, summary: "", executedAt: "" },
    { toolName: "search_uk_knowledge", succeeded: false, summary: "", executedAt: "" },
  ],
  citations: [],
  requiresHumanApproval: false,
  approvalNote: null,
  events: [],
  draftLetter: null,
  synthesisMode: "llm-anthropic",
  modelId: "claude-haiku-4-5",
  ...change,
});

describe("howItWasMade", () => {
  it("says what the AI did and what code did", () => {
    expect(howItWasMade(result())).toEqual([
      "AI read your question and chose the topic: Your rights.",
      "Checks done: dates for your buyer rights.",
      "AI (claude-haiku-4-5) chose which facts to show. Fixed rules put this answer together. AI did not write it.",
    ]);
  });

  it("does not credit an AI that did nothing", () => {
    const steps = howItWasMade(
      result({ synthesisMode: "deterministic-fallback", modelId: null }, "topic-chosen"),
    );
    expect(steps[0]).toBe("You chose the topic: Your rights.");
    expect(steps.at(-1)).toBe("Fixed rules put this answer together. AI did not write it.");
  });

  it("names the records in one line, and a record that gave nothing in another", () => {
    const receipt = (toolName: string, succeeded: boolean) => ({
      toolName,
      succeeded,
      summary: "",
      executedAt: "",
    });
    const steps = howItWasMade(
      result({
        toolReceipts: [
          receipt("dvla_ves_lookup", true),
          receipt("dvsa_mot_history", true),
          receipt("verify_mileage_and_ulez", false),
        ],
      }),
    );
    expect(steps).toContain("Records used: DVLA vehicle record, DVSA MOT history.");
    expect(steps).toContain("No result from: mileage and ULEZ.");
  });

  it("says that another check was done only when it was", () => {
    const steps = (succeeded: boolean) =>
      howItWasMade(
        result({
          toolReceipts: [{ toolName: "new_tool", succeeded, summary: "", executedAt: "" }],
        }),
      );
    expect(steps(true)).toContain("Another check was done.");
    expect(steps(false).join(" ")).not.toContain("Another check");
  });

  it("never shows a developer name, even for a check or a specialist it does not know", () => {
    const unknown = result({
      handoff: { ...result().handoff, toAgentId: "new-agent" },
      toolReceipts: [{ toolName: "new_tool", succeeded: true, summary: "", executedAt: "" }],
    });
    expect(answerTitle(unknown)).toBe("Answer");
    expect(howItWasMade(unknown).join(" ")).not.toMatch(/_|agent|specialist|verified/i);
  });
});
