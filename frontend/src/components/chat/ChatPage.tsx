"use client";

import {
  type ComponentProps,
  type ReactNode,
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { CompareCard } from "@/components/chat/CompareCard";
import {
  AssistantAnswer,
  CARD_CLASS,
  CHIP_CLASS,
  FailedAnswer,
  FaultAnswer,
  LetterAnswer,
} from "@/components/chat/ChatCards";
import { PartComparison } from "@/components/car3d/PartComparison";
import { CarDetails } from "@/components/chat/CarDetails";
import { CarResult } from "@/components/chat/CarResult";
import { CreditsCard } from "@/components/chat/CreditsCard";
import { CompareForm } from "@/components/CompareForm";
import { QuoteCard, RightsCard } from "@/components/chat/ToolCards";
import { AskBox } from "@/components/chat/AskBox";
import { FinanceCard } from "@/components/chat/FinanceCard";
import { RecallCard } from "@/components/chat/RecallCard";
import { CarWaiting, Waiting } from "@/components/chat/Waiting";
import { ReportCardAnswer } from "@/components/chat/ReportCardAnswer";
import { SimilarCard } from "@/components/chat/SimilarCard";
import { type ReplyTopic, ScopeReply } from "@/components/chat/ScopeReply";
import { Hint } from "@/components/chat/Hint";
import { TourCard } from "@/components/chat/TourCard";
import { SaveCar, SaveConversation } from "@/components/saved/SaveButton";
import { SavedNotice } from "@/components/saved/SavedNotice";
import { type KeptSaves, type SavePlace, useSaving } from "@/components/saved/useSaving";
import { ExampleCar } from "@/components/home/ExampleCar";
import { againName, ErrorBox, LimitBox } from "@/components/ErrorBox";
import { ErrorReference } from "@/components/ErrorReference";
import { SiteFooter } from "@/components/SiteFooter";
import { NumberPlate } from "@/components/NumberPlate";
import { SiteHeader } from "@/components/SiteHeader";
import { spokenAnswer } from "@/lib/assistant/answerCard";
import { isScopeReply, isTopicNeeded, TOPICS, type HelpTopic } from "@/lib/assistant/topics";
import {
  type AgentRunResult,
  AUDIT_FAILED,
  type Failure,
  fetchSamplePlates,
  fetchVehicleAudit,
  runAssistantStream,
  type VehicleAuditResponse,
  VehicleAuditError,
} from "@/lib/vehicles/auditClient";
import { carName } from "@/lib/vehicles/carName";
import { limitOf } from "@/lib/vehicles/limits";
import { shortNames } from "@/lib/compare/checks";
import type { CarPair } from "@/lib/compare/pair";
import {
  CarIcon,
  ChatIcon,
  LetterIcon,
  RetryIcon,
  ScalesIcon,
  SignpostIcon,
  SumsIcon,
  WrenchIcon,
} from "@/components/Icons";
import { findComparison } from "@/lib/compare/request";
import { CREDITS_SAYS, isCreditsQuestion } from "@/lib/credits/question";
import {
  takeAddressRequest,
  takeChatRequest,
  type ToolTopic,
  watchChatRequests,
} from "@/lib/chat/handoff";
import { nameChatStep, useChatStep } from "@/lib/chat/useChatStep";
import { type Asked, earlierFor, topicOf, turnOf } from "@/lib/chat/earlier";
import { isFinanceQuestion } from "@/lib/finance/question";
import type { SealedAnswer } from "@/lib/saved/calls";
import { keepChat, takeChat, whenLeaving } from "@/lib/saved/comeBack";
import { notIncluded, type PageMade } from "@/lib/saved/conversation";
import { whenSignedIn } from "@/lib/saved/myCars";
import { isTourRequest } from "@/lib/help/tourRequest";
import { TOUR_NAME, type TourStepId } from "@/lib/help/tour";
import type { Fault } from "@/lib/vehicles/faults";
import { findPlate, plainPlate, readPlateBox } from "@/lib/vehicles/plate";
import { isReportCardQuestion } from "@/lib/reportCard/question";
import { aboutThisCar, isQuickRecallQuestion, isRecallQuestion } from "@/lib/vehicles/recalls";
import { isSimilarQuestion } from "@/lib/vehicles/similarCars";

/** Words alone are a refusal or something to type, and a `Failure` is what Kerbscope could not do. */
type Problem = Failure | string;

const LEFT_PAGE = "left-page";
const PLATE_NEEDED = "Enter a number plate, so we know which car to check.";
const NOTHING_TYPED = "Enter a number plate, or ask a question.";
const WHICH_CAR =
  "We found no general answer to this. Which car is it? Enter its number plate below, and we will check its records.";
/** The cards that our own code fills. Each one is about a car, so a question without one asks for its plate. */
type RecordCard = "recalls" | "similar" | "report-card";
const WHICH_CAR_FOR: Record<RecordCard | "history", string> = {
  history: "Which car is it? Enter its number plate below, and we will check its records.",
  recalls: "Which car is it? Enter its number plate below, and we will check its recalls.",
  similar:
    "Which car is it? Enter its number plate below, and we will show what similar cars fail their MOT on.",
  "report-card":
    "Which car is it? Enter its number plate below, and we will make a report card that you can save.",
};
const REPORT_CARD_SAYS = "Make a report card for this car";
const SIMILAR_SAYS = "What do cars like this fail on?";
const RECALLS_SAYS = "Does this car have any safety recalls?";
const COMPARE_SAYS = "Compare it with another car";
const COMPARE_TWO_SAYS = "Compare two cars";

/** What a screen reader calls each card. */
const TOOL_NAMES: Record<ToolTopic, string> = {
  Quote: "Quote card",
  Rights: "Your rights card",
  Letter: "Letter card",
  Finance: "Finance check card",
};

/** What the bottom buttons ask, in the person's words. */
const SAYS: Record<ToolTopic, string> = {
  Quote: "My garage gave me a quote",
  Rights: "I bought a car and it has a fault",
  Letter: "I need to write a letter",
  Finance: "Can you check this finance offer?",
};
/** The short words leave room for the icon on a phone. */
const SHORTCUTS: readonly {
  topic: ToolTopic;
  label: string;
  short: string;
  Icon: typeof WrenchIcon;
}[] = [
  { topic: "Quote", label: "Garage quote", short: "Quote", Icon: WrenchIcon },
  { topic: "Finance", label: "Finance offer", short: "Finance", Icon: SumsIcon },
  { topic: "Rights", label: "Your rights", short: "Your rights", Icon: ScalesIcon },
  { topic: "Letter", label: "Write a letter", short: "Letter", Icon: LetterIcon },
];

/** A question for the assistant. It keeps its own car, so a retry never asks about another one. */
interface Question {
  text: string;
  plate?: string;
  /** The records of that car, for a card that our own code fills. */
  about?: VehicleAuditResponse;
  topic?: HelpTopic;
}

type CompareStart = Pick<
  ComponentProps<typeof CompareForm>,
  "first" | "typed" | "known" | "current" | "startsFocused"
>;

type Reply =
  | { kind: "car"; audit: VehicleAuditResponse }
  | { kind: "fault"; audit: VehicleAuditResponse; fault: Fault }
  /** Chosen by the assistant or a topic button, so the card says which car it is about. */
  | {
      kind: "recalls";
      audit: VehicleAuditResponse;
      isChosen?: boolean;
      /** When the assistant sent the question here. A card that this page chose itself has none. */
      seal?: SealedAnswer | null;
    }
  | { kind: "similar"; audit: VehicleAuditResponse }
  | { kind: "report-card"; audit: VehicleAuditResponse }
  /** Who made the pictures and the rest. The conversation has one of these at most. */
  | { kind: "credits" }
  /** The plate is the car that the chat was about when it opened. */
  | { kind: "tool"; topic: ToolTopic; plate?: string }
  /** Asks for the cars to compare, or reads the plates that the person typed. */
  | { kind: "compare"; form: CompareStart }
  | { kind: "compared"; pair: CarPair; takesFocus: boolean }
  | { kind: "which-car"; card?: RecordCard | "history" }
  /** What Kerbscope can do, in steps. The conversation has one tour at most. */
  | { kind: "tour" }
  | {
      kind: "ask";
      question: Question;
      /** The checked text, which can arrive before the sources. */
      early: string;
      result?: AgentRunResult;
      /** The person's words that `result.earlier` is about. */
      earlierQuestion?: string;
      error?: Problem;
      /** The API's reference for the error, when it sent one. */
      reference?: string;
    };

interface Turn {
  id: number;
  /** What the person said or pressed. */
  says: string;
  reply: Reply;
  /** How many times this turn was asked again. */
  tries: number;
  /** The turn that says what this question was about, when the server said that this one does not. */
  goesOnFrom?: number;
}

/** The chat for the time of a sign-in (src/lib/saved/comeBack.ts), with what the person wanted to save. */
interface KeptChat {
  turns: Turn[];
  car: VehicleAuditResponse | null;
  saves: KeptSaves;
  /** The number of the last turn. The smaller chat has only one turn, and the others leave a gap. */
  lastId?: number;
  /** What they pressed Save for. Nothing after "Sign in" in the header. */
  wants?: { turn: number; place: SavePlace };
}

/** What a person can save of this turn, and what the page made itself, which has no seal. */
const sealOf = ({ reply }: Turn): SealedAnswer | null =>
  (reply.kind === "ask" ? reply.result?.saveSeal : reply.kind === "recalls" ? reply.seal : null) ??
  null;

const MADE_BY_TOOL: Record<ToolTopic, PageMade | null> = {
  Quote: "quote",
  Rights: "rights",
  Finance: "finance",
  // It only asks who the letter is for.
  Letter: null,
};

function pageMade(turn: Turn): PageMade | null {
  const { reply } = turn;
  switch (reply.kind) {
    case "recalls":
      return sealOf(turn) ? null : "recalls";
    case "fault":
    case "similar":
    case "report-card":
    case "compared":
      return reply.kind;
    case "tool":
      return MADE_BY_TOOL[reply.topic];
    default:
      return null;
  }
}

const isWaiting = ({ reply }: Turn) => reply.kind === "ask" && !reply.result && !reply.error;

/**
 * What a later question can go on from: what the person asked, and what the reply was about. After a turn with none, a later
 * question goes on from nothing before it.
 */
function askedIn({ id, says, reply, goesOnFrom }: Turn): Asked | null {
  switch (reply.kind) {
    case "ask": {
      const { question, result } = reply;
      // A hello or a thank you is about nothing.
      if (result?.status === "Greeting") return null;
      return {
        id,
        goesOnFrom,
        question: question.text,
        plate: question.plate,
        topic: result && topicOf(result.handoff.toAgentId),
        factIds: result?.factIds,
      };
    }
    case "tool":
      // Finance is worked out without the AI, so its words never go there with a later question.
      if (reply.topic === "Finance") return null;
      return { id, goesOnFrom, question: says, plate: reply.plate, topic: reply.topic };
    case "fault":
    case "recalls":
    case "similar":
      return {
        id,
        goesOnFrom,
        question: says,
        plate: plainPlate(reply.audit.vehicle.registrationNumber),
        topic: "History",
        // The other two have no fact on the server.
        ...(reply.kind === "fault" ? { factIds: ["mot.defects"] } : {}),
      };
    // A card that the person opened, or one that only asks for a car.
    default:
      return null;
  }
}

const shownOf = (turn: Turn) => `${turn.id}.${turn.tries}.${isWaiting(turn)}`;

/** Changes with the newest turn, its answer and the car check. */
function momentOf(turns: readonly Turn[], checking: string | null): string {
  const turn = turns.at(-1);
  return [turn?.id, turn?.tries, turn && isWaiting(turn), checking].join("|");
}

/** How many cards of this kind the conversation has, up to this one. */
const numberOf = (turns: readonly Turn[], { id, reply }: Turn) =>
  turns.filter(
    (turn) =>
      turn.id <= id &&
      turn.reply.kind === reply.kind &&
      (turn.reply.kind !== "tool" || reply.kind !== "tool" || turn.reply.topic === reply.topic),
  ).length;

/** What a screen reader says about the newest turn. Errors are alerts already. */
function announce(turns: readonly Turn[], checking: string | null): string {
  const turn = turns.at(-1);
  if (checking) return `Checking the records for ${checking}...`;
  if (!turn) return "";
  if (isWaiting(turn)) return "Working on your answer.";
  const { reply } = turn;
  if (reply.kind === "car") {
    const number = numberOf(turns, turn);
    return `The result for ${reply.audit.vehicle.registrationNumber}${number > 1 ? `, card ${number},` : ""} is ready.`;
  }
  if (reply.kind === "which-car") {
    const number = numberOf(turns, turn);
    const words = reply.card ? WHICH_CAR_FOR[reply.card] : WHICH_CAR;
    return `${words}${number > 1 ? ` Card ${number}.` : ""}`;
  }
  if (reply.kind === "tour") return `${TOUR_NAME} is open, above the question box.`;
  // The words must differ each time, or a screen reader stays silent.
  if (reply.kind === "fault") return `${reply.fault.text}: ${reply.fault.meaning}`;
  if (reply.kind === "tool" || reply.kind === "compare") {
    const number = numberOf(turns, turn);
    const name = reply.kind === "tool" ? TOOL_NAMES[reply.topic] : "Compare form";
    const state = reply.kind === "tool" ? "ready" : "open";
    return `${name}${number > 1 ? ` ${number}` : ""} is ${state}, above the question box.`;
  }
  if (reply.kind === "credits") return "The credits are above the question box.";
  if (reply.kind === "compared") {
    const number = numberOf(turns, turn);
    return `Comparison${number > 1 ? ` ${number}` : ""} of ${shortNames(reply.pair).join(" and ")} is ready, above the question box.`;
  }
  if (reply.kind === "report-card") {
    const number = numberOf(turns, turn);
    return `The report card for ${reply.audit.vehicle.registrationNumber}${number > 1 ? `, card ${number},` : ""} is ready, above the question box.`;
  }
  if (reply.kind === "recalls" || reply.kind === "similar") {
    const number = numberOf(turns, turn);
    const what = reply.kind === "recalls" ? "The recalls" : "Similar cars";
    const note =
      reply.kind === "recalls" && reply.isChosen ? ` ${aboutThisCar(reply.audit.vehicle)}` : "";
    return `${what} for ${reply.audit.vehicle.registrationNumber}${number > 1 ? `, card ${number},` : ""} are ready, above the question box.${note}`;
  }
  if (!reply.result) return "";
  if (isScopeReply(reply.result)) return reply.result.summary;
  return isTopicNeeded(reply.result)
    ? "Choose what you need help with."
    : `Answer: ${spokenAnswer(reply.result)}`;
}

/**
 * The home page: one conversation, where each answer is a card. What is `below` the box goes when the conversation
 * starts, and comes back with "Start again".
 */
export function ChatPage({ below, account }: { below?: ReactNode; account?: ReactNode }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [car, setCar] = useState<VehicleAuditResponse | null>(null);
  const [typed, setTyped] = useState("");
  const [isReady, setIsReady] = useState(false);
  /** The conversation waits for a number plate, so the box looks like one. */
  const [plateOpen, setPlateOpen] = useState(false);
  /** A question that needs a car first. */
  const [held, setHeld] = useState<Omit<Question, "plate"> | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const [failure, setFailure] = useState<{
    words: Problem;
    reference?: string;
    isWrongPlate: boolean;
  } | null>(null);
  /** What the person has to change, or a limit. */
  const problem = typeof failure?.words === "string" ? failure.words : null;
  const limit = problem ? limitOf(problem) : null;
  /** What Kerbscope could not do. */
  const failed = typeof failure?.words === "object" ? failure.words : null;
  /** The reference is the API's, when it sent one. */
  const setProblem = (words: Problem | null, reference?: string, isWrongPlate = false) =>
    setFailure(words === null ? null : { words, reference, isWrongPlate });
  /** Nothing else may start while a comparison reads its records. */
  const [isComparing, setIsComparing] = useState(false);
  // Null until we know whether this copy uses real records or made-up cars.
  const [samplePlates, setSamplePlates] = useState<string[] | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const countRef = useRef(0);
  /** The number plate whose check failed. The box can hold other words by the time of a second try. */
  const [failedPlate, setFailedPlate] = useState<string | null>(null);
  /** Words that can be a number plate or a question, until the person says which. */
  const [unclear, setUnclear] = useState<string | null>(null);
  const boxRef = useRef<HTMLInputElement>(null);
  const plateNoteRef = useRef<HTMLDivElement>(null);
  /** The box moves to the bottom with the first question, and the person can go on typing. */
  const keepsBoxRef = useRef(false);
  const newestRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const shownRef = useRef<string | null>(null);
  const shownFormRef = useRef<string | null>(null);
  const restartedRef = useRef(false);
  const tourButtonRef = useRef<HTMLButtonElement>(null);
  const closedTourRef = useRef(false);
  /** What the chat showed when the tour closed. A screen reader hears about that until something else happens. */
  const [closedTour, setClosedTour] = useState<string | null>(null);
  const openedByOtherPageRef = useRef(false);
  /** Saving is there only with accounts, and the header then has its account part. */
  const canSave = account !== undefined;
  const saving = useSaving();
  /** The turn that a person comes back to after signing in. */
  const [backAt, setBackAt] = useState<number | null>(null);
  /** A saved car to check again, as soon as nothing else runs. */
  const [toCheck, setToCheck] = useState<string | null>(null);

  // A link on another page can send a card here. Next.js can keep this page while the person is on
  // the other one, so this runs each time that the chat shows. The wait lets React's checks in
  // development run it twice without losing the request.
  const showRequest = useEffectEvent((isTyped: boolean) => {
    const sent = takeChatRequest();
    const request = sent ?? takeAddressRequest();
    if (!request) return;
    if (!sent) nameChatStep(isTyped);
    if ("box" in request) {
      if (started) chooseCar();
      else boxRef.current?.focus();
      return;
    }
    openedByOtherPageRef.current = true;
    if ("check" in request) {
      setToCheck(request.check);
      return;
    }
    show();
    const { topic } = request;
    if (topic === "Credits") {
      openCredits(CREDITS_SAYS);
      return;
    }
    const plate = car ? plainPlate(car.vehicle.registrationNumber) : undefined;
    addTurn(SAYS[topic], { kind: "tool", topic, plate });
  });
  // On a slow phone, somebody can type before React starts, and React does not hear of it. Both in one step:
  // drawing the box again before we have the early words would empty it.
  useLayoutEffect(() => {
    const early = boxRef.current?.value;
    if (early) setTyped((now) => now || early);
    setIsReady(true);
  }, []);
  useEffect(() => {
    let isShown = true;
    void Promise.resolve().then(() => {
      if (!isShown) return;
      showRequest(false);
    });
    const stopWatching = watchChatRequests(() => showRequest(false));
    // Somebody can type or paste the address of a card while the chat is open.
    const onAddress = () => showRequest(true);
    window.addEventListener("hashchange", onAddress);
    return () => {
      isShown = false;
      window.removeEventListener("hashchange", onAddress);
      stopWatching();
    };
  }, []);

  /** Puts the chat back after a sign-in, and saves what the person asked for before it. */
  const resume = useEffectEvent((kept: KeptChat) => {
    if (turns.length > 0 || checking) return;
    const back = kept.turns.map(settledTurn);
    countRef.current = Math.max(kept.lastId ?? 0, ...back.map(({ id }) => id));
    // The page goes to the card with the Save button, and not to the newest one.
    shownRef.current = shownOf(back.at(-1)!);
    setTurns(back);
    setCar(kept.car);
    setBackAt(kept.wants?.turn ?? back.at(-1)!.id);
    saving.resume(kept.saves);
    if (!kept.wants) return;
    const { turn, place } = kept.wants;
    // This is safe without a second press. Only our own page can have written this, after the person pressed "Sign in"
    // in the box about saving, and it is used once (docs/superpowers/plans/2026-12-31-save-and-my-cars.md).
    if (place === "conversation")
      void saving.onSaveConversation(
        back.flatMap((turn) => sealOf(turn) ?? []),
        true,
      );
    else {
      const wanted = back.find(({ id }) => id === turn)?.reply;
      if (wanted?.kind === "car") void saving.onSaveCar(place, wanted.audit, true);
    }
  });
  const isEmpty = useEffectEvent(() => turns.length === 0 && !checking);
  useEffect(() => {
    if (!canSave) return;
    let isShown = true;
    let stopAsking = () => {};
    let stopWaiting = () => {};
    // The wait lets React's checks in development run this twice without losing the chat.
    void Promise.resolve().then(() => {
      if (!isShown) return;
      // Only once the header says who is signed in, because the chat may be for another account.
      stopWaiting = whenSignedIn(() => {
        if (isEmpty()) stopAsking = takeChat<KeptChat>(resume);
      });
    });
    return () => {
      isShown = false;
      stopWaiting();
      stopAsking();
    };
  }, [canSave]);
  useEffect(() => {
    if (backAt === null) return;
    const turn = document.getElementById(`turn-${backAt}`);
    turn?.scrollIntoView?.({ block: "start" });
    turn?.focus({ preventScroll: true });
  }, [backAt]);

  /** The person goes to the sign-in page, so the chat waits for them. Gives back its attempt. */
  function keepForSignIn(wants?: KeptChat["wants"]) {
    if (turns.length === 0) return;
    const chat = { car, saves: saving.kept(), wants, lastId: countRef.current };
    const shown = wants?.turn ?? turns.at(-1)!.id;
    return keepChat<KeptChat>(
      { ...chat, turns },
      { ...chat, turns: turns.filter(({ id }) => id === shown) },
    );
  }
  const keepOpen = useEffectEvent(() => keepForSignIn());
  useEffect(() => (canSave ? whenLeaving(() => keepOpen()) : undefined), [canSave]);

  // The records can write the plate with a space, so it is always compared and sent without one.
  const carPlate = car ? plainPlate(car.vehicle.registrationNumber) : undefined;
  const newest = turns.at(-1);
  const busy = isComparing || checking !== null || turns.some(isWaiting);
  // After Back the home page shows, and the conversation waits, hidden, so nothing is asked again (#526).
  const { isAway, show } = useChatStep(turns.length > 0);
  const started = turns.length > 0 && !isAway;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const wasAwayRef = useRef(false);
  // The focus and a screen reader go with the view.
  useLayoutEffect(() => {
    if (wasAwayRef.current === isAway) return;
    wasAwayRef.current = isAway;
    if (isAway) {
      // A link to a section of the home page, such as /#pricing, shows that section and not the top.
      const section = document.getElementById(window.location.hash.slice(1));
      if (section) {
        section.scrollIntoView?.();
        return;
      }
      window.scrollTo?.({ top: 0 });
      headingRef.current?.focus({ preventScroll: true });
    } else if (started && document.activeElement === document.body) {
      newestRef.current?.scrollIntoView?.({ block: "start" });
      newestRef.current?.focus({ preventScroll: true });
    }
  }, [isAway, started]);
  // A check that began before the conversation started or ended reads this when it is done.
  const startedRef = useRef(started);
  useLayoutEffect(() => {
    startedRef.current = started;
  }, [started]);
  const wantsPlate = !started || plateOpen;

  const checkSaved = useEffectEvent((plate: string) => {
    setToCheck(null);
    // A question that the person began stays in the box, as for the made-up cars below.
    if (typed === "" || readPlateBox(typed)) setTyped(plate);
    if (!started) window.scrollTo?.({ top: 0 });
    void checkCar(plate, null);
  });
  useEffect(() => {
    if (!toCheck || busy) return;
    let isShown = true;
    void Promise.resolve().then(() => {
      if (isShown) checkSaved(toCheck);
    });
    return () => {
      isShown = false;
    };
  }, [toCheck, busy]);

  // Next.js hides this page when the person leaves and keeps its state, so this also runs then.
  useEffect(() => () => abortRef.current?.abort(LEFT_PAGE), []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchSamplePlates(controller.signal).then((plates) => {
      if (plates && !controller.signal.aborted) setSamplePlates(plates);
    });
    return () => controller.abort();
  }, []);

  /** True when the person is filling in an older card, so the page must stay where it is. */
  const isFillingInCard = () => {
    const field = document.activeElement;
    return (
      field !== null &&
      field.matches("input, textarea") &&
      Boolean(mainRef.current?.contains(field)) &&
      !newestRef.current?.contains(field)
    );
  };

  // Each new turn comes into view twice: while the person waits, and from its start once answered.
  const shown = newest ? shownOf(newest) : null;
  useEffect(() => {
    // Coming back to this page runs this again, and must not move it.
    if (!shown || shownRef.current === shown) return;
    shownRef.current = shown;
    if (isFillingInCard()) return;
    newestRef.current?.scrollIntoView?.({ block: "start" });
    // The button that was pressed can be gone, so keyboard users go on from the new turn.
    // After another page sent the person here, the focus can still be on that page's hidden button.
    if (openedByOtherPageRef.current || document.activeElement === document.body) {
      openedByOtherPageRef.current = false;
      newestRef.current?.focus({ preventScroll: true });
    }
  }, [shown]);

  // What we say about the plate is at the end of the conversation, so each change in it comes into view.
  const formShown =
    started && (plateOpen || checking)
      ? [checking, problem, failed?.title, unclear, held?.text].join("|")
      : null;
  useEffect(() => {
    if (shownFormRef.current === formShown) return;
    shownFormRef.current = formShown;
    if (formShown === null || isFillingInCard()) return;
    plateNoteRef.current?.scrollIntoView?.({ block: "center" });
    const field = document.activeElement;
    const isTyping = field instanceof HTMLInputElement && field.value !== "";
    if (!isTyping) boxRef.current?.focus({ preventScroll: true });
  }, [formShown]);

  useEffect(() => {
    if (started || !restartedRef.current) return;
    restartedRef.current = false;
    boxRef.current?.focus({ preventScroll: true });
  }, [started]);

  useEffect(() => {
    if (started || !closedTourRef.current) return;
    closedTourRef.current = false;
    // During a car check the button cannot be pressed or have the focus, so the person goes on from the wait.
    const button = tourButtonRef.current;
    (button?.disabled ? plateNoteRef.current : button)?.focus({ preventScroll: true });
  }, [started]);

  useLayoutEffect(() => {
    if (!started || !keepsBoxRef.current) return;
    keepsBoxRef.current = false;
    boxRef.current?.focus({ preventScroll: true });
  }, [started]);

  function addTurn(says: string, reply: Reply): number {
    const id = ++countRef.current;
    setTurns((before) => [...before, { id, says, reply, tries: 0 }]);
    return id;
  }

  const openTool = (topic: ToolTopic, toolPlate?: string) =>
    addTurn(SAYS[topic], { kind: "tool", topic, plate: toolPlate });

  function openCredits(says: string) {
    setTurns((before) => before.filter(({ reply }) => reply.kind !== "credits"));
    addTurn(says, { kind: "credits" });
  }

  /** A topic under an off-topic reply opens its tool. The question is not about it, so it is not asked again. */
  function openTopic(topic: ReplyTopic) {
    if (topic !== "History") {
      openTool(topic, carPlate);
      return;
    }
    if (car) {
      addTurn(`Check ${car.vehicle.registrationNumber}`, { kind: "car", audit: car });
      return;
    }
    addTurn(TOPICS[0]!.label, { kind: "which-car", card: "history" });
    setProblem(null);
    setPlateOpen(true);
  }

  /** A person asks for the tour, so it never starts by itself. A new one takes the place of an older one. */
  function openTour(says: string) {
    if (!started || !held) {
      // The person went on with something else, so nothing waits for a number plate.
      setHeld(null);
      setPlateOpen(false);
      setProblem(null);
    }
    leaveField();
    setTurns((before) => before.filter(({ reply }) => reply.kind !== "tour"));
    addTurn(says, { kind: "tour" });
  }

  /** The tour goes, and the person goes on from the card beside it, or from the start of the chat. */
  function closeTour(id: number) {
    const at = turns.findIndex((turn) => turn.id === id);
    const beside = turns[at + 1] ?? turns[at - 1];
    if (beside) {
      document.getElementById(`turn-${beside.id}`)?.focus({ preventScroll: true });
    } else {
      closedTourRef.current = true;
      setPlateOpen(false);
      window.scrollTo?.({ top: 0 });
    }
    const rest = turns.filter((turn) => turn.id !== id);
    setTurns((before) => before.filter((turn) => turn.id !== id));
    setClosedTour(momentOf(rest, checking));
  }

  /** Opens the real feature below the tour, which stays at its step. */
  function openFromTour(step: TourStepId) {
    if (step === "check" || (step === "card" && !car)) {
      chooseCar();
      return;
    }
    leaveField();
    if (step === "card")
      addTurn(`Check ${car!.vehicle.registrationNumber}`, { kind: "car", audit: car! });
    else if (step === "quote") openTool("Quote", carPlate);
    else if (step === "rights") openTool("Rights", carPlate);
    else
      addTurn(car ? COMPARE_SAYS : COMPARE_TWO_SAYS, {
        kind: "compare",
        form: { first: car ?? undefined, startsFocused: true },
      });
  }

  /** The box waits for a number plate, and the person is in it. */
  function chooseCar() {
    // A question that waits for a car stays when the person goes on to choose one.
    if (car) setHeld(null);
    setProblem(null);
    setPlateOpen(true);
    boxRef.current?.focus();
  }

  function newRequest(): AbortController {
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    return abortRef.current;
  }

  async function answerInto(id: number, question: Question) {
    const { signal } = newRequest();
    // A topic that the person pressed needs no help from the earlier questions, so they are not sent.
    const asked = question.topic
      ? []
      : turns.filter((turn) => turn.id < id).flatMap((turn) => askedIn(turn) ?? []);
    const earlier = earlierFor(asked, id, question.plate);
    let goesOnFrom: number | undefined;
    const update = (reply: Reply) =>
      setTurns((before) =>
        before.map((turn) => (turn.id === id ? { ...turn, reply, goesOnFrom } : turn)),
      );
    let early = "";
    let outcome: Reply;
    try {
      const result = await runAssistantStream(
        {
          message: question.text,
          ...(question.plate ? { registrationNumber: question.plate } : {}),
          ...(question.topic ? { topic: question.topic } : {}),
          ...(isRecallQuestion(question.text) ? { recallQuestion: true } : {}),
          ...(earlier.length > 0 ? { history: earlier } : {}),
        },
        {
          onTextDelta: (delta) => {
            // A card with these facts, or the recall card, takes the place of these sentences at once.
            if (question.plate || isRecallQuestion(question.text)) return;
            early += delta;
            if (!signal.aborted) update({ kind: "ask", question, early });
          },
        },
        signal,
      );
      goesOnFrom = turnOf(asked, id, question.plate, result.goesOnFrom);
      const aboutTurn = turnOf(asked, id, question.plate, result.earlier?.number);
      outcome = replyFor(question, result, asked.find(({ id }) => id === aboutTurn)?.question);
    } catch (error) {
      outcome = {
        kind: "ask",
        question,
        early,
        error:
          error instanceof VehicleAuditError
            ? (error.failure ?? error.message)
            : { title: "We could not answer just now.", line: "Try again in a few minutes." },
        reference: error instanceof VehicleAuditError ? error.reference : undefined,
      };
    }
    if (signal.aborted) {
      // Always settled, so no card waits for ever. After "Start again" there is no turn to update.
      const title =
        signal.reason === LEFT_PAGE
          ? "This answer stopped when you left this page."
          : "This answer stopped.";
      outcome = { kind: "ask", question, early, error: { title } };
    }
    update(outcome);
    if (outcome.kind === "which-car") {
      // The topic is known now, so asking again needs no AI to choose it.
      setHeld({ text: question.text, topic: "History" });
      setProblem(null);
      setPlateOpen(true);
    }
  }

  function askQuestion(question: Question) {
    const id = addTurn(question.text, { kind: "ask", question, early: "" });
    void answerInto(id, question);
  }

  /** Asks the same question again, now or with the topic that the person chose. */
  function askAgain(turn: Turn, topic?: HelpTopic) {
    if (turn.reply.kind !== "ask") return;
    const question = { ...turn.reply.question, ...(topic ? { topic } : {}) };
    if (topic && topic !== "History") {
      replaceReply(turn.id, { kind: "tool", topic, plate: question.plate ?? carPlate });
      return;
    }
    // The open car's records are here already, so the card needs no second question to the server.
    if (topic === "History" && question.about && isRecallQuestion(question.text)) {
      replaceReply(turn.id, { kind: "recalls", audit: question.about, isChosen: true });
      return;
    }
    if (topic === "History" && !question.plate) {
      replaceReply(turn.id, {
        kind: "which-car",
        card: isRecallQuestion(question.text) ? "recalls" : undefined,
      });
      setHeld({ text: question.text, topic });
      setProblem(null);
      setPlateOpen(true);
      return;
    }
    replaceReply(turn.id, { kind: "ask", question, early: "" });
    void answerInto(turn.id, question);
  }

  function replaceReply(id: number, reply: Reply) {
    setTurns((before) =>
      before.map((turn) => (turn.id === id ? { ...turn, reply, tries: turn.tries + 1 } : turn)),
    );
  }

  async function checkCar(text: string, question: Omit<Question, "plate"> | null) {
    const wanted = plainPlate(text);
    if (!wanted) {
      setProblem(PLATE_NEEDED, undefined, true);
      setFailedPlate(null);
      boxRef.current?.focus();
      return;
    }
    show();
    const { signal } = newRequest();
    // A check that fails leaves no turn, but its question may be what "that" is about next.
    countRef.current++;
    setClosedTour(null);
    setChecking(wanted);
    setProblem(null);
    setUnclear(null);
    setFailedPlate(null);
    setHeld(question);
    const wentIntoBox = watchForPerson(boxRef, signal);
    try {
      const audit = await fetchVehicleAudit(wanted, signal);
      if (signal.aborted) return;
      setCar(audit);
      // The person can have gone into the box in the meantime. Their words stay, and they can go on typing.
      const box = boxRef.current;
      keepsBoxRef.current =
        !startedRef.current &&
        box !== null &&
        document.activeElement === box &&
        (wentIntoBox() || plainPlate(box.value) !== wanted);
      setTyped((now) => (plainPlate(now) === wanted ? "" : now));
      setPlateOpen(false);
      setHeld(null);
      setChecking(null);
      addTurn(`Check ${audit.vehicle.registrationNumber}`, { kind: "car", audit });
      if (question) answerAbout(question, audit);
    } catch (error) {
      if (signal.aborted) {
        if (signal.reason !== LEFT_PAGE) return;
        setProblem({ title: "This check stopped when you left this page." });
        setFailedPlate(wanted);
        setPlateOpen(true);
        return;
      }
      if (error instanceof VehicleAuditError)
        // The API refuses a number plate with one of these two. A limit is not about what was typed.
        setProblem(
          error.failure ?? error.message,
          error.reference,
          !error.failure && [400, 404].includes(error.status),
        );
      else setProblem(AUDIT_FAILED);
      setFailedPlate(wanted);
      setPlateOpen(true);
    } finally {
      // Also after leaving the page, which cancels the check: Next.js can show this page again.
      if (abortRef.current?.signal === signal || signal.reason === LEFT_PAGE) setChecking(null);
    }
  }

  /** The button goes away with its message, so the person goes on from the box. */
  function checkAgain() {
    // Before the check, which looks at who goes into the box from then on.
    boxRef.current?.focus({ preventScroll: true });
    void checkCar(failedPlate ?? typed, held);
  }

  function submitTyped() {
    const text = typed.trim();
    if (busy) return;
    if (!text) {
      if (!wantsPlate) return;
      setProblem(started ? PLATE_NEEDED : NOTHING_TYPED, undefined, true);
      setFailedPlate(null);
      boxRef.current?.focus();
      return;
    }
    const read = wantsPlate ? readPlateBox(text) : null;
    if (read?.kind === "unclear") {
      setProblem(null);
      setUnclear(text);
      // The person can go on without choosing, and then these words have no turn.
      countRef.current++;
      return;
    }
    if (read) {
      checkTyped(text, read.plate);
      return;
    }
    askTyped(text);
  }

  /** Checks a plate from the box. The box keeps it, without other words, until the check is done. */
  function checkTyped(text: string, plate: string) {
    if (plainPlate(text) !== plate) setTyped(plate);
    void checkCar(plate, held);
  }

  function askTyped(text: string, isQuestion = false) {
    show();
    setTyped("");
    setUnclear(null);
    if (isTourRequest(text)) {
      openTour(text);
      return;
    }
    if (!held) {
      // The person went on with something else, so the box is for questions again.
      setPlateOpen(false);
      setProblem(null);
    }
    if (isCreditsQuestion(text)) {
      openCredits(text);
      return;
    }
    keepsBoxRef.current = !started && document.activeElement === boxRef.current;
    if (isQuestion) answerAbout({ text }, car);
    else askAbout(text, car, held);
  }

  /** Asks about this car, or first checks another car that the words name. A number plate alone answers the
   * question that waits for one. */
  function askAbout(text: string, about: VehicleAuditResponse | null, waiting: typeof held) {
    const aboutPlate = about ? plainPlate(about.vehicle.registrationNumber) : undefined;
    const found = findPlate(text);
    const isOther = found !== null && found.plate !== aboutPlate;
    const comparison = findComparison(text, aboutPlate);
    if (comparison) {
      setPlateOpen(false);
      setHeld(null);
      setProblem(null);
      const known = about ? [about] : [];
      const form: CompareStart =
        "plates" in comparison
          ? { typed: comparison.plates, known }
          : comparison.plate
            ? { typed: [comparison.plate], known, startsFocused: true }
            : { first: about ?? undefined, startsFocused: true };
      addTurn(text, { kind: "compare", form });
      return;
    }
    if (found && isOther) {
      // The plate stays in the box until its check is done.
      keepsBoxRef.current = false;
      setTyped(plainPlate(text) === found.plate ? text : found.plate);
      void checkCar(found.plate, found.question ? { text: found.question } : waiting);
      return;
    }
    if (found && !found.question && about) {
      addTurn(`Check ${about.vehicle.registrationNumber}`, { kind: "car", audit: about });
      return;
    }
    answerAbout({ text }, about);
  }

  /**
   * Our code answers a question about a finance agreement, recalls, similar cars or a report card. The rest goes to the assistant,
   * which can still send a recall question back to the recall card.
   */
  function answerAbout(question: Omit<Question, "plate">, about: VehicleAuditResponse | null) {
    const { text } = question;
    if (isFinanceQuestion(text)) {
      addTurn(text, { kind: "tool", topic: "Finance" });
      return;
    }
    let card: RecordCard | null = null;
    if (isReportCardQuestion(text)) card = "report-card";
    // A topic of History means that the assistant or the person has said that this is about a car.
    else if (
      isQuickRecallQuestion(text, about?.vehicle) ||
      (question.topic === "History" && isRecallQuestion(text))
    )
      card = "recalls";
    else if (!isRecallQuestion(text) && isSimilarQuestion(text)) card = "similar";
    if (!card) {
      askQuestion({
        ...question,
        plate: about ? plainPlate(about.vehicle.registrationNumber) : undefined,
        about: about ?? undefined,
      });
      return;
    }
    if (about) {
      const isChosen = card === "recalls" && !isQuickRecallQuestion(text, about.vehicle);
      addTurn(question.text, { kind: card, audit: about, ...(isChosen ? { isChosen } : {}) });
      return;
    }
    addTurn(question.text, { kind: "which-car", card });
    setHeld(question);
    setProblem(null);
    setPlateOpen(true);
  }

  function startAgain() {
    saving.startAgain();
    setBackAt(null);
    setClosedTour(null);
    abortRef.current?.abort();
    restartedRef.current = true;
    setTurns([]);
    setCar(null);
    setTyped("");
    setUnclear(null);
    setPlateOpen(false);
    setHeld(null);
    setChecking(null);
    setProblem(null);
    window.scrollTo?.({ top: 0 });
  }

  /** The message is about what the box holds now. The person can have typed other words during the check. */
  const isAboutBox = failure !== null && (!failedPlate || plainPlate(typed) === failedPlate);

  const askBox = (
    <AskBox
      value={typed}
      onChange={(value) => {
        setTyped(value);
        setProblem(null);
        setUnclear(null);
      }}
      onSubmit={submitTyped}
      label={
        car
          ? "Ask about this car, or type another number plate"
          : "Ask a question, or type a number plate"
      }
      hint={
        !started
          ? "Enter a number plate, or ask a question"
          : plateOpen
            ? "Enter a number plate"
            : car
              ? "Ask about this car"
              : "Ask a question"
      }
      shortHint={!started ? "Plate or question" : car && !plateOpen ? "Your question" : undefined}
      wantsPlate={wantsPlate}
      busy={busy}
      isReady={isReady}
      problemId={isAboutBox ? "plate-problem" : undefined}
      isWrong={isAboutBox && failure.isWrongPlate}
      isLarge={!started}
      inputRef={boxRef}
    />
  );

  const shortcuts = (
    // Two by two on a phone. With very large letters the icons go, so that the bar of a chat stays low. On a tablet the
    // buttons are a little narrower, so that all four fit on one line.
    <div className="max-sm:@container">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {SHORTCUTS.map(({ topic, label, short, Icon }) => (
          <button
            key={topic}
            type="button"
            disabled={busy}
            onClick={() => {
              show();
              openTool(topic, carPlate);
            }}
            aria-label={label}
            className={`${CHIP_CLASS} justify-center max-sm:gap-1.5 max-sm:px-[min(0.5rem,2vw)] sm:max-[70rem]:gap-1.5 sm:max-[70rem]:px-2.5 @max-[17.6rem]:min-h-[max(2rem,44px)] @max-[17.6rem]:[&_svg]:hidden`}
          >
            <Icon />
            <span className="sm:hidden">{short}</span>
            <span className="max-sm:hidden">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );

  /** The newest card asks for the number plate already, so the card below it does not ask again. */
  const asksWhichCar = newest?.reply.kind === "which-car";
  const hasPlateNote =
    !asksWhichCar ||
    failure !== null ||
    unclear !== null ||
    checking !== null ||
    !!samplePlates?.length;

  /** What goes with a number plate: the wait, what is wrong, and the made-up cars to try. */
  const plateNote = (
    <>
      {failed ? (
        <ErrorBox
          failed={failed}
          reference={failure?.reference}
          id="plate-problem"
          busy={busy}
          subject={failedPlate ?? undefined}
          onRetry={checkAgain}
        />
      ) : null}
      {limit ? (
        <LimitBox
          limit={limit}
          id="plate-problem"
          subject={failedPlate ?? undefined}
          busy={busy}
          onRetry={checkAgain}
        />
      ) : null}
      {problem && !limit ? (
        <div className="border-status-danger/50 bg-bg-primary flex flex-col gap-2 rounded-md border px-4 py-3">
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2">
            <span id="plate-problem" className="text-status-danger text-base">
              {problem}
            </span>
            {problem === PLATE_NEEDED || problem === NOTHING_TYPED ? null : (
              <button
                type="button"
                aria-label={againName(failedPlate ?? undefined)}
                onClick={checkAgain}
                disabled={busy}
                className={CHIP_CLASS}
              >
                <RetryIcon />
                Try again
              </button>
            )}
          </div>
          {failure?.reference ? (
            <ErrorReference value={failure.reference} subject={failedPlate ?? undefined} />
          ) : null}
        </div>
      ) : null}
      {unclear ? (
        <div
          role="alert"
          className="border-border-secondary bg-bg-primary flex flex-col gap-3 rounded-md border p-4"
        >
          <p className="text-text-primary text-base font-bold break-words">
            Is “{unclear}” a number plate or a question?
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                // This button goes, so the keyboard goes on from the box.
                boxRef.current?.focus();
                checkTyped(unclear, plainPlate(unclear));
              }}
              className={CHIP_CLASS}
            >
              <CarIcon />
              Check the number plate
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => askTyped(unclear, true)}
              className={CHIP_CLASS}
            >
              <ChatIcon />
              Ask the question
            </button>
          </div>
        </div>
      ) : null}
      {checking ? <CarWaiting /> : null}
      {held && !checking && !asksWhichCar ? (
        <p className="text-text-secondary text-base break-words">Then we answer: “{held.text}”</p>
      ) : null}
      {samplePlates?.length && !checking ? (
        <div className="flex flex-col gap-2">
          <p className="text-text-secondary text-sm">For testing: made-up cars only.</p>
          <div className="flex flex-wrap gap-2">
            {samplePlates.map((sample) => (
              <button
                key={sample}
                type="button"
                disabled={busy}
                aria-label={`Try ${sample}`}
                onClick={() => {
                  // A question that the person began stays in the box.
                  if (typed === "" || readPlateBox(typed)) setTyped(sample);
                  void checkCar(sample, held);
                }}
                className={`${CHIP_CLASS} font-mono`}
              >
                {sample}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );

  const saveProps = (place: SavePlace, turn: number) => ({
    work: saving.workAt(place),
    onSignIn: () => keepForSignIn({ place, turn }),
    onClose: () => saving.settleAt(place),
  });
  const sealed = canSave ? turns.flatMap((turn) => sealOf(turn) ?? []) : [];
  /** "Save conversation" stands under this one: the newest answer, also when that one cannot be saved. */
  const lastAnswer =
    sealed.length > 0 ? turns.findLast((turn) => sealOf(turn) ?? pageMade(turn)) : undefined;

  const renderReply = (turn: Turn) => {
    const { reply } = turn;
    switch (reply.kind) {
      case "car":
        return (
          <CarResult
            audit={reply.audit}
            busy={busy}
            onAskFault={(fault) =>
              addTurn(`What does this mean? ${fault.name}`, {
                kind: "fault",
                audit: reply.audit,
                fault,
              })
            }
            onCompare={() =>
              addTurn(COMPARE_SAYS, { kind: "compare", form: { first: reply.audit } })
            }
            onRecalls={() => addTurn(RECALLS_SAYS, { kind: "recalls", audit: reply.audit })}
            onSimilar={() => addTurn(SIMILAR_SAYS, { kind: "similar", audit: reply.audit })}
            onReportCard={() =>
              addTurn(REPORT_CARD_SAYS, { kind: "report-card", audit: reply.audit })
            }
            save={
              canSave ? (
                <SaveCar
                  plate={reply.audit.vehicle.registrationNumber}
                  isSaved={saving.isCarSaved(reply.audit)}
                  {...saveProps(`car-${turn.id}`, turn.id)}
                  onSave={() => void saving.onSaveCar(`car-${turn.id}`, reply.audit)}
                />
              ) : undefined
            }
            hint={<Hint kind="car" />}
          />
        );
      case "fault":
        return (
          <FaultAnswer fault={reply.fault}>
            {reply.fault.part !== "other" ? (
              <div className="flex flex-wrap gap-2.5">
                <CarDetails audit={reply.audit} initialFaultId={reply.fault.id} />
                <PartComparison fault={reply.fault} />
              </div>
            ) : null}
          </FaultAnswer>
        );
      case "recalls":
        return (
          <RecallCard
            audit={reply.audit}
            number={numberOf(turns, turn)}
            isChosen={reply.isChosen}
          />
        );
      case "similar":
        return <SimilarCard audit={reply.audit} number={numberOf(turns, turn)} />;
      case "report-card":
        return <ReportCardAnswer audit={reply.audit} number={numberOf(turns, turn)} />;
      case "credits":
        return <CreditsCard />;
      case "tool":
        if (reply.topic === "Quote")
          return (
            <QuoteCard
              plate={reply.plate}
              number={numberOf(turns, turn)}
              hint={<Hint kind="quote" />}
            />
          );
        if (reply.topic === "Finance") return <FinanceCard number={numberOf(turns, turn)} />;
        if (reply.topic === "Rights")
          return (
            <RightsCard
              plate={reply.plate}
              number={numberOf(turns, turn)}
              hint={<Hint kind="rights" />}
            />
          );
        return (
          <LetterAnswer
            busy={busy}
            onQuote={() => openTool("Quote", reply.plate ?? carPlate)}
            onRights={() => openTool("Rights", reply.plate ?? carPlate)}
          />
        );
      case "compare":
        return (
          <article
            aria-label={`Compare form${numberOf(turns, turn) > 1 ? ` ${numberOf(turns, turn)}` : ""}`}
            className={CARD_CLASS}
          >
            <CompareForm
              {...reply.form}
              onCompared={(pair, takesFocus) => {
                replaceReply(turn.id, { kind: "compared", pair, takesFocus });
                // The next question is about the open car when it is one of the two, or about the first.
                setCar((open) => {
                  const plateOf = (audit: VehicleAuditResponse) =>
                    plainPlate(audit.vehicle.registrationNumber);
                  return pair.find((audit) => open && plateOf(audit) === plateOf(open)) ?? pair[0];
                });
              }}
              samplePlates={samplePlates ?? []}
              busy={busy}
              onChecking={setIsComparing}
            />
          </article>
        );
      case "compared":
        return (
          <CompareCard
            pair={reply.pair}
            takesFocus={reply.takesFocus}
            busy={busy}
            onOpen={(audit) => {
              setCar(audit);
              addTurn(`Check ${audit.vehicle.registrationNumber}`, { kind: "car", audit });
            }}
            onChange={() =>
              addTurn("Compare other cars", {
                kind: "compare",
                form: { current: reply.pair, startsFocused: true },
              })
            }
            hint={<Hint kind="compared" />}
          />
        );
      case "tour":
        return (
          <TourCard
            hasCar={car !== null}
            busy={busy}
            onOpen={openFromTour}
            onClose={() => closeTour(turn.id)}
          />
        );
      case "which-car":
        return (
          <article aria-label="Answer" className={CARD_CLASS}>
            <p className="text-text-primary text-base">
              {reply.card ? WHICH_CAR_FOR[reply.card] : WHICH_CAR}
            </p>
          </article>
        );
      case "ask":
        if (reply.error) {
          return (
            <FailedAnswer
              question={reply.question.text}
              failed={reply.error}
              reference={reply.reference}
              busy={busy}
              onRetry={() => askAgain(turn)}
            />
          );
        }
        if (!reply.result) {
          if (!reply.early) {
            return (
              <Waiting
                testId="chat-waiting"
                title="Working on your answer"
                text={
                  reply.question.plate
                    ? "Looking in this car's records and our guides."
                    : "Looking in our guides."
                }
              />
            );
          }
          return (
            <div
              data-testid="chat-waiting"
              className="border-border-primary bg-bg-secondary flex flex-col gap-2 rounded-lg border p-4 sm:p-5"
            >
              <p className="text-text-secondary text-base font-semibold">Answer ready</p>
              <p className="text-text-primary text-base leading-relaxed whitespace-pre-line">
                {reply.early}
              </p>
            </div>
          );
        }
        if (isScopeReply(reply.result))
          return <ScopeReply result={reply.result} busy={busy} onOpen={openTopic} />;
        return (
          <AssistantAnswer
            question={reply.question.text}
            plate={reply.question.plate}
            result={reply.result}
            earlierQuestion={reply.earlierQuestion}
            busy={busy}
            onChoose={(topic) => askAgain(turn, topic)}
            onRetry={() => askAgain(turn)}
          />
        );
    }
  };

  return (
    <div className="bg-bg-primary text-text-primary flex min-h-dvh flex-col">
      <SiteHeader page="home" account={account} />

      {started ? (
        <section
          aria-label="Car in this chat"
          className="bg-bg-tertiary border-border-primary z-20 border-b [@media(min-height:32rem)]:sticky [@media(min-height:32rem)]:top-0"
        >
          <div className={`${CHAT_COLUMN_CLASS} flex flex-wrap items-center gap-x-3 gap-y-1 py-1`}>
            {car ? (
              <>
                <NumberPlate plate={car.vehicle.registrationNumber} size="small" />
                <span className="text-text-primary hidden text-sm font-semibold sm:inline">
                  {carName(car.vehicle)}
                </span>
              </>
            ) : null}
            <span className="-mr-2 ml-auto flex">
              <button
                type="button"
                disabled={busy}
                onClick={chooseCar}
                className={BAR_BUTTON_CLASS}
              >
                {car ? "Change car" : "Choose a car"}
              </button>
              <button type="button" onClick={startAgain} className={BAR_BUTTON_CLASS}>
                Start again
              </button>
            </span>
          </div>
        </section>
      ) : null}

      {/* What gets the focus stops this far above the bar at the bottom, which is one row higher on a phone. */}
      <main
        ref={mainRef}
        onFocus={({ target }) => {
          // Safari shows a field's text cursor, but can leave the field under a bar. It scrolls on the
          // next frame, so this waits for it. A field that is clear already does not move.
          // A mouse press on a choice also gives it the focus. Moving the page then would take the choice
          // away before the button comes up, so a choice counts only when the keyboard reached it.
          // Browsers do not agree on :focus-visible for a date, so only the choices use it.
          if (
            !target.matches(
              "input:not([type=radio], [type=checkbox]), input:focus-visible, textarea",
            )
          )
            return;
          requestAnimationFrame(() => {
            // The person can have moved on within the frame.
            if (document.activeElement === target) target.scrollIntoView?.({ block: "nearest" });
          });
        }}
        className="relative flex flex-1 flex-col [--bar-room:10rem] max-sm:[--bar-room:calc(13rem_+_clamp(0px,_(1rem_-_16px)_*_50,_20px))] [&_a]:scroll-mt-16 [&_a]:scroll-mb-(--bar-room) [&_button]:scroll-mt-16 [&_button]:scroll-mb-(--bar-room) [&_input]:scroll-mt-32 [&_input]:scroll-mb-(--bar-room) [&_textarea]:scroll-mt-32 [&_textarea]:scroll-mb-(--bar-room)"
      >
        <div
          className={`flex flex-col gap-6 pt-6 pb-10 ${started ? `flex-1 ${CHAT_CARDS_CLASS}` : PAGE_COLUMN_CLASS}`}
        >
          <p role="status" className="sr-only">
            {isAway
              ? ""
              : closedTour === momentOf(turns, checking)
                ? "Tour closed."
                : announce(turns, checking)}
          </p>
          {started ? (
            <h1 className="sr-only">Your conversation</h1>
          ) : (
            <div className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)] lg:pt-6">
              <div className="flex min-w-0 flex-col gap-5">
                <div>
                  <h1
                    ref={headingRef}
                    tabIndex={-1}
                    className="text-text-primary text-3xl leading-[1.08] font-semibold tracking-[-0.035em] text-balance outline-none sm:text-5xl"
                  >
                    What do you need help with?
                  </h1>
                  <p className="text-text-secondary mt-3 max-w-[46ch] text-base leading-relaxed text-balance sm:text-lg">
                    Help with buying, repairing or returning a used car.
                  </p>
                </div>
                {isAway ? (
                  // The conversation is kept, so the page says so and offers the way back (#526).
                  <button
                    type="button"
                    onClick={show}
                    className="text-text-link hover:bg-surface-hover -mb-3 -ml-3 inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-full px-3 text-sm font-semibold"
                  >
                    <ChatIcon />
                    Back to your chat
                  </button>
                ) : null}
                {askBox}
                {/* The tour has a line of its own at every width, so its icon always starts where the buttons do. */}
                <div className="flex flex-col gap-1">
                  {shortcuts}
                  <button
                    ref={tourButtonRef}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      show();
                      openTour(TOUR_NAME);
                    }}
                    className="text-text-link hover:bg-surface-hover -mb-3 -ml-3 inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-full px-3 text-sm font-semibold disabled:cursor-default disabled:opacity-60"
                  >
                    <SignpostIcon />
                    {TOUR_NAME}
                  </button>
                </div>
                <div
                  ref={plateNoteRef}
                  tabIndex={-1}
                  className="flex flex-col gap-5 outline-none empty:hidden"
                >
                  {plateNote}
                </div>
                <p className="text-text-secondary max-w-[60ch] text-sm leading-relaxed">
                  Free, with no account.{" "}
                  {samplePlates === null
                    ? "Each result says where its records come from."
                    : samplePlates.length > 0
                      ? "The cars and their records are made up."
                      : "The records come from DVLA and DVSA."}{" "}
                  We do not check for money owed on the car, theft or write-offs.
                </p>
              </div>
              <ExampleCar />
            </div>
          )}

          {/* Hidden, not removed: a card that comes back would read its records again. */}
          <div hidden={isAway} className="contents">
            {turns.map((turn) => (
              <section
                key={turn.id}
                id={`turn-${turn.id}`}
                ref={turn === newest ? newestRef : undefined}
                tabIndex={-1}
                aria-label={turn.says}
                data-testid="chat-turn"
                className="flex scroll-mt-16 flex-col gap-3 outline-none"
              >
                <p className="bg-bg-tertiary text-text-primary max-w-[85%] self-end rounded-2xl rounded-br-sm px-4 py-2.5 text-base font-semibold break-words">
                  {turn.says}
                </p>
                {renderReply(turn)}
                {turn === lastAnswer ? (
                  <SaveConversation
                    isSaved={sealed.every(saving.isSaved)}
                    note={notIncluded(turns.flatMap((each) => pageMade(each) ?? []))}
                    {...saveProps("conversation", turn.id)}
                    onSave={() => void saving.onSaveConversation(sealed)}
                  />
                ) : null}
              </section>
            ))}
          </div>

          {started && (plateOpen || checking) && hasPlateNote ? (
            <div ref={plateNoteRef} className={CARD_CLASS}>
              {checking || asksWhichCar ? null : (
                <p className="text-text-primary text-base font-bold">
                  Enter the number plate in the box below.
                </p>
              )}
              {plateNote}
            </div>
          ) : null}
        </div>
        {started ? null : below}
      </main>

      {started ? (
        <section
          aria-label="Question box"
          className="border-border-primary bg-bg-primary z-20 border-t [@media(min-height:32rem)]:sticky [@media(min-height:32rem)]:bottom-0"
        >
          {canSave ? <SavedNotice notice={saving.notice} onDone={saving.closeNotice} /> : null}
          <div className={`${CHAT_COLUMN_CLASS} flex flex-col gap-2.5 py-3`}>
            {shortcuts}
            {askBox}
          </div>
        </section>
      ) : null}
      <SiteFooter />
    </div>
  );
}

/** A turn from before a sign-in. What was still running then has stopped. */
function settledTurn(turn: Turn): Turn {
  if (isWaiting(turn) && turn.reply.kind === "ask")
    return {
      ...turn,
      reply: { ...turn.reply, error: { title: "This answer stopped when you left this page." } },
    };
  if (turn.reply.kind === "compared")
    return { ...turn, reply: { ...turn.reply, takesFocus: false } };
  return turn;
}

/** The person is done with this field or button, so the focus goes to the new card. A phone puts its keyboard away. */
function leaveField() {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

const QUIET_KEYS = new Set(["Enter", "Escape", "Control", "Shift", "Alt", "Meta", "CapsLock"]);

/**
 * Says if the person goes into the box from now on. The focus alone cannot tell: after Enter, it is still in the
 * box. A held Enter key repeats, so Enter does not count. Nor does a key that writes nothing and moves nothing.
 * The page can draw a new box during the check, when the tour closes. So this listens to the whole page.
 */
function watchForPerson(
  box: RefObject<HTMLInputElement | null>,
  signal: AbortSignal,
): () => boolean {
  let isIn = false;
  const note = (event: Event) => {
    if (event.target !== box.current) return;
    if (!(event instanceof KeyboardEvent && QUIET_KEYS.has(event.key))) isIn = true;
  };
  for (const kind of ["focus", "pointerdown", "keydown"])
    document.addEventListener(kind, note, { signal, capture: true });
  return () => isIn;
}

/** The same sides as the header and the footer. */
const PAGE_COLUMN_CLASS = "mx-auto w-full max-w-[1320px] px-4 sm:px-8";
const CHAT_COLUMN_CLASS = "mx-auto w-full max-w-[844px] px-4 sm:px-8";
/** The same column for the cards. Their edges stop at a twentieth of the screen, so very large letters on a narrow
 * phone keep their room (#530). */
const CHAT_CARDS_CLASS = "mx-auto w-full max-w-[844px] px-[min(1rem,5vw)] sm:px-8";
const BAR_BUTTON_CLASS =
  "text-text-primary hover:bg-surface-hover min-h-11 cursor-pointer rounded-md px-2 text-sm font-semibold underline underline-offset-4 disabled:cursor-default disabled:opacity-60";

/**
 * What to show for a result. Some results only say that details are missing, in words for the API. The API gives
 * those no seal to save them with: keep AsksForMore in backend/src/Kerbscope.Api/SaveSeals.cs the same as this.
 */
function replyFor(
  question: Question,
  result: AgentRunResult,
  earlierQuestion: string | undefined,
): Reply {
  if (result.verificationReasonCode === "missing-quote-items")
    return { kind: "tool", topic: "Quote", plate: question.plate };
  if (result.verificationReasonCode === "missing-cra-input")
    return { kind: "tool", topic: "Rights", plate: question.plate };
  // The API decides, because a saved conversation holds what the person saw (#364).
  if (result.showsRecallCard) {
    return question.about
      ? { kind: "recalls", audit: question.about, isChosen: true, seal: result.saveSeal }
      : { kind: "which-car", card: "recalls" };
  }
  const needsCar =
    !question.plate &&
    result.status === "EvidenceUnavailable" &&
    result.handoff.toAgentId === "mot-history-analyst";
  return needsCar
    ? { kind: "which-car" }
    : { kind: "ask", question, early: "", result, earlierQuestion };
}
