"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

import type { Coat } from "@/components/car3d/paint";

type PaintedCarProps = Omit<
  ImageProps,
  "src" | "width" | "height" | "className" | "onLoad" | "style"
> & {
  picture: { src: string; width: number; height: number };
  /** The address of the file that says where the paint is. */
  paintArea: string;
  coat: Coat;
  /** For the box round the picture: a shadow, or a width. */
  className?: string;
};

const EDGE_CLASS = {
  light: "drop-shadow-[0_0_1px_var(--color-edge-dark-paint)]",
  dark: "drop-shadow-[0_0_1px_var(--color-edge-pale-paint)]",
} as const;

/**
 * A checked car in the colour that DVLA records (#383). The picture is grey, and the colour lies over it only where the
 * paint is. When that second file does not load, CSS hides the whole colour, so the car stays grey and is never half
 * painted (https://www.w3.org/TR/css-masking-1/#the-mask-image).
 */
export function PaintedCar({
  picture,
  paintArea,
  coat,
  className = "",
  alt,
  ...image
}: PaintedCarProps) {
  // Without the picture, the colour alone would be a flat shape of a car.
  const [shown, setShown] = useState<string | null>(null);
  return (
    <span className={`block ${className}`}>
      <span className={`relative isolate block ${coat.edge ? EDGE_CLASS[coat.edge] : ""}`}>
        <Image
          {...image}
          src={picture.src}
          width={picture.width}
          height={picture.height}
          alt={alt}
          onLoad={() => setShown(picture.src)}
          className="h-auto w-full"
        />
        {/* It is there but hidden from the start, so that both files load together. */}
        <span
          aria-hidden="true"
          data-testid="car-paint"
          // Forced colours and most printers leave a background out, and the words speak of the paint.
          className="pointer-events-none absolute inset-0 forced-color-adjust-none [print-color-adjust:exact]"
          style={{
            visibility: shown === picture.src ? "visible" : "hidden",
            backgroundColor: coat.shade,
            mixBlendMode: coat.blend,
            opacity: coat.strength,
            maskImage: `url("${paintArea}")`,
            maskSize: "100% 100%",
          }}
        />
      </span>
    </span>
  );
}
