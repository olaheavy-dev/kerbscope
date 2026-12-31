"use client";

import { useRouter } from "next/navigation";
import {
  type Dispatch,
  type SetStateAction,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

import { EmptyPlacePicture } from "@/components/BeamPictures";
import { MAIN_CHIP_CLASS } from "@/components/chat/cardClasses";
import {
  afterWindows,
  LargeWindow,
  type OpenWindow,
  useCloseWindow,
} from "@/components/DetailsDialog";
import { BinIcon, BookmarkIcon, CarIcon, ChatIcon, ChevronDownIcon } from "@/components/Icons";
import { NumberPlate } from "@/components/NumberPlate";
import {
  Centred,
  CentredLine,
  CentredTitle,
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
import { SavedAnswers } from "@/components/saved/SavedAnswers";
import { type ChatRequest, sendToChat } from "@/lib/chat/handoff";
import { deleteCar, listCars, openCar, openGeneral, type SavedCars } from "@/lib/saved/calls";
import { cardOf, type SavedCard } from "@/lib/saved/cards";
import { offerMyCars, tellDeleted } from "@/lib/saved/myCars";
import { drawOldHeader, isSignedOut } from "@/lib/saved/person";
import { DELETE, MY_CARS } from "@/lib/saved/words";

type Shown = { kind: "loading" } | LoadProblem | { kind: "done"; data: SavedCars };

const GRID_CLASS =
  "grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),19rem))] sm:justify-center";
const CARD_BOX_CLASS =
  "border-border-primary bg-bg-secondary flex min-w-0 flex-col rounded-lg border";
const HEAD_CLASS =
  "bg-bg-tertiary flex flex-wrap items-center gap-3 rounded-t-[calc(var(--radius-lg)-1px)] p-[min(1rem,5vw)] sm:min-h-54 sm:flex-col sm:flex-nowrap sm:items-start sm:gap-4";
const PICTURE_CLASS = "w-32 shrink-0 sm:mx-auto sm:w-52 max-w-full";

/** In the header while a person is signed in. It opens their saved cars over the page. */
export function MyCars() {
  const [shown, setShown] = useState<Shown>({ kind: "loading" });
  const openRef = useRef<OpenWindow>(() => {});
  const buttonRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const count = shown.kind === "done" ? shown.data.cars.length : 0;
  const hasMore = shown.kind === "done" && shown.data.hasMore;

  useEffect(() => offerMyCars((from) => openRef.current({ currentTarget: from })), []);

  /** What goes on in the chat, on this page or on the home page. */
  const goToChat = (request: ChatRequest) =>
    afterWindows(() => {
      if (!sendToChat(request)) router.push("/");
    });

  return (
    <LargeWindow
      title={count > 0 ? `${MY_CARS.name} (${count}${hasMore ? "+" : ""})` : MY_CARS.name}
      startsAtTop
      onClosed={() => {
        // What opened it can be gone, such as the notice about a car that was deleted here. Then the focus is nowhere,
        // or the browser still names something in the closed window.
        const focused = document.activeElement;
        if (focused === document.body || focused?.closest("dialog:not([open])")) focusOn(buttonRef);
        // The window said so itself. Now the header stops showing the account too.
        drawOldHeader();
      }}
      trigger={(open) => (
        <Trigger
          buttonRef={buttonRef}
          open={open}
          onReady={(ready) => {
            openRef.current = ready;
          }}
        />
      )}
    >
      <Contents shown={shown} setShown={setShown} goToChat={goToChat} />
    </LargeWindow>
  );
}

function Trigger({
  buttonRef,
  open,
  onReady,
}: {
  buttonRef: React.RefObject<HTMLButtonElement | null>;
  open: OpenWindow;
  /** For "View" beside what was just saved. */
  onReady: (open: OpenWindow) => void;
}) {
  useEffect(() => onReady(open));
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-haspopup="dialog"
      onClick={(event) => open(event)}
      className="text-text-primary hover:bg-surface-hover inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-semibold whitespace-nowrap transition-colors min-[390px]:px-2 lg:px-3"
    >
      <BookmarkIcon className="text-accent-primary h-5 w-5 shrink-0 min-[390px]:max-sm:hidden" />
      {/* The words stand where the header keeps one row: not on the narrowest phones, and not from 640 to 767 px,
          where the links to the tools take the room. */}
      <span className="max-[389.98px]:sr-only sm:max-md:sr-only">{MY_CARS.name}</span>
    </button>
  );
}

function Contents({
  shown,
  setShown,
  goToChat,
}: {
  shown: Shown;
  setShown: Dispatch<SetStateAction<Shown>>;
  goToChat: (request: ChatRequest) => void;
}) {
  const close = useCloseWindow();
  const [said, setSaid] = useState("");
  const topRef = useRef<HTMLDivElement>(null);
  /** Only the newest answer counts. */
  const callRef = useRef(0);
  const focusNext = useFocusNext();

  async function load() {
    const call = ++callRef.current;
    const outcome = await listCars();
    if (call !== callRef.current) return;
    const hadFocus = document.activeElement !== document.body;
    setShown(outcome);
    // The button that had the focus can be gone with its card.
    if (hadFocus)
      focusNext(() => {
        if (document.activeElement === document.body) focusOn(topRef);
      });
  }
  // The last list shows at once, and today's takes its place.
  const start = useEffectEvent(load);
  useEffect(() => {
    const calls = callRef;
    void start();
    return () => {
      calls.current++;
    };
  }, []);

  const leaveFor = (request: ChatRequest) => {
    close();
    goToChat(request);
  };

  function gone(plate: string) {
    const cardsNow = () => [
      ...(topRef.current?.querySelectorAll<HTMLElement>("[data-saved-car]") ?? []),
    ];
    const at = cardsNow().findIndex((card) => card.dataset.savedCar === plate);
    // A list that is still on its way can have the car.
    callRef.current++;
    // From the list as it is now: another car can have gone since this one was asked about.
    setShown((now) =>
      now.kind === "done"
        ? {
            kind: "done",
            data: {
              ...now.data,
              cars: now.data.cars.filter((car) => cardOf(car).plate !== plate),
            },
          }
        : now,
    );
    setSaid(DELETE.carDone(plate));
    tellDeleted({ plate });
    focusNext(() => {
      const cards = cardsNow();
      const next = cards[Math.min(at, cards.length - 1)];
      if (next) next.focus();
      else focusOn(topRef);
    });
  }

  return (
    <>
      <p role="status" className="sr-only">
        {shown.kind === "loading" ? MY_CARS.loading : said}
      </p>
      <div ref={topRef} tabIndex={-1} className="flex flex-col gap-4 outline-none">
        {shown.kind === "loading" ? (
          <Skeleton />
        ) : shown.kind !== "done" ? (
          <Problem
            problem={shown}
            failed={MY_CARS.failed}
            onRetry={() => {
              focusOn(topRef);
              setShown({ kind: "loading" });
              void load();
            }}
          />
        ) : (
          <>
            {shown.data.cars.length === 0 ? (
              <Empty onCheck={() => leaveFor({ box: true })} />
            ) : (
              <>
                <ul className={GRID_CLASS}>
                  {shown.data.cars.map((car) => (
                    <SavedCarCard
                      key={car.registrationNumber}
                      card={cardOf(car)}
                      onCheck={(plate) => leaveFor({ check: plate })}
                      onChanged={() => void load()}
                      onGone={gone}
                      onSignedOut={() => setShown({ kind: "signed-out" })}
                    />
                  ))}
                </ul>
                <p className="text-text-secondary text-center text-sm">
                  {[
                    shown.data.cars.some((car) => cardOf(car).picture) && MY_CARS.illustrations,
                    shown.data.hasMore && MY_CARS.onlyNewest,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </p>
              </>
            )}
            {shown.data.answersWithNoCar > 0 ? (
              <General count={shown.data.answersWithNoCar} onChanged={() => void load()} />
            ) : null}
          </>
        )}
      </div>
    </>
  );
}

function Empty({ onCheck }: { onCheck: () => void }) {
  return (
    <Centred>
      <EmptyPlacePicture />
      <div>
        <CentredTitle>{MY_CARS.empty.title}</CentredTitle>
        <CentredLine>{MY_CARS.empty.line}</CentredLine>
      </div>
      <button
        type="button"
        onClick={onCheck}
        className={`${MAIN_CHIP_CLASS} !min-h-12 !px-6 !text-base`}
      >
        <CarIcon className="h-5 w-5 shrink-0" />
        {MY_CARS.empty.button}
      </button>
    </Centred>
  );
}

/** Closes the window of one car and My cars below it, from inside the first. */
function OpenedCar({
  card,
  onCheck,
  onChanged,
}: {
  card: SavedCard;
  onCheck: (plate: string) => void;
  onChanged: () => void;
}) {
  const close = useCloseWindow();
  return (
    <SavedAnswers
      card={card}
      load={() => openCar(card.plate.replaceAll(" ", ""))}
      onCheck={() => {
        close();
        onCheck(card.plate);
      }}
      onDeleted={onChanged}
    />
  );
}

function SavedCarCard({
  card,
  onCheck,
  onChanged,
  onGone,
  onSignedOut,
}: {
  card: SavedCard;
  onCheck: (plate: string) => void;
  /** Its answers changed, so the list is old. */
  onChanged: () => void;
  onGone: (plate: string) => void;
  onSignedOut: () => void;
}) {
  const [state, setState] = useState<"shown" | "asks" | "busy">("shown");
  const [problem, setProblem] = useState<string | null>(null);
  const isChangedRef = useRef(false);
  const binRef = useRef<HTMLButtonElement>(null);
  const focusNext = useFocusNext();
  const isAsking = state !== "shown";

  async function remove() {
    setState("busy");
    setProblem(null);
    const outcome = await deleteCar(card.plate.replaceAll(" ", ""));
    if (outcome.kind === "done") onGone(card.plate);
    else if (outcome.kind === "signed-out") onSignedOut();
    else {
      setState("asks");
      setProblem(outcome.words);
    }
  }

  return (
    <li
      data-saved-car={card.plate}
      tabIndex={-1}
      aria-label={[card.plate, card.name].filter(Boolean).join(", ")}
      className={`${CARD_BOX_CLASS} outline-offset-2`}
    >
      <div className={HEAD_CLASS}>
        <SavedPicture card={card} className={PICTURE_CLASS} />
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <NumberPlate plate={card.plate} size="small" />
          {card.name ? (
            <h3 className="text-text-primary text-base leading-tight font-bold break-words">
              {card.name}
            </h3>
          ) : null}
        </div>
      </div>
      {/* The question lies over what it is about, so nothing below it moves. */}
      <div className="grid flex-1 grid-cols-[minmax(0,1fr)] p-[min(1rem,5vw)] *:min-w-0 *:[grid-area:1/1]">
        <div className={`flex flex-col gap-3 ${isAsking ? "invisible" : ""}`}>
          <SavedAnswerLine card={card} />
          <SavedFacts card={card} />
          <div className="mt-auto flex flex-wrap items-center gap-2 pt-1 max-[359.98px]:gap-1.5">
            <LargeWindow
              startsAtTop
              title={
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <NumberPlate plate={card.plate} size="small" />
                  {card.name}
                </span>
              }
              onClosed={() => {
                if (isSignedOut()) onSignedOut();
                if (!isChangedRef.current) return;
                isChangedRef.current = false;
                onChanged();
              }}
              trigger={(open) => (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-label={`${MY_CARS.open}, ${card.plate}`}
                  onClick={(event) => open(event)}
                  className={MAIN_CHIP_CLASS}
                >
                  {MY_CARS.open}
                </button>
              )}
            >
              <OpenedCar
                card={card}
                onCheck={onCheck}
                onChanged={() => {
                  isChangedRef.current = true;
                }}
              />
            </LargeWindow>
            <CheckAgainButton plate={card.plate} onPress={() => onCheck(card.plate)} />
            <button
              ref={binRef}
              type="button"
              aria-label={`${DELETE.button} ${card.plate}`}
              onClick={() => setState("asks")}
              className="text-text-secondary hover:bg-surface-hover hover:text-text-primary ml-auto grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full"
            >
              <BinIcon className="h-5 w-5" />
            </button>
          </div>
        </div>
        {isAsking ? (
          <ConfirmDelete
            question={DELETE.car(card.plate, card.answers)}
            isBusy={state === "busy"}
            problem={problem}
            onDelete={() => void remove()}
            onCancel={() => {
              setState("shown");
              setProblem(null);
              focusNext(() => focusOn(binRef));
            }}
          />
        ) : null}
      </div>
    </li>
  );
}

/** The answers about no car. */
function General({ count, onChanged }: { count: number; onChanged: () => void }) {
  const isChangedRef = useRef(false);
  const title = `${MY_CARS.general} (${count})`;
  return (
    <LargeWindow
      startsAtTop
      title={title}
      onClosed={() => {
        if (!isChangedRef.current) return;
        isChangedRef.current = false;
        onChanged();
      }}
      trigger={(open) => (
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={(event) => open(event)}
          className="border-border-primary bg-bg-secondary hover:bg-surface-hover text-text-primary mx-auto flex min-h-14 w-full max-w-[59rem] cursor-pointer items-center gap-3 rounded-lg border px-4 py-2 text-left text-base font-bold"
        >
          <ChatIcon className="text-accent-primary h-5 w-5 shrink-0" />
          <span className="min-w-0 flex-1">{title}</span>
          <ChevronDownIcon className="text-text-secondary h-4 w-4 shrink-0 -rotate-90" />
        </button>
      )}
    >
      <SavedAnswers
        load={openGeneral}
        onDeleted={() => {
          isChangedRef.current = true;
        }}
      />
    </LargeWindow>
  );
}

/** One row of shapes: a second card fits beside the first from 720 px, and a third from 1040 px. */
const SHAPE_SHOWS = ["", "max-[719.98px]:hidden", "max-[1039.98px]:hidden"];
const SHAPE_CLASS = "bg-border-primary animate-pulse rounded-md motion-reduce:animate-none";

/** Grey shapes where the cards will be, as high as they are, so that nothing jumps. */
function Skeleton() {
  return (
    <div data-testid="cars-loading" aria-hidden="true" className="flex flex-col gap-4">
      <div className={GRID_CLASS}>
        {[0, 1, 2].map((place) => (
          <div key={place} className={`${CARD_BOX_CLASS} ${SHAPE_SHOWS[place]}`}>
            <div className={HEAD_CLASS}>
              <div className={`${PICTURE_CLASS} aspect-video ${SHAPE_CLASS}`} />
              <div className="flex flex-col gap-1.5">
                <div className={`h-6 w-24 ${SHAPE_CLASS}`} />
                <div className={`h-5 w-28 ${SHAPE_CLASS}`} />
              </div>
            </div>
            <div className="flex flex-col gap-3 p-4">
              <div className={`h-11 ${SHAPE_CLASS}`} />
              <div className={`h-16 w-3/5 ${SHAPE_CLASS}`} />
              <div className={`mt-1 h-11 ${SHAPE_CLASS} rounded-full`} />
            </div>
          </div>
        ))}
      </div>
      <div className={`mx-auto h-5 w-72 max-w-full ${SHAPE_CLASS}`} />
    </div>
  );
}
