import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { CHIP_CLASS } from "@/components/chat/ChatCards";
import { sendToChat, type ToolTopic } from "@/lib/chat/handoff";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

const TOOLS: readonly { topic: ToolTopic; label: string }[] = [
  { topic: "Quote", label: "Check a garage quote" },
  { topic: "Rights", label: "I bought it and it has a fault" },
  { topic: "Letter", label: "Write a letter" },
];

/** One box that goes on in the chat, which already knows this car. */
export function AskAboutCar({ audit }: { audit: VehicleAuditResponse }) {
  const router = useRouter();
  const [text, setText] = useState("");

  function ask(event: FormEvent) {
    event.preventDefault();
    const question = text.trim();
    if (!question) return;
    setText("");
    sendToChat({ audit, question });
    router.push("/");
  }

  return (
    <section
      aria-labelledby="ask-about-car"
      className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5"
    >
      <div>
        <h2 id="ask-about-car" className="text-text-primary text-xl font-bold">
          Ask about this car
        </h2>
        <p className="text-text-secondary mt-1 text-base leading-relaxed">
          This opens the chat, which already knows this car.
        </p>
      </div>
      <form onSubmit={ask} className="flex gap-2.5">
        <input
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Your question about this car"
          placeholder="Is the mileage normal?"
          maxLength={1000}
          className="border-border-secondary bg-bg-primary text-text-primary placeholder:text-text-secondary min-h-12 min-w-0 flex-1 rounded-md border px-3 text-base"
        />
        <button
          type="submit"
          className="bg-cta-bg text-cta-ink hover:bg-cta-hover min-h-12 cursor-pointer rounded-md px-5 text-base font-bold"
        >
          Ask
        </button>
      </form>
      <div className="flex flex-wrap gap-2">
        {TOOLS.map(({ topic, label }) => (
          <button
            key={topic}
            type="button"
            onClick={() => {
              sendToChat({ audit, topic });
              router.push("/");
            }}
            className={CHIP_CLASS}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
