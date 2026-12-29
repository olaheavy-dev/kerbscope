import type { ComponentType } from "react";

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
  size = "usual",
}: {
  Icon: ComponentType<{ className?: string }>;
  size?: keyof typeof SIZES;
}) {
  return (
    <span
      data-icon-tile
      className={`bg-cta-bg text-cta-ink grid shrink-0 place-items-center rounded-md forced-colors:border ${SIZES[size].tile}`}
    >
      <Icon className={SIZES[size].icon} />
    </span>
  );
}
