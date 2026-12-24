import { SELECTED_PIN_CLASS, SEVERITY_PIN_CLASS, severityTone } from "@/lib/vehicles/severity";

export interface UnplacedItem {
  id: string;
  number: number;
  severity: string;
  name: string;
}

/** Numbered MOT items that have no one place on the car, listed beside it instead of guessed. */
export function UnplacedPins({
  title,
  items,
  selectedId,
  onSelect,
}: {
  title: string;
  items: readonly UnplacedItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div
      role="group"
      aria-label={title}
      className="text-text-secondary relative z-10 mt-4 flex flex-wrap items-center justify-center gap-2 text-sm"
    >
      <span>{title}:</span>
      {items.map(({ id, number, severity, name }) => (
        <button
          key={id}
          type="button"
          onClick={() => onSelect(id)}
          aria-pressed={id === selectedId}
          aria-label={name}
          className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 font-mono text-xs font-bold shadow-lg ${
            SEVERITY_PIN_CLASS[severityTone(severity)]
          } ${id === selectedId ? SELECTED_PIN_CLASS : ""}`}
        >
          {number}
        </button>
      ))}
    </div>
  );
}
