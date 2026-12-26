import { useCallback, useEffect, useState } from "react";
import {
  VehicleAuditError,
  fetchVehicleAudit,
  type VehicleAuditResponse,
} from "@/lib/vehicles/auditClient";

/** One car's records, and what to say when they do not come. */
export function useCarAudit(plate: string) {
  const [audit, setAudit] = useState<VehicleAuditResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    fetchVehicleAudit(plate, controller.signal)
      .then((result) => {
        setAudit(result);
        setErrorMessage(null);
        setIsLoading(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setAudit(null);
        // The same wrong plate gives the same answer, so only other problems get "Try again".
        const isPlateWrong =
          error instanceof VehicleAuditError && [400, 404].includes(error.status);
        setCanRetry(!isPlateWrong);
        setErrorMessage(
          error instanceof VehicleAuditError
            ? error.message
            : "We could not check this car just now. Try again in a few minutes.",
        );
        setIsLoading(false);
      });

    return () => controller.abort();
  }, [plate, attempt]);

  const tryAgain = useCallback(() => {
    setIsLoading(true);
    setAttempt((count) => count + 1);
  }, []);

  return { audit, isLoading, errorMessage, canRetry, attempt, tryAgain };
}
