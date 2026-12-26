import { DrivingCar } from "@/components/chat/DrivingCar";

const SHAPE_CLASS = "bg-border-primary animate-pulse rounded-md motion-reduce:animate-none";

/**
 * While we get a car's records: a moving car, and grey shapes where its MOT items will be. The number plate
 * is in the box above, so the words here do not repeat it. A screen reader hears it from the chat's status.
 */
export function CarWaiting() {
  return (
    <div data-testid="car-waiting" className="flex flex-col gap-3">
      <div className="bg-bg-tertiary flex flex-col items-center gap-3 rounded-md p-4 text-center sm:flex-row sm:gap-6 sm:p-5 sm:text-left">
        <DrivingCar className="h-auto w-44 max-w-full shrink-0" />
        <div className="min-w-0">
          <p className="text-text-primary text-base font-bold">Checking this car&apos;s records</p>
          <p className="text-text-secondary mt-0.5 text-base">
            MOT history, mileage, tax and recalls.
          </p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className={`h-14 ${SHAPE_CLASS}`} />
        <div className={`h-14 max-sm:hidden ${SHAPE_CLASS}`} />
      </div>
    </div>
  );
}
