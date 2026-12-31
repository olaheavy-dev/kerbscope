import { type AnswerTone, HEADLINES, type Rule, RULES } from "@/lib/vehicles/buyerAnswer";
import { plainName } from "@/lib/vehicles/carName";
import { todayInUk } from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";

import type { SavedAnswerItem, SavedCarItem } from "./calls";
import { shortAnswerWords } from "./shortAnswer";
import { MY_CARS } from "./words";

export interface SavedCard {
  plate: string;
  name: string | null;
  /** The person saved the car itself, and not only answers about it. */
  isSavedCar: boolean;
  /** Our answer on the day of the check, or null when none was kept. */
  answer: { tone: AnswerTone; headline: string } | null;
  /** Only for a saved car. */
  mot: { text: string; hasEnded: boolean } | null;
  checked: string | null;
  answers: number;
  picture: { make: string; model: string; archetype: string; colour: string | null } | null;
}

/** "YP17KRI" as "YP17 KRI". The API keeps a plate without its space. Another style stays as it is. */
export const spacedPlate = (plate: string) =>
  plate.replace(/^([A-Z]{2}\d{2})\s?([A-Z]{3})$/, "$1 $2");

const known = (name: string | null) =>
  name && !/^unknown$/i.test(name.trim()) ? plainName(name.trim()) : null;

const isBeforeMot = (code: string) => RULES.slice(0, RULES.indexOf("mot")).includes(code as Rule);

/** What a card in My cars says. The words come from what is saved and from today's date, and no AI writes any. */
export function cardOf(item: SavedCarItem, today = todayInUk()): SavedCard {
  const { checkedOn, motExpiryDate } = item;
  const isSavedCar = checkedOn !== null;
  const hasEnded = motExpiryDate !== null && motExpiryDate < today;
  const words = shortAnswerWords(item.shortAnswer);
  return {
    plate: spacedPlate(item.registrationNumber),
    name: [known(item.make), known(item.model)].filter(Boolean).join(" ") || null,
    isSavedCar,
    // The answer was right on the day of the check. Once the MOT has ended, a new check would say so first, before
    // everything that comes after it in the order of `RULES`.
    answer: words && hasEnded && !isBeforeMot(item.shortAnswer!.code) ? HEADLINES.mot : words,
    mot: !isSavedCar
      ? null
      : {
          text: !motExpiryDate
            ? MY_CARS.noMotDate
            : `${hasEnded ? "MOT ended on" : "MOT until"} ${formatDate(motExpiryDate)}`,
          hasEnded,
        },
    checked: checkedOn ? `Checked ${formatDate(checkedOn)}` : null,
    answers: Number(item.savedAnswers),
    picture: isSavedCar
      ? {
          make: item.make ?? "",
          model: item.model ?? "",
          archetype: item.bodyArchetype ?? "",
          colour: item.colour,
        }
      : null,
  };
}

export interface SavedConversation {
  /** Null for an answer from before conversations had an id. It goes only with its car. */
  id: string | null;
  /** Oldest first, as in the chat. */
  answers: SavedAnswerItem[];
}

/** The answers by conversation, the one with the newest answer first. */
export function conversationsOf(answers: readonly SavedAnswerItem[]): SavedConversation[] {
  const byTime = answers.toSorted((a, b) => Date.parse(a.askedAt) - Date.parse(b.askedAt));
  const found = new Map<string | null, SavedAnswerItem[]>();
  for (const answer of byTime) {
    const list = found.get(answer.conversationId);
    if (list) list.push(answer);
    else found.set(answer.conversationId, [answer]);
  }
  const newest = ({ answers: list }: SavedConversation) => Date.parse(list.at(-1)!.askedAt);
  return [...found]
    .map(([id, list]) => ({ id, answers: list }))
    .sort((a, b) => newest(b) - newest(a));
}
