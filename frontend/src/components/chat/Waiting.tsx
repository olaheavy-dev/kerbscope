import { DrivingCar } from "@/components/chat/DrivingCar";

const SHAPE_CLASS = "bg-border-primary animate-pulse rounded-md motion-reduce:animate-none";

/** A moving car and what we are doing. Every wait in the chat looks like this. */
export function Waiting({ title, text, testId }: { title: string; text: string; testId?: string }) {
  return (
    // The words go beside the car only where this box is wide enough: a large window can have two narrow columns.
    <div data-testid={testId} className="@container">
      <div className="bg-bg-tertiary flex flex-col items-center gap-3 rounded-md p-4 text-center @md:flex-row @md:gap-6 @md:p-5 @md:text-left">
        <DrivingCar className="h-auto w-44 max-w-full shrink-0" />
        <div className="min-w-0">
          <p className="text-text-primary text-base font-bold">{title}</p>
          <p className="text-text-secondary mt-0.5 text-base">{text}</p>
        </div>
      </div>
    </div>
  );
}

/**
 * While we get a car's records: grey shapes too, where its MOT items will be. The number plate is in the
 * box, so the words here do not repeat it. A screen reader hears it from the chat's status.
 */
export function CarWaiting() {
  return (
    <div data-testid="car-waiting" className="flex flex-col gap-3">
      <Waiting title="Checking this car's records" text="MOT history, mileage, tax and recalls." />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className={`h-14 ${SHAPE_CLASS}`} />
        <div className={`h-14 max-sm:hidden ${SHAPE_CLASS}`} />
      </div>
    </div>
  );
}
