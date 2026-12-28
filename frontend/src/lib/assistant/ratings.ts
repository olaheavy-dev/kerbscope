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

export interface Saved {
  isSaved: boolean;
  /** The API's words for a visitor who has rated enough today (#62). */
  refusal?: string;
}

/** Saves the rating. The id goes in the body, never in the address. */
export async function saveRating(rating: Rating): Promise<Saved> {
  try {
    const { response, error } = await api.POST("/v1/assistant/ratings", {
      body: rating,
      signal: AbortSignal.timeout(LONGEST_WAIT_MS),
    });
    if (response.ok) return { isSaved: true };
    // Only a limit for this visitor says how long to wait.
    const isLimit = response.status === 429 && response.headers.has("retry-after");
    const words = (error as { error?: string } | undefined)?.error;
    return { isSaved: false, refusal: isLimit ? words : undefined };
  } catch {
    return { isSaved: false };
  }
}
