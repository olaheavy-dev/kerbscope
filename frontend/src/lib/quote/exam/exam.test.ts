import { expect, it } from "vitest";

import first from "./first.json";
import fourth from "./fourth.json";
import { type Question, score } from "./score";
import second from "./second.json";
import third from "./third.json";

// Quote lines and MOT items written by someone who had not seen the code. A change that gives fewer
// right answers fails here. When the score goes up, raise the number, so that it cannot go down again.
// Never change an answer in a set to make the code right.
const SETS: [name: string, questions: Question[], right: number, overclaims: string[]][] = [
  ["first", first, 103, []],
  // r089: "H/brake adjust" for a handbrake below its minimum. We say it matches, and the set says unclear.
  ["second", second, 78, ["r089"]],
  ["third", third, 66, []],
  ["fourth", fourth, 62, []],
];

it.each(SETS)("the %s set keeps its score", (_name, questions, right, overclaims) => {
  const { wrong, overclaimed, missed } = score(questions);
  // A failure lists the lines, so that nobody has to look for them.
  const lines = wrong.map(
    ({ id, line, answer, accept }) => `${id} ${line}: ${answer}, not ${accept}`,
  );
  expect(questions.length - wrong.length, lines.join("\n")).toBeGreaterThanOrEqual(right);
  // "Looks like this MOT item" when it is not: the worst mistake for the driver.
  expect(overclaimed.map(({ id }) => id)).toEqual(overclaims);
  // "No match found" when the MOT did record it.
  expect(missed).toEqual([]);
});
