import { api } from "@/lib/api/browser";
import type { components } from "@/lib/api/schema";

export type Rating = components["schemas"]["AnswerRatingRequest"];
export type RatingReason = components["schemas"]["RatingReason"];

export const REASONS: readonly { reason: RatingReason; label: string }[] = [
  { reason: "NotAnswered", label: "It did not answer my question" },
  { reason: "LooksWrong", label: "Something looks wrong" },
  { reason: "HardToUnderstand", label: "It was hard to understand" },
  { reason: "Missing", label: "Something is missing" },
];

/** The person can press again when this is false, so a save that hangs must end. */
const LONGEST_WAIT_MS = 15_000;

/** True when the rating was saved. The id goes in the body, never in the address. */
export async function saveRating(rating: Rating): Promise<boolean> {
  try {
    const { response } = await api.POST("/v1/assistant/ratings", {
      body: rating,
      signal: AbortSignal.timeout(LONGEST_WAIT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}
