"use client";

import { type ComponentType, useEffect, useState } from "react";

/**
 * The line that joins the steps of "Follow one fault". It loads its code after the chat is ready, because it only
 * decorates. If that code does not load, the page has everything except the line.
 */
export function FaultLine() {
  const [Drawing, setDrawing] = useState<ComponentType | null>(null);
  useEffect(() => {
    let isShown = true;
    import("./FaultLineDrawing").then(
      (loaded) => {
        if (isShown) setDrawing(() => loaded.FaultLineDrawing);
      },
      () => {},
    );
    return () => {
      isShown = false;
    };
  }, []);
  return Drawing ? <Drawing /> : null;
}
