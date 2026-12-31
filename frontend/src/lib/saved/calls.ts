import { api } from "@/lib/api/browser";
import type { components } from "@/lib/api/schema";
import { OTHER_ACCOUNT } from "@/lib/signIn/paths";

import { accountHeaders, noteSignedOut, onOtherAccount } from "./person";
import { FAILED } from "./words";

type Schemas = components["schemas"];
export type SealedAnswer = Schemas["SealedAnswer"];
export type SavedCarItem = Schemas["SavedCarItem"];
export type SavedAnswerItem = Schemas["SavedAnswerItem"];
export type SavedCars = { cars: SavedCarItem[]; hasMore: boolean; answersWithNoCar: number };
export type SavedAnswers = { answers: SavedAnswerItem[]; hasMore: boolean };

/**
 * What came of a call. "signed-out" is only for a person who is not signed in: our web server says it, and never for
 * a token that our API refused (src/app/api/[...path]/route.ts).
 */
export type Outcome<Data> =
  | { kind: "done"; data: Data }
  | { kind: "signed-out" }
  /** Words to show as they are: ours, or the API's own about a limit or a wrong plate. */
  | { kind: "refused"; words: string; status: number };

type Reply<Data> = { data?: Data; error?: unknown; response: Response };

/** The API's sentence, only where it is about what the person can change. A failure gets our own words. */
function wordsOf(error: unknown, status: number, failed: string): string {
  const { error: words } = (error ?? {}) as { error?: unknown };
  return status < 500 && typeof words === "string" && words ? words : failed;
}

async function outcome<Sent, Data>(
  call: Promise<Reply<Sent>>,
  failed: string,
  read: (sent: Sent | undefined) => Data,
): Promise<Outcome<Data>> {
  try {
    const { data, error, response } = await call;
    const { status } = response;
    if (response.ok) return { kind: "done", data: read(data) };
    if (status === 401) {
      noteSignedOut();
      return { kind: "signed-out" };
    }
    if (status === OTHER_ACCOUNT) {
      onOtherAccount();
      return { kind: "refused", words: FAILED.otherAccount, status };
    }
    return { kind: "refused", words: wordsOf(error, status, failed), status };
  } catch {
    // No connection, or an answer that we cannot read.
    return { kind: "refused", words: failed, status: 0 };
  }
}

/** For an answer that must have a body. */
function needed<Data>(sent: Data | undefined): Data {
  if (!sent) throw new TypeError("No answer");
  return sent;
}

/** The browser names the car. Our web server adds our short answer (saveCar.ts). */
export const saveCar = (registrationNumber: string) =>
  outcome(
    api.POST("/v1/cases/save-car", { ...accountHeaders(), body: { registrationNumber } }),
    FAILED.save,
    (sent) => ({ keptEarlier: needed(sent).keptEarlier }),
  );

export const saveAnswers = (conversationId: string, answers: SealedAnswer[]) =>
  outcome(
    api.POST("/v1/cases/save-conversation", {
      ...accountHeaders(),
      body: { conversationId, answers },
    }),
    FAILED.save,
    () => null,
  );

export const listCars = () =>
  outcome(api.GET("/v1/cases/list", accountHeaders()), FAILED.load, (sent): SavedCars => {
    const { cars, hasMore, answersWithNoCar } = needed(sent);
    return { cars, hasMore, answersWithNoCar: Number(answersWithNoCar) };
  });

export const openCar = (registrationNumber: string) =>
  outcome(
    api.POST("/v1/cases/open-car", { ...accountHeaders(), body: { registrationNumber } }),
    FAILED.load,
    (sent): SavedAnswers => {
      const { answers, hasMore } = needed(sent);
      return { answers, hasMore };
    },
  );

export const openGeneral = () =>
  outcome(api.GET("/v1/cases/no-car", accountHeaders()), FAILED.load, (sent): SavedAnswers => {
    const { answers, hasMore } = needed(sent);
    return { answers, hasMore };
  });

export const deleteCar = (registrationNumber: string) =>
  outcome(
    api.POST("/v1/cases/delete-car", { ...accountHeaders(), body: { registrationNumber } }),
    FAILED.delete,
    () => null,
  );

export const deleteConversation = (conversationId: string) =>
  outcome(
    api.POST("/v1/cases/delete-conversation", { ...accountHeaders(), body: { conversationId } }),
    FAILED.delete,
    () => null,
  );
