import { SEVERITY_TEXT_CLASS } from "@/components/FaultCards";
import { PartIcon } from "@/components/PartIcon";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import { pricePoints } from "@/lib/vehicles/buyingPoints";
import { carPartOf } from "@/lib/vehicles/carParts";
import { severityTone } from "@/lib/vehicles/severity";

export const NEWER_TEST_SENTENCE =
  "DVLA knows about a newer MOT that we could not read, so this may be out of date.";

/** The recorded faults that a buyer can raise about the price. Nothing recorded shows nothing. */
export function PricePoints({ audit }: { audit: VehicleAuditResponse }) {
  const points = pricePoints(audit);
  if (points.length === 0) return null;
  const hasNewerTest = hasUnreadNewerMot(audit);
  const isOne = points.length === 1;

  return (
    <section
      aria-labelledby="price-points"
      className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-4 sm:p-6"
    >
      <div className="flex flex-col gap-1.5">
        <h2 id="price-points" className="text-text-primary text-xl font-bold">
          Negotiating the price
        </h2>
        <p className="text-text-secondary text-base leading-relaxed">
          {hasNewerTest
            ? `${NEWER_TEST_SENTENCE} ${isOne ? "This is" : "These are"} on the latest MOT we could read. `
            : ""}
          If the seller cannot show that{" "}
          {isOne
            ? "this was put right, it is fair to bring it up."
            : "these were put right, it is fair to bring them up."}
        </p>
      </div>
      <ul className="flex flex-col gap-2.5">
        {points.map(({ id, name, part, text, severity, label }) => {
          const look = SEVERITY_TEXT_CLASS[severityTone(severity)];
          return (
            <li key={id} className="text-text-primary flex gap-3 text-base leading-snug">
              <PartIcon
                part={carPartOf({ part, text })}
                className={`h-5.5 w-5.5 shrink-0 ${look}`}
              />
              <span className="min-w-0 break-words">
                {name}
                <span className={`mt-0.5 block text-sm font-bold ${look}`}>{label}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {points.some(({ isSerious }) => isSerious) ? (
        <p className="text-text-primary text-base leading-relaxed">
          Get dangerous and major faults fixed before you buy, whatever the price.
        </p>
      ) : null}
      <p className="text-text-secondary text-sm leading-relaxed">
        We do not suggest an amount, because we have no trusted source for repair prices.
      </p>
    </section>
  );
}
