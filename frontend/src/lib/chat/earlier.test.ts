import { earlierFor, topicOf, turnOf, type Asked } from "./earlier";

let turn = 0;
const ask = (question: string, plate?: string): Asked => ({ id: ++turn, question, plate });

/** What goes with a question that comes next. */
const sentWith = (asked: Asked[], plate?: string) => earlierFor(asked, turn + 1, plate);
const words = (asked: Asked[], plate?: string) =>
  sentWith(asked, plate).map(({ question }) => question);

describe("earlierFor", () => {
  it("keeps the last three questions, oldest first", () => {
    expect(sentWith([ask("a"), ask("b"), ask("c"), ask("d")])).toEqual([
      { question: "b" },
      { question: "c" },
      { question: "d" },
    ]);
  });

  it("sends only what comes after a question about another car", () => {
    const asked = [
      ask("no car"),
      ask("first 1", "YP17KRI"),
      ask("second", "MK15CLI"),
      ask("no car again"),
      ask("first 2", "YP17KRI"),
    ];
    expect(words(asked, "YP17KRI")).toEqual(["no car again", "first 2"]);
    expect(words(asked)).toEqual([]);
    expect(words(asked, "MK15CLI")).toEqual([]);
  });

  it("sends only what comes after a turn that is not in the list, at each place", () => {
    const asked = [ask("a"), ask("b"), ask("c"), ask("d")];
    expect(words(asked.toSpliced(3, 1))).toEqual([]);
    expect(words(asked.toSpliced(2, 1))).toEqual(["d"]);
    expect(words(asked.toSpliced(1, 1))).toEqual(["c", "d"]);
    // A question that is asked again goes on from what stood before it.
    expect(earlierFor(asked.slice(0, 2), asked[2]!.id).map(({ question }) => question)).toEqual([
      "a",
      "b",
    ]);
  });

  it("sends the topic, the ids of the facts and the car, and never the answer", () => {
    expect(
      sentWith([{ ...ask("a", "YP17KRI"), topic: "History", factIds: ["mot.latest"] }], "YP17KRI"),
    ).toEqual([
      { question: "a", topic: "History", factIds: ["mot.latest"], registrationNumber: "YP17KRI" },
    ]);
  });

  it("says which question another one was about, by its number in what is sent now", () => {
    const marks = (asked: Asked[]) => sentWith(asked).map(({ goesOnFrom }) => goesOnFrom);
    const start = ask("What does P0420 mean?");
    const chain = [
      start,
      { ...ask("why?"), goesOnFrom: start.id },
      { ...ask("is that bad?"), goesOnFrom: start.id },
    ];

    expect(marks(chain)).toEqual([undefined, 1, 1]);
    // The start is no longer sent, so nothing says what the others were about.
    expect(marks([...chain, ask("new")])).toEqual([undefined, undefined, undefined]);
  });

  it("finds the turn that the answer names, and none for a number that was not sent", () => {
    const asked = [ask("a"), ask("b", "MK15CLI"), ask("c"), ask("d")];
    expect(turnOf(asked, turn + 1, undefined, 1)).toBe(asked[2]!.id);
    expect(turnOf(asked, turn + 1, "MK15CLI", 3)).toBe(asked[3]!.id);
    for (const number of [null, undefined, 0, -1, 3]) {
      expect(turnOf(asked, turn + 1, undefined, number)).toBeUndefined();
    }
  });

  it("sends nothing that the server refuses: no empty words and no more than 1,000 characters", () => {
    const [long, ...rest] = sentWith([ask(" "), ask("x".repeat(1_200))]);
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
