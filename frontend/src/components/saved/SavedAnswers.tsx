"use client";

import { useEffect, useRef, useState } from "react";

import { CHIP_CLASS, RIGHT_PANEL_CLASS } from "@/components/chat/cardClasses";
import { HeadedWords, WhereInUk, WORDS_CLASS } from "@/components/chat/GuideText";
import { BinIcon } from "@/components/Icons";
import {
  CheckAgainButton,
  ConfirmDelete,
  focusOn,
  type LoadProblem,
  Problem,
  SavedAnswerLine,
  SavedFacts,
  SavedPicture,
  useFocusNext,
} from "@/components/saved/parts";
import { NOT_ADVICE } from "@/lib/assistant/notes";
import {
  deleteConversation,
  type Outcome,
  type SavedAnswerItem,
  type SavedAnswers as Answers,
} from "@/lib/saved/calls";
import { conversationsOf, type SavedCard, type SavedConversation } from "@/lib/saved/cards";
import { tellDeleted } from "@/lib/saved/myCars";
import { isAboutLaw, savedParts } from "@/lib/saved/savedWords";
import { DELETE, OPENED } from "@/lib/saved/words";
import { formatWhen } from "@/lib/vehicles/dates";

const SHAPE_CLASS = "bg-border-primary animate-pulse rounded-md motion-reduce:animate-none";

type Shown = { kind: "loading" } | LoadProblem | { kind: "done"; data: Answers };

/** What is in the window of one saved car, or of the answers about no car. */
export function SavedAnswers({
  card,
  load,
  onCheck,
  onDeleted,
}: {
  /** None for the answers about no car. */
  card?: SavedCard;
  load: () => Promise<Outcome<Answers>>;
  onCheck?: () => void;
  /** A conversation went, so the counts behind this window are old. */
  onDeleted: () => void;
}) {
  const [shown, setShown] = useState<Shown>({ kind: "loading" });
  const [said, setSaid] = useState("");
  const topRef = useRef<HTMLDivElement>(null);
  const [tries, setTries] = useState(0);
  const loadRef = useRef(load);
  const focusNext = useFocusNext();

  useEffect(() => {
    let isShown = true;
    void loadRef.current().then((outcome) => {
      if (isShown) setShown(outcome);
    });
    return () => {
      isShown = false;
    };
  }, [tries]);

  const conversationsNow = () => [
    ...(topRef.current?.querySelectorAll<HTMLElement>("[data-conversation]") ?? []),
  ];

  function gone(conversation: SavedConversation) {
    const at = conversationsNow().findIndex(
      (each) => each.dataset.conversation === conversation.id,
    );
    setShown((now) =>
      now.kind === "done"
        ? {
            kind: "done",
            data: {
              ...now.data,
              answers: now.data.answers.filter((each) => each.conversationId !== conversation.id),
            },
          }
        : now,
    );
    setSaid(DELETE.conversationDone);
    focusNext(() => {
      const left = conversationsNow();
      const next = left[Math.min(at, left.length - 1)];
      if (next) next.focus();
      else focusOn(topRef);
    });
    tellDeleted({ conversationId: conversation.id! });
    onDeleted();
  }

  const conversations = shown.kind === "done" ? conversationsOf(shown.data.answers) : [];
  return (
    <>
      <p role="status" className="sr-only">
        {shown.kind === "loading" ? OPENED.loading : said}
      </p>
      {card ? (
        <div className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-6 sm:p-5">
          <SavedPicture
            card={card}
            className={`${card.picture ? "w-44" : "h-auto w-32"} mx-auto max-w-full shrink-0 sm:mx-0`}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:basis-60">
            <SavedAnswerLine card={card} />
            <SavedFacts card={{ ...card, answers: 0 }} />
          </div>
          {onCheck ? (
            <div>
              <CheckAgainButton plate={card.plate} onPress={onCheck} />
            </div>
          ) : null}
        </div>
      ) : null}
      <div ref={topRef} tabIndex={-1} className="flex flex-col gap-6 outline-none">
        {shown.kind === "loading" ? (
          <div data-testid="answers-loading" className="flex flex-col gap-3">
            <div className={`h-11 w-3/5 self-end ${SHAPE_CLASS}`} />
            <div className={`h-32 ${SHAPE_CLASS}`} />
          </div>
        ) : shown.kind !== "done" ? (
          <Problem
            problem={shown}
            failed={OPENED.failed}
            onRetry={() => {
              // The button goes away with its message.
              focusOn(topRef);
              setShown({ kind: "loading" });
              setTries(tries + 1);
            }}
          />
        ) : conversations.length === 0 ? (
          <p className="text-text-primary max-w-[60ch] text-base leading-relaxed">
            {said || !card ? OPENED.noneLeft : OPENED.none}
          </p>
        ) : (
          <>
            <p className="text-text-secondary max-w-[68ch] text-base leading-relaxed">
              {OPENED.asSaved}
              {shown.data.hasMore ? ` ${OPENED.onlyNewest}` : ""}
            </p>
            {conversations.map((conversation) => (
              <Conversation
                key={conversation.id ?? ""}
                conversation={conversation}
                note={card ? DELETE.everywhere : DELETE.everywhereGeneral}
                onGone={() => gone(conversation)}
                onSignedOut={() => setShown({ kind: "signed-out" })}
              />
            ))}
          </>
        )}
      </div>
    </>
  );
}

const words = (text: string) => (text.length > 60 ? `${text.slice(0, 60).trimEnd()}…` : text);

function Conversation({
  conversation: { id, answers },
  note,
  onGone,
  onSignedOut,
}: {
  conversation: SavedConversation;
  note: string;
  onGone: () => void;
  onSignedOut: () => void;
}) {
  const [state, setState] = useState<"shown" | "asks" | "busy">("shown");
  const [problem, setProblem] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusNext = useFocusNext();
  const first = answers[0]!.question;

  async function remove() {
    setState("busy");
    setProblem(null);
    const outcome = await deleteConversation(id!);
    if (outcome.kind === "done") onGone();
    else if (outcome.kind === "signed-out") onSignedOut();
    else {
      setState("asks");
      setProblem(outcome.words);
    }
  }

  return (
    <section
      data-conversation={id ?? ""}
      tabIndex={-1}
      aria-label={`Conversation: ${words(first)}`}
      className="border-border-primary bg-bg-secondary flex flex-col gap-5 rounded-lg border p-4 sm:p-5"
    >
      {answers.map((answer) => (
        <Answer key={`${answer.askedAt} ${answer.question}`} answer={answer} />
      ))}
      {id === null ? null : state === "shown" ? (
        <button
          ref={buttonRef}
          type="button"
          aria-label={`${DELETE.button} the conversation: ${words(first)}`}
          onClick={() => setState("asks")}
          className={`${CHIP_CLASS} self-start`}
        >
          <BinIcon />
          {DELETE.button}
        </button>
      ) : (
        <ConfirmDelete
          question={DELETE.conversation}
          note={note}
          isBusy={state === "busy"}
          problem={problem}
          onDelete={() => void remove()}
          onCancel={() => {
            setState("shown");
            setProblem(null);
            focusNext(() => focusOn(buttonRef));
          }}
          className="border-border-primary border-t pt-4"
        />
      )}
    </section>
  );
}

/** A question and its answer, as they were in the chat, with the time. */
function Answer({ answer }: { answer: SavedAnswerItem }) {
  const when = formatWhen(answer.askedAt);
  return (
    <div className="flex flex-col gap-3">
      <p className="bg-bg-tertiary text-text-primary max-w-[85%] self-end rounded-2xl rounded-br-sm px-4 py-2.5 text-base font-semibold break-words">
        {answer.question}
      </p>
      <div
        className={`flex flex-col gap-3 rounded-md p-4 break-words sm:p-5 forced-colors:border ${RIGHT_PANEL_CLASS}`}
      >
        {answer.reasonCode === "recall-card" ? (
          <p className="text-text-primary max-w-[68ch] text-base leading-relaxed">
            {OPENED.recalls}
          </p>
        ) : (
          savedParts(answer.answer).map(({ source, licence, isBold, words, where }, at) => (
            <div key={at}>
              {source ? <p className="text-text-secondary max-w-[68ch] text-sm">{source}</p> : null}
              {licence ? <p className="text-text-secondary text-xs">{licence}</p> : null}
              {words.length > 1 ? (
                <div className="mt-2 flex flex-col gap-2">
                  <HeadedWords words={words} />
                </div>
              ) : (
                <p className={`${WORDS_CLASS} ${isBold ? "font-bold" : ""}`}>{words[0]!.words}</p>
              )}
              {where ? <WhereInUk where={where} /> : null}
            </div>
          ))
        )}
      </div>
      {answer.draftLetter ? (
        <div className="border-status-warning/50 bg-bg-primary rounded-md border p-4">
          <p className="text-status-warning text-base font-bold">{OPENED.letter}</p>
          <p className="text-text-primary mt-2 text-base leading-relaxed break-words whitespace-pre-wrap">
            {answer.draftLetter}
          </p>
        </div>
      ) : null}
      {answer.status === "Completed" && isAboutLaw(answer.answer) ? (
        <p className="text-text-secondary text-sm">{NOT_ADVICE}</p>
      ) : null}
      {when ? <p className="text-text-secondary text-sm">Asked {when}</p> : null}
    </div>
  );
}
