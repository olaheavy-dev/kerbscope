"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import exampleCar from "@/assets/example-car.webp";
import { VEHICLE_CUTOUT_IMAGE_CLASS } from "@/lib/vehicles/vehicleAssets";

/**
 * The car at the top of the home page, which is also the example for "Follow one fault" (#375). It is a changed copy
 * of our own Fiesta picture: only the front left brake disc is marked. The places below are the disc in that file.
 */
export function ExampleCar() {
  const [isMissing, setIsMissing] = useState(false);
  const pictureRef = useRef<HTMLImageElement>(null);
  // With `onError`, next/image asks for the picture a second time once the page is ready. This does not.
  useEffect(() => {
    const picture = pictureRef.current;
    if (!picture) return;
    const onError = () => setIsMissing(true);
    picture.addEventListener("error", onError);
    // It can fail before this code runs. `decode` says so, and a good picture passes.
    if (picture.complete && picture.naturalWidth === 0 && picture.currentSrc)
      picture.decode?.().catch(onError);
    return () => picture.removeEventListener("error", onError);
  }, []);
  // The chat works without it, and a label on an empty space says nothing.
  if (isMissing) return null;
  return (
    <div className="relative mx-auto w-full max-w-64 lg:max-w-none">
      <Image
        ref={pictureRef}
        src={exampleCar}
        width={800}
        height={405}
        alt="An example car, with its front left brake disc marked in amber."
        // It is in view from the start, but the code of the chat comes first.
        loading="eager"
        fetchPriority="low"
        sizes="(min-width: 1024px) 28rem, 60vw"
        className={VEHICLE_CUTOUT_IMAGE_CLASS}
      />
      <span
        aria-hidden="true"
        className="bg-status-warning absolute top-[40%] left-[52.3%] h-[27.5%] w-[2.5px] -translate-x-1/2"
      />
      <span className="bg-status-warning text-text-inverse border-bg-primary absolute top-[44%] left-[52.3%] -translate-x-1/2 -translate-y-full rounded-sm border-2 px-2 py-0.5 text-sm leading-tight font-bold whitespace-nowrap">
        Example
      </span>
      {/* Where the line to the tester's words starts: under the marked wheel. */}
      <span
        aria-hidden="true"
        data-line="car"
        className="absolute bottom-0 left-[52.3%] h-px w-px -translate-x-1/2"
      />
    </div>
  );
}
