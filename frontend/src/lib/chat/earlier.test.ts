import { earlierFor, topicOf, turnOf, type Asked } from "./earlier";

let turn = 0;
const ask = (question: string, plate?: string): Asked => ({ id: ++turn, question, plate });

describe("earlierFor", () => {
  it("keeps the last three questions, oldest first", () => {
    expect(earlierFor([ask("a"), ask("b"), ask("c"), ask("d")])).toEqual([
      { question: "b" },
      { question: "c" },
      { question: "d" },
    ]);
  });

  it("leaves out questions about another car, and finds the first car's again", () => {
    const asked = [
      ask("no car"),
      ask("first 1", "YP17KRI"),
      ask("first 2", "YP17KRI"),
      ask("second 1", "MK15CLI"),
      ask("second 2", "MK15CLI"),
      ask("second 3", "MK15CLI"),
    ];
    expect(earlierFor(asked, "YP17KRI").map(({ question }) => question)).toEqual([
      "no car",
      "first 1",
      "first 2",
    ]);
    expect(earlierFor(asked).map(({ question }) => question)).toEqual(["no car"]);
  });

  it("sends the topic, the ids of the facts and the car, and never the answer", () => {
    expect(
      earlierFor(
        [{ ...ask("a", "YP17KRI"), topic: "History", factIds: ["mot.latest"] }],
        "YP17KRI",
      ),
    ).toEqual([
      { question: "a", topic: "History", factIds: ["mot.latest"], registrationNumber: "YP17KRI" },
    ]);
  });

  it("says which question another one was about, by its number in what is sent now", () => {
    const start = ask("What does P0420 mean?");
    const why = { ...ask("why?"), goesOnFrom: start.id };
    const other = ask("another car", "MK15CLI");
    const bad = { ...ask("is that bad?", "YP17KRI"), goesOnFrom: start.id };
    const marks = (asked: Asked[]) =>
      earlierFor(asked, "YP17KRI").map(({ goesOnFrom }) => goesOnFrom);

    expect(marks([start, why, other, bad])).toEqual([undefined, 1, 1]);
    // The start is no longer sent, so nothing says what the others were about.
    expect(marks([start, why, bad, ask("new")])).toEqual([undefined, undefined, undefined]);
    expect(marks([ask("old"), start, why, bad])).toEqual([undefined, 1, 1]);
  });

  it("finds the turn that the answer names, and none for a number that was not sent", () => {
    const asked = [ask("a"), ask("b", "MK15CLI"), ask("c"), ask("d"), ask("e")];
    expect(turnOf(asked, undefined, 1)).toBe(asked[2]!.id);
    expect(turnOf(asked, "MK15CLI", 3)).toBe(asked[4]!.id);
    for (const number of [null, undefined, 0, -1, 4]) {
      expect(turnOf(asked, undefined, number)).toBeUndefined();
    }
  });

  it("sends nothing that the server refuses: no empty words and no more than 1,000 characters", () => {
    const [long, ...rest] = earlierFor([ask(" "), ask("x".repeat(1_200))]);
    expect(rest).toEqual([]);
    expect(long!.question).toHaveLength(1_000);
  });
});

it("knows the topic from the specialist, and none for a reply that checked nothing", () => {
  expect(topicOf("mot-history-analyst")).toBe("History");
  expect(topicOf("mechanic-quote-auditor")).toBe("Quote");
  expect(topicOf("consumer-rights-specialist")).toBe("Rights");
  expect(topicOf("advocate-letter-drafter")).toBe("Letter");
  expect(topicOf("")).toBeUndefined();
});
