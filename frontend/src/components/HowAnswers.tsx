import { CalendarCheckIcon, CheckIcon, ShieldCheckIcon } from "@/components/Icons";
import { IconTile } from "@/components/IconTile";
import { PAGE_WIDTH_CLASS, SECTION_TITLE_CLASS } from "@/components/PageParts";

const STEPS = [
  {
    Icon: CalendarCheckIcon,
    title: "1. Official records first",
    text: "The car's details come from DVLA, and its MOT tests come from DVSA. Each result says where its records come from.",
  },
  {
    Icon: ShieldCheckIcon,
    title: "2. Then fixed checks",
    text: "Mileage that goes down, the ULEZ rules, the VAT on a quote and the time limits for a faulty car are worked out by fixed rules, the same way each time.",
  },
  {
    Icon: CheckIcon,
    title: "3. AI selects, it does not write",
    text: "If you type a question, AI can choose the topic and which checked facts to show. It does not write the answer.",
  },
];

/** On the home page, and on the About page. */
export function HowAnswers() {
  return (
    <section className={`${PAGE_WIDTH_CLASS} grid gap-6 py-12 lg:grid-cols-2 lg:gap-10 lg:py-16`}>
      <div>
        <h2 className={SECTION_TITLE_CLASS}>How answers are made</h2>
        <p className="text-text-secondary mt-3 max-w-[48ch] text-base leading-relaxed">
          We do not give the car a score, and we do not estimate repair prices. A check of a car
          starts with its official records. A quote or a rights check starts with what you type.
        </p>
      </div>
      <ol className="border-border-primary border-b">
        {STEPS.map(({ Icon, title, text }) => (
          <li key={title} className="border-border-primary flex gap-4 border-t py-5">
            <IconTile Icon={Icon} />
            <div className="flex min-w-0 flex-col gap-1">
              <h3 className="text-text-primary text-lg font-semibold">{title}</h3>
              <p className="text-text-secondary text-base leading-relaxed">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
