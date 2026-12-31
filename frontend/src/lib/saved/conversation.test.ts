import type { Outcome, SealedAnswer } from "./calls";
import { inCalls, notIncluded, saveInCalls } from "./conversation";

const answer = (n: number, summary = "Yes.") => ({ runId: `run-${n}`, summary }) as SealedAnswer;
const many = (count: number, summary?: string) =>
  Array.from({ length: count }, (_, n) => answer(n, summary));

it("sends at most 10 answers and 60,000 bytes in a call, in their order", () => {
  expect(inCalls([])).toEqual([]);
  for (const [count, letters] of [
    [1, 1],
    [10, 1],
    [23, 1],
    [23, 20_000],
    // £ is two bytes.
    [9, 14_000],
    // One that is too large alone still goes, and the API says what is wrong.
    [3, 70_000],
  ] as const) {
    const answers = many(count, "£".repeat(letters));
    const calls = inCalls(answers);
    expect(calls.flat()).toEqual(answers);
    for (const call of calls) {
      expect(call.length).toBeLessThanOrEqual(10);
      if (call.length > 1)
        expect(new TextEncoder().encode(JSON.stringify(call)).byteLength).toBeLessThan(60_100);
    }
  }
  expect(inCalls(many(23)).map((call) => call.length)).toEqual([10, 10, 3]);
});

it("says what is saved after each call, and stops at a refusal", async () => {
  const saved: string[] = [];
  const outcomes: Outcome<null>[] = [
    { kind: "done", data: null },
    { kind: "refused", words: "No.", status: 409 },
  ];
  const save = vi.fn(async () => outcomes.shift()!);
  const outcome = await saveInCalls("id", many(25), save, (ids) => saved.push(...ids));
  expect(outcome).toMatchObject({ kind: "refused" });
  expect(save).toHaveBeenCalledTimes(2);
  expect(saved).toEqual(many(10).map(({ runId }) => runId));
});

it("names what the page made itself, once each", () => {
  expect(notIncluded([])).toBeNull();
  expect(notIncluded(["similar"])).toBe("Not included: similar cars.");
  expect(notIncluded(["recalls", "similar", "recalls", "quote"])).toBe(
    "Not included: safety recalls, similar cars and the garage quote.",
  );
});
