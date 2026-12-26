import { NumberPlate } from "@/components/NumberPlate";

const SHAPE_CLASS = "bg-border-primary animate-pulse rounded-md motion-reduce:animate-none";

/** While we get a car's records: grey shapes where its card will have the car, the answer and the items. */
export function CarWaiting({ plate }: { plate: string }) {
  return (
    <div data-testid="car-waiting" className="flex flex-col gap-3">
      <div className="bg-bg-tertiary flex flex-wrap items-center gap-4 rounded-md p-4">
        <div className={`h-20 w-36 max-w-full ${SHAPE_CLASS}`} />
        <div className="flex min-w-0 flex-1 basis-40 flex-col items-start gap-2.5">
          <NumberPlate plate={plate} />
          <p className="text-text-primary text-base font-semibold">
            Checking the records for {plate}...
          </p>
          <div className={`h-4 w-4/5 ${SHAPE_CLASS}`} />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className={`h-16 ${SHAPE_CLASS}`} />
        <div className={`h-16 max-sm:hidden ${SHAPE_CLASS}`} />
      </div>
    </div>
  );
}
