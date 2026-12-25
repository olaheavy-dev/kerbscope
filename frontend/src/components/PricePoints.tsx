import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import { pricePoints } from "@/lib/vehicles/buyingPoints";

export const NEWER_TEST_SENTENCE =
  "DVLA knows about a newer MOT that we could not read, so some of this may be out of date.";

/** The recorded faults that a buyer can raise about the price. Nothing recorded shows nothing. */
export function PricePoints({ audit }: { audit: VehicleAuditResponse }) {
  const points = pricePoints(audit);
  if (points.length === 0) return null;

  return (
    <section
      aria-labelledby="price-points"
      className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5"
    >
      <div className="flex flex-col gap-1.5">
        <h2 id="price-points" className="text-text-primary text-xl font-bold">
          When you talk about the price
        </h2>
        <p className="text-text-secondary text-base leading-relaxed">
          These faults are on the latest MOT. If the seller cannot show that they were fixed, it is
          fair to bring them up.
        </p>
      </div>
      <ul className="flex list-disc flex-col gap-3 pl-5">
        {points.map(({ id, text, recorded }) => (
          <li key={id} className="text-text-primary text-base leading-relaxed">
            {text}
            <span className="text-text-secondary block text-sm">{recorded}</span>
          </li>
        ))}
      </ul>
      <p className="text-text-secondary text-sm leading-relaxed">
        {hasUnreadNewerMot(audit) ? `${NEWER_TEST_SENTENCE} ` : ""}
        We do not suggest an amount, because we have no trusted source for repair prices.
      </p>
    </section>
  );
}
