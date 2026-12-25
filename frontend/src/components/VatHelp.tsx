import type { ReactNode } from "react";

import { ChevronDownIcon } from "@/components/Icons";

function OfficialLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="text-text-link inline-flex min-h-11 items-center text-base underline underline-offset-4"
    >
      {children}
    </a>
  );
}

const TITLE = "VAT on a garage quote";

/** Open on the page. In the chat it is closed, so that the form stays short. */
export function VatHelp({ inChat = false }: { inChat?: boolean }) {
  const content = (
    <>
      <ul className="text-text-secondary flex list-disc flex-col gap-2 pl-5 text-base leading-relaxed">
        <li>The standard rate is 20%. We use it for every line that has VAT.</li>
        <li>An MOT fee can have no VAT.</li>
        <li>Only a garage that is registered for VAT can charge it.</li>
      </ul>
      <div className="flex flex-wrap gap-x-6">
        <OfficialLink href="https://www.gov.uk/check-uk-vat-number">
          Check a VAT number, on GOV.UK
        </OfficialLink>
        <OfficialLink href="https://www.gov.uk/charge-reclaim-record-vat">
          Who can charge VAT, on GOV.UK
        </OfficialLink>
        <OfficialLink href="https://www.gov.uk/guidance/vat-guide-notice-700">
          VAT rules, with MOT fees at 25.4, on GOV.UK
        </OfficialLink>
      </div>
    </>
  );
  if (inChat) {
    return (
      <details className="group">
        <summary className="text-text-primary flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-base font-semibold [&::-webkit-details-marker]:hidden">
          {TITLE}
          <ChevronDownIcon className="text-text-secondary h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="flex flex-col gap-3 pt-1">{content}</div>
      </details>
    );
  }
  return (
    <section aria-labelledby="vat-help" className="flex flex-col gap-3">
      <h2 id="vat-help" className="text-text-primary text-xl font-bold">
        {TITLE}
      </h2>
      {content}
    </section>
  );
}
