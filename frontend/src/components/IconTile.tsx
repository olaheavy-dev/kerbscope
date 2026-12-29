import type { ComponentType } from "react";

import type { CarPart } from "@/components/partDrawings";
import { PartIcon } from "@/components/PartIcon";

const SIZES = {
  usual: { tile: "h-11 w-11", icon: "h-6 w-6" },
  small: { tile: "h-9 w-9", icon: "h-5 w-5" },
};

/**
 * An icon that leads the eye to a heading: white on the solid blue of the main button. It is square and still,
 * because a button is a pill. A tile that says how something is keeps its own colour (SEVERITY_TILE_CLASS).
 */
export function IconTile({
  Icon,
  part,
  size = "usual",
}: { size?: keyof typeof SIZES } & (
  { Icon: ComponentType<{ className?: string }>; part?: never } | { part: CarPart; Icon?: never }
)) {
  return (
    <span
      data-icon-tile
      className={`bg-cta-bg text-cta-ink grid shrink-0 place-items-center rounded-md forced-colors:border ${SIZES[size].tile}`}
    >
      {part ? (
        <PartIcon part={part} className={SIZES[size].icon} />
      ) : Icon ? (
        <Icon className={SIZES[size].icon} />
      ) : null}
    </span>
  );
}
