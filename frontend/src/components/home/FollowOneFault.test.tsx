import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { vi } from "vitest";

import { latestFaults } from "@/lib/vehicles/faults";
import type { MotTestRecord } from "@/lib/vehicles/auditClient";
import { VEHICLE_MODEL_LIBRARY } from "@/lib/vehicles/vehicleAssets";
import { ExampleCar } from "./ExampleCar";
import { FollowOneFault } from "./FollowOneFault";

vi.mock("./FaultLineDrawing", () => {
  throw new Error("This piece of code did not load.");
});

const section = () => screen.getByRole("region", { name: "Follow one fault" });
const DVSA_TEXT = "worn, pitted or scored, but not seriously weakened";

const faultOf = (severity: string) =>
  latestFaults([
    {
      testNumber: "1",
      completedDate: "2026-03-14",
      result: "PASSED",
      defects: [
        { text: `Nearside front brake disc ${DVSA_TEXT}`, severity, zone: "front_left_brake" },
      ],
    } as unknown as MotTestRecord,
  ])[0]!;

it("shows DVSA's own words, with the source beside them", () => {
  render(<FollowOneFault />);
  const words = within(section()).getByText(/^Nearside/);
  expect(words).toHaveTextContent(new RegExp(`^Nearside front brake disc ${DVSA_TEXT}$`));
  expect(within(section()).getByRole("link", { name: "Source: DVSA MOT data" })).toHaveAttribute(
    "href",
    "https://www.data.gov.uk/dataset/c63fca52-ae4c-4b75-bab5-8b4735e1a4c9/anonymised-mot-tests-and-results",
  );
});

it("says that it is an example, and names no plate, make or model", () => {
  const { container } = render(
    <>
      <ExampleCar />
      <FollowOneFault />
    </>,
  );
  expect(within(section()).getByText("Example")).toBeVisible();
  expect(screen.getByRole("img")).toHaveAccessibleName(/^An example car, .*front left brake disc/);
  const all = `${container.textContent} ${screen.getByRole("img").getAttribute("alt")}`;
  for (const { makes, modelTokens } of VEHICLE_MODEL_LIBRARY) {
    // "One" is a model of MINI, and an ordinary word here.
    for (const name of [...makes, ...modelTokens].filter((name) => name !== "one"))
      expect(all).not.toMatch(new RegExp(`\\b${name}\\b`, "i"));
  }
  expect(all).not.toMatch(/\b[A-Z]{2}\d{2} ?[A-Z]{3}\b/);
});

// The page may only say what our own rules say (lib/vehicles/faults.ts).
it.each([
  ["Dangerous", "MOT fail"],
  ["Major", "MOT fail"],
  ["Minor", "Not a fail"],
  ["Advisory", "Not a fail"],
])("puts %s under %s, as our rules do", (grade, group) => {
  render(<FollowOneFault />);
  const list = within(section()).getByRole("list", { name: group });
  expect(within(list).getByText(grade)).toBeVisible();
  expect(faultOf(grade.toUpperCase()).meaning).toMatch(
    group === "MOT fail" ? /^This makes a car fail/ : /^This does not make a car fail/,
  );
});

it("says in words which grade the example has", () => {
  render(<FollowOneFault />);
  expect(within(section()).getByText("Advisory").closest("li")).toHaveTextContent(
    "Advisory, the grade of this fault",
  );
});

it("asks the question that the site asks for this fault, without the date", () => {
  render(<FollowOneFault />);
  const question = faultOf("ADVISORY").question!.replace(/ since [^?]+/, "");
  expect(within(section()).getByText(question)).toBeVisible();
});

it("says exactly what decides, and what AI does", () => {
  render(<FollowOneFault />);
  const words = "Fixed rules decide. AI only helps choose what to show.";
  expect(within(section()).getByText(words)).toBeVisible();
});

it("says what is checked and what is not", () => {
  render(<FollowOneFault />);
  const items = (name: string) =>
    within(within(section()).getByRole("list", { name }))
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent);
  expect(items("Checked")).toEqual(["MOT", "Mileage", "Tax"]);
  expect(items("Not checked")).toEqual(["Money owed", "Theft", "Write-offs"]);
  // The owner chose these words and this place (#527).
  expect(
    within(section()).getByRole("list", { name: "Not checked" }).nextElementSibling,
  ).toHaveTextContent(
    /^Before you pay for a used car, get a check that covers all three from another company\.$/,
  );
});

it("keeps every word when the code for the line does not load", async () => {
  render(<FollowOneFault />);
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(section()).toHaveTextContent("We say what we do not check");
  expect(section().querySelector("svg[data-fault-line]")).toBeNull();
});

it("takes the label away with a picture that did not load", () => {
  render(<ExampleCar />);
  expect(screen.getByText("Example")).toBeVisible();
  fireEvent.error(screen.getByRole("img"));
  expect(screen.queryByText("Example")).toBeNull();
  expect(screen.queryByRole("img")).toBeNull();
});

it("sends nobody to another company when we sell the check ourselves", () => {
  render(<FollowOneFault isPaidOn />);
  expect(within(section()).queryByText(/another company/)).toBeNull();
});
