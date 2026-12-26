import { useSyncExternalStore } from "react";

import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

export type CarPair = readonly [VehicleAuditResponse, VehicleAuditResponse];

// It stays in this tab's memory, so a plate never goes into an address or into storage.
let pair: CarPair | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setCarPair(next: CarPair | null): void {
  pair = next;
  listeners.forEach((listener) => listener());
}

/** The two cars to compare. Null after a reload, because nothing is saved. */
export const useCarPair = (): CarPair | null =>
  useSyncExternalStore(
    subscribe,
    () => pair,
    () => null,
  );
