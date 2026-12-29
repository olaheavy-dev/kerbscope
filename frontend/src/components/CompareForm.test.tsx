import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Activity, StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { CompareForm } from "@/components/CompareForm";
import {
  fetchVehicleAudit,
  VehicleAuditError,
  type VehicleAuditResponse,
} from "@/lib/vehicles/auditClient";

vi.mock("@/lib/vehicles/auditClient", async (original) => ({
  ...(await original<object>()),
  fetchVehicleAudit: vi.fn(),
}));

const car = (plate: string, model: string) =>
  ({
    vehicle: { registrationNumber: plate, yearOfManufacture: 2017, make: "FORD", model },
  }) as VehicleAuditResponse;
const CARS: Record<string, VehicleAuditResponse> = {
  YP17KRI: car("YP17 KRI", "FIESTA"),
  LD21VWI: car("LD21 VWI", "FOCUS"),
};
const FIESTA = CARS.YP17KRI!;
const fetchCar = vi.mocked(fetchVehicleAudit);

const onCompared = vi.fn();
const models = () =>
  onCompared.mock.lastCall?.[0].map(({ vehicle }: VehicleAuditResponse) => vehicle.model);
const other = () => screen.getByLabelText("The other car's number plate");
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const compare = () => fireEvent.click(screen.getByRole("button", { name: "Compare" }));

beforeEach(() => {
  onCompared.mockReset();
  fetchCar.mockReset().mockImplementation(async (plate) => {
    const found = CARS[plate];
    if (!found) throw new VehicleAuditError("We could not find this car.", 404);
    return found;
  });
});
afterEach(cleanup);

test("puts the other car beside the first", async () => {
  render(<CompareForm onCompared={onCompared} first={FIESTA} samplePlates={[]} />);
  type("The other car's number plate", "ld21 vwi");
  compare();
  await waitFor(() => expect(onCompared).toHaveBeenCalledTimes(1));
  expect(models()).toEqual(["FIESTA", "FOCUS"]);
  expect(fetchCar.mock.calls.map(([plate]) => plate)).toEqual(["LD21VWI"]);
});

// Safari on a Mac gives a pressed button no focus. What is around it gets it (#417).
test.each([
  ["stays on the button", "button", "button", true],
  ["is around the form from the press on, as in Safari", "turn", "turn", true],
  ["goes from the button to the text around the form", "button", "turn", false],
  ["goes to the question box", "button", "box", false],
])("says if the new comparison may take the focus, when it %s", async (_, first, then, takes) => {
  render(
    <>
      <section data-testid="turn" tabIndex={-1}>
        <CompareForm onCompared={onCompared} first={FIESTA} samplePlates={[]} />
      </section>
      <input data-testid="box" />
    </>,
  );
  const focus = (place: string) =>
    (place === "button"
      ? screen.getByRole("button", { name: "Compare" })
      : screen.getByTestId(place)
    ).focus();
  type("The other car's number plate", "ld21 vwi");
  focus(first);
  compare();
  if (then !== first) focus(then);
  await waitFor(() => expect(onCompared).toHaveBeenCalledTimes(1));
  expect(onCompared.mock.lastCall![1]).toBe(takes);
});

test("a plate that fails keeps the first car, and another plate then works", async () => {
  render(<CompareForm onCompared={onCompared} first={FIESTA} samplePlates={[]} />);
  type("The other car's number plate", "AB12 CDE");
  compare();
  expect((await screen.findByRole("alert")).textContent).toBe("We could not find this car.");
  expect(document.activeElement).toBe(other());
  expect(onCompared).not.toHaveBeenCalled();
  type("The other car's number plate", "LD21 VWI");
  expect(screen.queryByRole("alert")).toBeNull();
  compare();
  await waitFor(() => expect(onCompared).toHaveBeenCalledTimes(1));
  expect(fetchCar.mock.calls.map(([plate]) => plate)).toEqual(["AB12CDE", "LD21VWI"]);
});

test.each([
  ["", "Enter a number plate."],
  ["yp17-kri", "Both plates are the same car. Enter another plate."],
])("asks for another plate for %j", (value, problem) => {
  render(<CompareForm onCompared={onCompared} first={FIESTA} samplePlates={[]} />);
  type("The other car's number plate", value);
  compare();
  expect(screen.getByRole("alert").textContent).toBe(problem);
  expect(other().getAttribute("aria-invalid")).toBe("true");
  expect(fetchCar).not.toHaveBeenCalled();
});

test("of two plates, the one that was found stays and is not asked for again", async () => {
  render(<CompareForm onCompared={onCompared} samplePlates={[]} />);
  type("First car's number plate", "AB12 CDE");
  type("Second car's number plate", "LD21 VWI");
  compare();
  await screen.findByRole("alert");
  expect(document.activeElement).toBe(screen.getByLabelText("First car's number plate"));
  expect(screen.getByText("2017 Ford Focus")).toBeTruthy();
  type("First car's number plate", "YP17 KRI");
  compare();
  await waitFor(() => expect(onCompared).toHaveBeenCalled());
  expect(fetchCar.mock.calls.map(([plate]) => plate)).toEqual(["AB12CDE", "LD21VWI", "YP17KRI"]);
});

test("an answer that comes after the person left changes nothing", async () => {
  let answer: (audit: VehicleAuditResponse) => void = () => {};
  fetchCar.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  const { unmount } = render(
    <CompareForm onCompared={onCompared} first={FIESTA} samplePlates={[]} />,
  );
  type("The other car's number plate", "LD21 VWI");
  compare();
  expect(screen.getByRole("status").textContent).toBe("Checking the records for LD21VWI...");
  expect(screen.getByTestId("compare-waiting")).toHaveTextContent(/^Checking /);
  compare();
  expect(fetchCar).toHaveBeenCalledTimes(1);
  unmount();
  await act(async () => answer(CARS.LD21VWI!));
  expect(onCompared).not.toHaveBeenCalled();
});

test("a plate that changes during a check is the one that counts", async () => {
  const answers: Record<string, (found: boolean) => void> = {};
  fetchCar.mockImplementation(
    (plate) =>
      new Promise((resolve, reject) => {
        answers[plate] = (found) =>
          found ? resolve(CARS.LD21VWI!) : reject(new VehicleAuditError("Not found.", 404));
      }),
  );
  render(<CompareForm onCompared={onCompared} first={FIESTA} samplePlates={[]} />);
  type("The other car's number plate", "AB12 CDE");
  compare();
  type("The other car's number plate", "LD21 VWI");
  await act(async () => answers.AB12CDE!(false));
  expect(screen.queryByRole("alert")).toBeNull();
  compare();
  expect(fetchCar).toHaveBeenCalledTimes(2);
  await act(async () => answers.LD21VWI!(true));
  expect(onCompared).toHaveBeenCalledTimes(1);
});

test("a check that stopped on another page can start again", async () => {
  fetchCar.mockReturnValueOnce(new Promise(() => {}));
  const onChecking = vi.fn();
  const page = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <CompareForm
        onCompared={onCompared}
        first={FIESTA}
        samplePlates={[]}
        onChecking={onChecking}
      />
    </Activity>
  );
  const { rerender } = render(page("visible"));
  type("The other car's number plate", "LD21 VWI");
  compare();
  expect(onChecking).toHaveBeenLastCalledWith(true);
  rerender(page("hidden"));
  rerender(page("visible"));
  expect(onChecking).toHaveBeenLastCalledWith(false);
  expect(screen.getByRole("status").textContent).not.toContain("Checking");
  compare();
  await waitFor(() => expect(onCompared).toHaveBeenCalledTimes(1));
});

test("with two boxes, a made-up car fills one and the focus goes to the next", () => {
  render(<CompareForm onCompared={onCompared} samplePlates={["YP17 KRI", "LD21 VWI"]} />);
  const [first, second] = screen.getAllByRole<HTMLInputElement>("textbox");
  fireEvent.click(screen.getByRole("button", { name: "Use YP17 KRI" }));
  expect(first!.value).toBe("YP17 KRI");
  expect(document.activeElement).toBe(second);
  fireEvent.click(screen.getByRole("button", { name: "Use LD21 VWI" }));
  expect(second!.value).toBe("LD21 VWI");
  expect(document.activeElement).toBe(second);
});

test("offers the made-up cars that are not chosen yet", async () => {
  render(
    <CompareForm onCompared={onCompared} first={FIESTA} samplePlates={["YP17 KRI", "LD21 VWI"]} />,
  );
  expect(screen.queryByRole("button", { name: "Compare with YP17 KRI" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Compare with LD21 VWI" }));
  await waitFor(() => expect(onCompared).toHaveBeenCalledTimes(1));
});

test("two typed plates start at once, and a car that is here already is not read again", async () => {
  render(
    <StrictMode>
      <CompareForm
        typed={["YP17KRI", "LD21VWI"]}
        known={[FIESTA]}
        samplePlates={[]}
        onCompared={onCompared}
      />
    </StrictMode>,
  );
  await waitFor(() => expect(onCompared).toHaveBeenCalledTimes(1));
  expect(models()).toEqual(["FIESTA", "FOCUS"]);
  expect(fetchCar.mock.calls.map(([plate]) => plate)).toEqual(["LD21VWI"]);
});

test("of two typed plates, the good one stays when the other fails", async () => {
  render(<CompareForm typed={["AB12CDE", "LD21VWI"]} samplePlates={[]} onCompared={onCompared} />);
  expect((await screen.findByRole("alert")).textContent).toBe("We could not find this car.");
  expect(screen.getByText("2017 Ford Focus")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByLabelText("First car's number plate"));
  type("First car's number plate", "YP17 KRI");
  compare();
  await waitFor(() => expect(models()).toEqual(["FIESTA", "FOCUS"]));
});

test("a typed plate that fails does not take the focus while the person types elsewhere", async () => {
  render(
    <>
      <input aria-label="Ask a question" />
      <CompareForm typed={["YP17KRI", "AB12CDE"]} samplePlates={[]} onCompared={onCompared} />
    </>,
  );
  const question = screen.getByLabelText("Ask a question");
  question.focus();
  await screen.findByRole("alert");
  expect(question).toHaveFocus();
});

test("one typed plate waits for the other, and the focus is in the empty box", () => {
  render(
    <CompareForm typed={["LD21VWI"]} startsFocused samplePlates={[]} onCompared={onCompared} />,
  );
  expect(screen.getByLabelText("First car's number plate")).toHaveValue("LD21VWI");
  expect(screen.getByLabelText("Second car's number plate")).toHaveFocus();
  expect(fetchCar).not.toHaveBeenCalled();
});
