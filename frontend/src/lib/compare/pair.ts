import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

/** The two cars to compare. */
export type CarPair = readonly [VehicleAuditResponse, VehicleAuditResponse];
